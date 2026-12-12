import { AGING, agingGroup } from "../../data/player-aging";
import { GAME_START_DAY, gameDate, isGameDay } from "../game-calendar";
import { ageOn, stableHash } from "./ratings";
import { ATTRIBUTE_KEYS, type AttributeKey, type Player } from "./types";
import type { PlayerInstance } from "./instances";

export type LifecycleReview = [day: number, overall: number, losses: number[]];
export type PlayerLifecycle = {
  version: typeof AGING.version;
  reviews: LifecycleReview[];
  notice?: number;
  deferred?: number;
};
export const PHASE_LABELS = ["Rozvoj", "Vrchol", "Skúsený hráč", "Veterán"] as const;
type AgeFields = Pick<Player, "id" | "birthDate" | "birthYear" | "sourceReferences" | "generated">;

export function playerAge(player: AgeFields, day: number) {
  const sources = player.sourceReferences;
  const exact = player.birthDate && (player.generated || sources.some(ref => ref.fields.includes("birthDate")));
  const year = sources.some(ref => ref.fields.includes("birthYear")) ? player.birthYear : undefined;
  const date = gameDate(day);
  if (exact) {
    const age = ageOn(player.birthDate, date);
    if (age !== null && Number.isInteger(age) && age >= 0) return { age, basis: player.generated ? "fictional" : "documented" } as const;
  }
  if (year && year <= Number(date.slice(0, 4))) return { age: Number(date.slice(0, 4)) - year, basis: "approximate" } as const;
  const [min, max] = AGING.simulatedAge;
  return { age: min + stableHash(`career-phase:v${AGING.version}:${player.id}`) % (max - min + 1)
    + Math.floor((day - GAME_START_DAY) / AGING.yearDays), basis: "simulated" } as const;
}

export function careerPhase(age: number) {
  const index = AGING.phases.filter(threshold => age >= threshold).length;
  return PHASE_LABELS[index];
}

export function learningFactor(age: number, key: AttributeKey) {
  const group = agingGroup(key);
  if (!group || age < AGING.phases[0]) return AGING.youthLearning;
  if (age <= group.peak) return 1;
  return group.learning[age < group.decline ? 0 : age < group.fast ? 1 : 2];
}

export function regression(instance: PlayerInstance, index: number) {
  return instance.lifecycle?.reviews.at(-1)?.[2][index] ?? 0;
}

export function validLifecycle(state: unknown): state is PlayerLifecycle {
  if (!state || typeof state !== "object") return false;
  const row = state as PlayerLifecycle;
  const validDay = (day?: number) => day === undefined || isGameDay(day);
  return row.version === AGING.version && validDay(row.notice) && validDay(row.deferred)
    && Array.isArray(row.reviews) && row.reviews.length > 0
    && row.reviews.every((review, index) => {
      if (!Array.isArray(review) || review.length !== 3) return false;
      const [day, overall, losses] = review;
      return isGameDay(day) && (!index || day > row.reviews[index - 1][0])
        && Number.isInteger(overall) && overall >= 1 && overall <= 99
        && Array.isArray(losses) && losses.length === ATTRIBUTE_KEYS.length
        && losses.every((loss, i) => Number.isInteger(loss) && loss >= (row.reviews[index - 1]?.[2][i] ?? 0) && loss <= (agingGroup(ATTRIBUTE_KEYS[i])?.cap ?? 0));
    });
}
