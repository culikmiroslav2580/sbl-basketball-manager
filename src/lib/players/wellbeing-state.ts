import { AGING } from "../../data/player-aging";
import { INJURY_LEVELS, PLAYER_ROLES, WELLBEING as rules } from "../../data/player-wellbeing";
import type { OwnedContract } from "./types";

export type Severity = 0 | 1 | 2;
export type Rating = [day: number, score: number, minutes: number, role: number, reason: 0 | 1 | 2 | 3];
export type Injury = [day: number, availableDay: number, severity: Severity, source: 0 | 1, missed: number];
/** Version, form, morale, load, omissions, latest morale reason, performances, injury log. */
export type Wellbeing = [version: 1, form: number, morale: number, load: number, omissions: number,
  reason: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, ratings: Rating[], injuries: Injury[], latestMinutes: number];

const neutral: Wellbeing = [1, rules.neutral, rules.neutral, 0, 0, 0, [], [], -1];
export const playerWellbeing = (contract: OwnedContract) => contract.instance?.wellbeing ?? neutral;
export const unavailable = (contract: OwnedContract) => contract.injuryStatus === "injured";
export const latestInjury = (contract: OwnedContract) => playerWellbeing(contract)[7].at(-1);

export function returning(contract: OwnedContract, day: number) {
  const injury = latestInjury(contract);
  return !!injury && day >= injury[1] && day < injury[1] + INJURY_LEVELS[injury[2]].returnDays;
}

const int = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const day = (value: unknown) => int(value, 0, Date.UTC(9999, 11, 31) / 86400000);

export function validWellbeing(value: unknown, lifecycleStarted?: number): value is Wellbeing {
  return Array.isArray(value) && value.length === 9 && value[0] === 1
    && int(value[1], 0, 100) && int(value[2], 0, 100) && int(value[3], 0, rules.load.max)
    && int(value[8], -1, 80) && int(value[4], 0, rules.morale.maxOmittedStreak) && int(value[5], 0, 7)
    && Array.isArray(value[6]) && value[6].length <= rules.ratingLimit
    && value[6].every((r, i, entries) => Array.isArray(r) && r.length === 5 && day(r[0])
      && (!i || r[0] >= entries[i - 1][0]) && int(r[1], 0, 100) && int(r[2], 1, 80)
      && int(r[3], 0, PLAYER_ROLES.length - 1) && int(r[4], 0, 3))
    && Array.isArray(value[7]) && value[7].length <= rules.injuryHistoryLimit
    && value[7].every((r, i, entries) => Array.isArray(r) && r.length === 5 && day(r[0]) && day(r[1])
      && int(r[2], 0, INJURY_LEVELS.length - 1) && r[1] > r[0] && r[1] - r[0] <= Math.round(INJURY_LEVELS[r[2] as Severity].days[1]
        * (lifecycleStarted !== undefined && r[0] >= lifecycleStarted ? 1 + AGING.health.capYears * AGING.health.returnScale : 1))
      && (!i || r[0] >= entries[i - 1][1]) && int(r[3], 0, 1) && int(r[4], 0, 200));
}
