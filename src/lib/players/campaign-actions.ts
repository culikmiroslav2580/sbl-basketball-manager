import { resolveCatalogPlayer, withGenerated, withOwned } from "./generation";
import { marketCatalog } from "./market-rounds";
import { gameDate } from "../game-calendar";
import type { CampaignCareer } from "../career-state";
import { ECONOMY_MODEL_VERSION, signingAssessment } from "./economy";
import { availableMatchday, validateMatchday } from "./roster";
import { automaticRotation, emptyTactics, recommendStarters, saveTactics } from "../tactics";
import { recruitLifecycle } from "./lifecycle";
import { createInstance, currentProfile } from "./instances";
import type { OwnedContract, Player } from "./types";

type SigningClub = Pick<CampaignCareer, "playerMarket" | "careerId" | "clubId" | "calendar" | "budgetEur" | "initialBudgetEur" | "contracts" | "transactions" | "revision" | "departed" | "payroll" | "staff" | "transferStartDay" | "economyRules" | "seasonOpening" | "seasonAccounting" | "lifecycleStart" | "generation" | "season" | "world">;

export function signPlayer<T extends SigningClub>(career: T, player: Player, signedAt = gameDate(career.calendar.day), terms?: { feeEUR?: number; wagePremium?: number }): T {
  if (player.scoutRange) player = marketCatalog(career,[resolveCatalogPlayer(player.id)!])[0];
  const assessment = signingAssessment(career, player, terms);
  if (!assessment.allowed) throw new Error(assessment.reasons.join(" "));
  if (player.id.startsWith("gen1-")) player = resolveCatalogPlayer(player.id)!;
  const generation = career.departed?.filter(row => row.contract.playerId === player.id).length;
  const instance = createInstance(career.careerId, career.clubId, player, generation);
  const contract: OwnedContract = {
    instance: recruitLifecycle(instance, player, career.calendar.day, career),
    ...(generation ? { generation } : {}),
    playerId: player.id, fullName: player.fullName, signedAt,
    signingFeeEUR: assessment.feeEUR, monthlyWageEUR: assessment.monthlyWageEUR,
    ...(player.weeklyWage !== undefined ? {weeklyWageEUR: terms?.wagePremium ? Math.round(assessment.monthlyWageEUR * 12 / 52) : player.weeklyWage} : {}),
    contractMonths: player.contractMonths, ratingModelVersion: player.modelVersion,
    economyModelVersion: career.economyRules ? "sbl-economy-6.0.4" : ECONOMY_MODEL_VERSION, catalogVersion: player.catalogVersion,
    morale: player.morale, fitness: player.fitness, injuryStatus: player.injuryStatus === "injured" ? "injured" : "healthy",
  };
  return {
    ...career, revision: career.revision + 1, budgetEur: assessment.cashAfterEUR,
    contracts: [...career.contracts, contract],
    transactions: [...career.transactions, { type: "signing", playerId: player.id, amountEUR: assessment.feeEUR, date: signedAt }],
  };
}

export function confirmMatchday(career: CampaignCareer, ids: string[], catalog: Player[]): CampaignCareer {
  catalog = withOwned(withGenerated(career,catalog),career.contracts);
  const result = validateMatchday(ids, career.contracts, catalog);
  if (!result.valid) throw new Error(result.errors.join(" "));
  return { ...career, revision: career.revision + 1, confirmedMatchday: [...ids] };
}

export function repairMatchday(career: CampaignCareer, catalog: Player[]) {
  catalog = withOwned(withGenerated(career,catalog),career.contracts);
  const ids = availableMatchday(career.contracts, catalog);
  const nomination = validateMatchday(ids, career.contracts, catalog);
  if (!nomination.valid) throw new Error(nomination.errors.join(" "));
  const selected = new Set(ids);
  const roster = new Map(career.contracts.filter(contract => selected.has(contract.playerId)).map(c => [c.playerId, c]));
  const profiles = catalog.filter(player => selected.has(player.id)).map(player => currentProfile(player, roster.get(player.id)!.instance));
  const energy = Object.fromEntries([...roster].map(([id, contract]) => [id, contract.fitness]));
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, profiles, energy,career.matchRules===2);
  plan.rotation = automaticRotation(plan.starters, ids, "rest", energy,career.matchRules===2?profiles:undefined);
  plan.settings = career.tactics?.settings ?? plan.settings;
  return saveTactics({ ...career, confirmedMatchday: ids }, plan, catalog);
}
