import { ACADEMY } from "../data/youth-academy";
import type { CampaignCareer } from "./career-state";
import { upgradeLevel } from "./club-bonuses";
import { financialSummary } from "./players/economy";
import { gameDate, isGameDay, MAX_ENERGY } from "./game-calendar";
import { newGeneration, youthProfile } from "./players/generation";
import {
  createInstance,
  instanceId,
  instanceOverall,
  validInstance,
  type PlayerInstance,
} from "./players/instances";
import { playerAge } from "./players/lifecycle-age";
import { trainContracts } from "./players/training";
import {
  emptyTraining,
  validAssignment,
  type TrainingAssignment,
} from "./players/training-state";
import {
  ATTRIBUTE_KEYS,
  type OwnedContract,
  type Player,
} from "./players/types";
import { recoverPlayers } from "./players/wellbeing";
import { recoveryRates } from "./simulation/energy";

export type AcademyPlayer = {
  graduated?: true;
  instance: PlayerInstance;
  fitness: number;
  injuryStatus: OwnedContract["injuryStatus"];
  left?: number;
};
type Intake = {
  year: number;
  day: number;
  level: number;
  players: AcademyPlayer[];
};
export type Academy = {
  version: 1;
  seed: string;
  through: number;
  intakes: Intake[];
  payments: [day: number, level: number][];
};
type Club = Pick<
  CampaignCareer,
  | "academy"
  | "careerId"
  | "clubId"
  | "season"
  | "development"
  | "staff"
  | "budgetEur"
  | "initialBudgetEur"
  | "contracts"
  | "departed"
  | "payroll"
  | "seasonOpening"
  | "seasonAccounting"
  | "revision"
>;

export const academyLevel = (club: Pick<Club, "development">) =>
  upgradeLevel(club.development, "academy");
export const operatingCost = (level: number) =>
  ACADEMY.operatingFees[level - 1] ?? 0;
export const academyCosts = (club: Pick<Club, "academy">) =>
  club.academy?.payments.reduce(
    (sum, [, level]) => sum + operatingCost(level),
    0,
  ) ?? 0;
export const academyFunded = (state: Academy | undefined, day: number) => {
  const paid = state?.payments.at(-1)?.[0];
  return (
    paid !== undefined && day >= paid && day < paid + ACADEMY.operatingDays
  );
};

function profileAt(seed: string, clubId: string, intake: Intake, slot: number) {
  return youthProfile(
    seed,
    clubId,
    intake.year,
    gameDate(intake.day),
    slot,
    intake.level,
  );
}

export function academyRoster(
  club: Pick<Club, "clubId" | "academy">,
  includeAlumni = false,
) {
  const state = club.academy;
  return (
    state?.intakes.flatMap((intake) =>
      intake.players.flatMap((row, slot) =>
        includeAlumni || row.left === undefined
          ? [
              {
                ...row,
                origin: { entryDate: gameDate(intake.day), level: intake.level },
                profile: profileAt(state.seed, club.clubId, intake, slot),
              },
            ]
          : [],
      ),
    ) ?? []
  );
}

export function academyReadiness(
  profile: Player,
  instance: PlayerInstance,
  day: number,
) {
  return (
    playerAge(profile, day).age >= ACADEMY.readyAge &&
    instanceOverall(instance) >= ACADEMY.readyOverall
  );
}

// Training and recovery use the same domain primitives as the senior team.
// These temporary inputs are not registered as contracts or paid through payroll.
function trainingInput(
  profile: Player,
  row: AcademyPlayer,
  day: number,
): OwnedContract {
  return {
    instance: row.instance,
    playerId: profile.id,
    fullName: profile.fullName,
    signedAt: gameDate(day),
    signingFeeEUR: 0,
    monthlyWageEUR: 0,
    contractMonths: 0,
    morale: profile.morale,
    fitness: row.fitness,
    injuryStatus: row.injuryStatus,
    catalogVersion: profile.catalogVersion,
    ratingModelVersion: profile.modelVersion,
    economyModelVersion: "academy-v1",
  };
}

export function academyDay<T extends Club>(club: T, day: number): T {
  const level = academyLevel(club);
  if (!level) return club;
  const prior = club.academy;
  if (prior && day <= prior.through) return club;
  const start = prior?.payments[0]?.[0];
  const due =
    start === undefined ||
    (day > start && (day - start) % ACADEMY.operatingDays === 0);
  let payment = 0;
  if (due && prior?.payments.at(-1)?.[0] !== day) {
    const finance = financialSummary(club);
    if (
      !finance.unpaidWagesEUR &&
      finance.uncommittedCashEUR >= operatingCost(level)
    )
      payment = operatingCost(level);
  }
  if (!prior && !payment) return club;
  const state: Academy = prior ?? {
    version: ACADEMY.version,
    seed: newGeneration(club.careerId, 2027).seed,
    through: day,
    intakes: [],
    payments: [],
  };
  const payments: Academy["payments"] = payment
    ? [...state.payments, [day, level]]
    : state.payments;
  const funded = academyFunded({ ...state, payments }, day);
  let count = 0;
  const intakes = state.intakes.map((intake) => {
    if (intake.players.every((row) => row.left !== undefined)) return intake;
    const players = intake.players.map((row, slot) => {
      if (row.left !== undefined) return row;
      const profile = profileAt(state.seed, club.clubId, intake, slot);
      if (playerAge(profile, day).age >= ACADEMY.exitAge)
        return { ...row, left: day };
      count++;
      const input = trainingInput(profile, row, intake.day);
      const recovered = recoverPlayers(
        { ...club, contracts: [input] },
        day,
        Math.floor(recoveryRates(club).player * ACADEMY.trainingRecoveryRate),
      );
      const [updated] = funded
        ? trainContracts(
            { ...club, contracts: recovered },
            day,
            false,
            undefined,
            {
              profiles: new Map([[profile.id, profile]]),
              xpBonus: ACADEMY.xpPerLevel * level,
            },
          )
        : recovered;
      return {
        ...row,
        fitness: updated.fitness,
        injuryStatus: updated.injuryStatus,
        instance: updated.instance!,
      };
    });
    return { ...intake, players };
  });

  const year = Number(club.season.slice(0, 4));
  const spaces = ACADEMY.capacities[level - 1] - count;
  if (funded && spaces > 0 && !intakes.some((intake) => intake.year === year)) {
    const intake: Intake = { year, day, level, players: [] };
    for (let slot = 0; slot < spaces; slot++) {
      const profile = profileAt(state.seed, club.clubId, intake, slot);
      const instance = createInstance(club.careerId, club.clubId, profile);
      intake.players.push({
        instance: {
          ...instance,
          development: {
            training: {
              ...emptyTraining(),
              assignment: { plan: "balanced", intensity: "medium" },
            },
          },
        },
        fitness: profile.fitness,
        injuryStatus: "healthy",
      });
    }
    intakes.push(intake);
  }
  return {
    ...club,
    budgetEur: club.budgetEur - payment,
    academy: { ...state, through: day, intakes, payments },
  };
}

export function assignAcademyTraining(
  career: CampaignCareer,
  playerId: string,
  assignment: TrainingAssignment,
): CampaignCareer {
  if (!validAssignment(assignment))
    throw new Error("Neplatný tréningový plán.");
  const state = career.academy;
  const roster = academyRoster(career);
  const target = roster.find((row) => row.profile.id === playerId);
  if (!state || !target) throw new Error("Hráč už nie je v akadémii.");
  const intakes = state.intakes.map((intake) => ({
    ...intake,
    players: intake.players.map((row) =>
      row.instance.id !== target.instance.id
        ? row
        : {
            ...row,
            instance: {
              ...row.instance,
              development: {
                ...row.instance.development,
                training: {
                  ...(row.instance.development?.training ?? emptyTraining()),
                  assignment,
                },
              },
            },
          },
    ),
  }));
  return {
    ...career,
    revision: career.revision + 1,
    academy: { ...state, intakes },
  };
}

export function copyAcademy(
  state: Academy | undefined,
  careerId: string,
  clubId: string,
): Academy | undefined {
  if (!state) return undefined;
  return {
    ...state,
    intakes: state.intakes.map((intake) => ({
      ...intake,
      players: intake.players.map((row, slot) => ({
        ...row,
        instance: {
          ...row.instance,
          id: instanceId(
            careerId,
            clubId,
            profileAt(state.seed, clubId, intake, slot).id,
          ),
        },
      })),
    })),
  };
}

export function validAcademy(club: Club, day: number) {
  const state = club.academy;
  if (state === undefined) return true;
  if (
    !state ||
    state.version !== 1 ||
    !/^[a-f0-9]{24}$/.test(state.seed) ||
    !Array.isArray(state.intakes) ||
    !Array.isArray(state.payments) ||
    !state.payments.length
  )
    return false;
  const reached = (level: number, on: number) =>
    Number.isInteger(level) &&
    level > 0 &&
    level <= ACADEMY.capacities.length &&
    club.development?.purchases.some(
      (p) =>
        p.upgradeId === "academy" &&
        p.level === level &&
        (p.gameDay ?? 0) <= on,
    );
  const start = state.payments[0][0];
  if (
    !isGameDay(state.through) ||
    state.through !== day ||
    state.through < start
  )
    return false;
  if (
    !state.payments.every(
      ([on, level], index) =>
        isGameDay(on) &&
        on <= day &&
        reached(level, on) &&
        (on - start) % ACADEMY.operatingDays === 0 &&
        (!index || on > state.payments[index - 1][0]),
    )
  )
    return false;
  let active: AcademyPlayer[] = [];
  for (const [index, intake] of state.intakes.entries()) {
    if (
      !isGameDay(intake.day) ||
      intake.day > day ||
      !reached(intake.level, intake.day) ||
      !Number.isInteger(intake.year) ||
      intake.year < 2026 ||
      intake.year > Number(club.season.slice(0, 4)) ||
      (index > 0 &&
        (state.intakes[index - 1].year >= intake.year ||
          state.intakes[index - 1].day >= intake.day)) ||
      !state.payments.some(
        ([on]) => intake.day >= on && intake.day < on + ACADEMY.operatingDays,
      ) ||
      !Array.isArray(intake.players) ||
      !intake.players.length
    )
      return false;
    active = active.filter(
      (row) => row.left === undefined || row.left > intake.day,
    );
    active.push(...intake.players);
    if (active.length > ACADEMY.capacities[intake.level - 1]) return false;
    for (const [slot, row] of intake.players.entries()) {
      const profile = profileAt(state.seed, club.clubId, intake, slot);
      const id = instanceId(club.careerId, club.clubId, profile.id);
      if (
        !validInstance(row.instance, id) ||
        row.instance.sourceVersion !== profile.catalogVersion ||
        row.instance.baseOVR !== profile.overallRating ||
        !ATTRIBUTE_KEYS.every(
          (key, index) =>
            row.instance.base[index] === profile.attributes[key].value,
        ) ||
        !validAssignment(row.instance.development?.training?.assignment) ||
        row.instance.development?.training?.matchXp !== 0 ||
        !Number.isInteger(row.fitness) ||
        row.fitness < 0 ||
        row.fitness > MAX_ENERGY ||
        !["healthy", "injured"].includes(row.injuryStatus)
      )
        return false;
      const stop = row.left ?? day;
      if (
        !isGameDay(stop) ||
        stop < intake.day ||
        stop > day ||
        (row.graduated !== undefined
          ? row.graduated !== true || row.left === undefined || playerAge(profile, stop).age >= ACADEMY.exitAge
            || !academyReadiness(profile, row.instance, stop)
          : (playerAge(profile, stop).age >= ACADEMY.exitAge) !== (row.left !== undefined)) ||
        (row.left !== undefined &&
          playerAge(profile, stop - 1).age >= ACADEMY.exitAge) ||
        row.instance.development?.training?.milestones.some(
          ([on, source]) => on < intake.day || on > stop || source !== 0,
        )
      )
        return false;
    }
  }
  return true;
}
