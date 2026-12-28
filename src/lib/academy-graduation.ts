import { exclusiveMarket, draftMarket, otherClubOwner, retiredInWorld, EXCLUSIVE_ROSTER_CAP } from "./players/market-ownership";
import { resolveContractPlayer } from "./players/generation";
import { gameForeignStatus, MATCHDAY_RULES } from "./players/roster";
import { GRADUATION } from "../data/youth-academy";
import type { CampaignCareer } from "./career-state";
import { gameDate } from "./game-calendar";
import { contractualDay, playerTerms, wageSchedule } from "./payroll";
import {
  academyCosts,
  academyReadiness,
  academyRoster,
  type AcademyPlayer,
} from "./youth-academy";
import { allContracts } from "./players/contract-history";
import { financialSummary } from "./players/economy";
import { instanceOverall } from "./players/instances";
import { recruitLifecycle } from "./players/lifecycle";
import { resolvePotential } from "./players/potential";
import type { OwnedContract, Player } from "./players/types";

type Club = Pick<
  CampaignCareer,
  | "academy"
  | "careerId"
  | "clubId"
  | "season"
  | "contracts"
  | "departed"
  | "budgetEur"
  | "initialBudgetEur"
  | "staff"
  | "payroll"
  | "development"
  | "transactions"
  | "revision"
  | "lifecycleStart"
  | "seasonOpening"
  | "seasonAccounting"
  | "scouting"
  | "generation"
  | "world"
>;

function firstTerms(profile: Player, player: AcademyPlayer) {
  const ovr = instanceOverall(player.instance);
  const ceiling = resolvePotential(profile, player.instance)[2];
  return {
    contractMonths: GRADUATION.contractMonths,
    signingFeeEUR: GRADUATION.signingBonus,
    monthlyWageEUR:
      GRADUATION.minimumWage +
      Math.max(0, ovr - GRADUATION.baseWageRating) * GRADUATION.wagePerOverall +
      Math.max(0, Math.floor(ceiling / 10) * 10 - Math.floor(ovr / 10) * 10) *
        GRADUATION.wagePerPotentialPoint,
  };
}

export function graduationQuote(club: Club, id: string, day: number) {
  const player = academyRoster(club).find((row) => row.profile.id === id);
  if (!player) return null;
  const terms = firstTerms(player.profile, player);
  const finance = financialSummary(club);
  const cost =
    terms.signingFeeEUR + terms.monthlyWageEUR * terms.contractMonths;
  const reasons = [];
  if(exclusiveMarket(club)&&club.contracts.length>=EXCLUSIVE_ROSTER_CAP)reasons.push("Klub už má 12 hráčov pod zmluvou.");
  if(draftMarket(club)){
    if(otherClubOwner(club,id)||retiredInWorld(club,id))reasons.push("Hráč nie je voľný v tomto hernom svete.");
    if(gameForeignStatus(player.profile)!=="domestic"&&club.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length>=MATCHDAY_RULES.maximumForeignPlayers)
      reasons.push("Klub už využíva všetkých šesť miest pre zahraničných hráčov.");
  }
  if (!academyReadiness(player.profile, player.instance, day))
    reasons.push("Hráč ešte nespĺňa podmienky pripravenosti.");
  if (allContracts(club).some((row) => row.playerId === id))
    reasons.push("Hráč už mal profesionálny kontrakt.");
  if (finance.unpaidWagesEUR > 0)
    reasons.push("Klub musí najskôr vyrovnať dlžné mzdy.");
  if (finance.uncommittedCashEUR < cost)
    reasons.push("Po podpise by nezostali kryté rezervy.");
  if (
    finance.budgetedMonthlyPayrollEUR + terms.monthlyWageEUR >
    finance.monthlyWageCapacityEUR
  )
    reasons.push("Podpis by prekročil mzdový strop.");
  return { player, terms, cost, reasons, allowed: reasons.length === 0 };
}

export function graduatePlayer<T extends Club>(
  club: T,
  id: string,
  day: number,
): T {
  const quote = graduationQuote(club, id, day);
  if (!quote?.allowed)
    throw new Error(
      quote?.reasons.join(" ") || "Talent už nie je v akadémii tohto klubu.",
    );
  const { player, terms } = quote;
  const signedAt = gameDate(day);
  const contract: OwnedContract = {
    ...terms,
    academyOrigin: player.origin,
    playerId: id,
    fullName: player.profile.fullName,
    signedAt,
    instance: recruitLifecycle(player.instance, player.profile, day, club),
    morale: player.profile.morale,
    fitness: player.fitness,
    injuryStatus: player.injuryStatus,
    catalogVersion: player.profile.catalogVersion,
    ratingModelVersion: player.profile.modelVersion,
    economyModelVersion: "academy-pro-v1",
  };
  const academy = club.academy!;
  return {
    ...club,
    revision: club.revision + 1,
    budgetEur: club.budgetEur - terms.signingFeeEUR,
    contracts: [...club.contracts, contract],
    transactions: [
      ...club.transactions,
      {
        type: "signing",
        playerId: id,
        date: signedAt,
        amountEUR: terms.signingFeeEUR,
      },
    ],
    academy: {
      ...academy,
      intakes: academy.intakes.map((intake) => ({
        ...intake,
        players: intake.players.map((row) =>
          row.instance.id === player.instance.id
            ? { ...row, left: day, graduated: true }
            : row,
        ),
      })),
    },
  };
}

export function validGraduations(club: Club) {
  const contracts = allContracts(club).filter(
    (row) => row.academyOrigin || row.playerId.startsWith("youth1:"),
  );
  const graduates = academyRoster(club, true).filter((row) => row.graduated);
  if (contracts.length !== graduates.length) return false;
  return graduates.every((row) => {
    const matches = contracts.filter(
      (item) => item.playerId === row.profile.id,
    );
    if (matches.length !== 1) return false;
    const [contract] = matches,
      instance = contract.instance;
    const terms = firstTerms(row.profile, row);
    return (
      !!instance &&
      !contract.generation &&
      contract.signedAt === gameDate(row.left!) &&
      contract.academyOrigin?.entryDate === row.origin.entryDate &&
      contract.academyOrigin.level === row.origin.level &&
      contract.fullName === row.profile.fullName &&
      contract.catalogVersion === row.profile.catalogVersion &&
      contract.economyModelVersion === "academy-pro-v1" &&
      contract.ratingModelVersion === row.profile.modelVersion &&
      contract.signingFeeEUR === terms.signingFeeEUR &&
      contract.contractMonths === terms.contractMonths &&
      contract.monthlyWageEUR === terms.monthlyWageEUR &&
      instance.baseOVR === row.instance.baseOVR &&
      instance.sourceVersion === row.instance.sourceVersion &&
      instance.base.every((value, i) => value === row.instance.base[i]) &&
      JSON.stringify(instance.potential) ===
        JSON.stringify(row.instance.potential) &&
      (instance.development?.training?.trainingXp ?? 0) >=
        (row.instance.development?.training?.trainingXp ?? 0)
    );
  });
}

export function academyReturn(club: Club, day: number) {
  const graduates = allContracts(club).filter((row) => row.academyOrigin);
  const exits = (club.departed ?? []).filter(
    (row) => row.contract.academyOrigin,
  );
  const sales = exits.filter((row) => row.reason === "sale");
  const construction = (club.development?.purchases ?? [])
    .filter((p) => p.upgradeId === "academy")
    .reduce((sum, p) => sum + p.costEUR, 0);
  const operations = academyCosts(club);
  const scouting =
    club.scouting?.tasks
      .filter((task) => task.playerId.startsWith("youth1:"))
      .reduce((sum, task) => sum + task.cost, 0) ?? 0;
  let professional = 0;
  for (const row of graduates) {
    const start = contractualDay(row.signedAt)!;
    const end = Math.min(
      day,
      exits.find((exit) => exit.contract === row)?.day ?? day,
    );
    professional +=
      row.signingFeeEUR +
      (row.extensions?.reduce((sum, term) => sum + term.fee, 0) ?? 0);
    professional += playerTerms(club, row, start)
      .flatMap((term) => wageSchedule({ ...term, cutoff: end }, start))
      .reduce((sum, item) => sum + item.amount, 0);
  }
  professional += exits
    .filter((row) => row.reason === "release")
    .reduce((sum, row) => sum + row.fee, 0);
  const proceeds = sales.reduce(
    (sum, row) => sum + (row.contract.market?.offer?.price ?? 0) - row.fee,
    0,
  );
  return {
    graduates: graduates.length,
    sales: sales.length,
    construction,
    operations,
    scouting,
    professional,
    proceeds,
    net: proceeds - construction - operations - scouting - professional,
  };
}
