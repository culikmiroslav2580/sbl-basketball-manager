import { GENERATION } from "./generation";
import { ageOn } from "./ratings";
import type { Player } from "./types";
import type { PlayerInstance } from "./instances";

export const POTENTIAL = {
  seasonStart: "2026-09-24", youthAge: 23, projectionLimit: 96, sampleMinutes: 110, minimumCurrentMinutes: 60, sampleGames: 6, confidence: 24, previousWeight: .60,
  unknownRoom: [3, 10], minimumRoom: 2, peakYouthRoom: 14, ageReference: 19, ageSlope: 1.05,
  workloadCenter: 16, workloadDivisor: 8, qualityCenter: 68, qualityDivisor: 9, trendDivisor: 25,
  modeledSpread: 3, missingTrendSpread: 4, headroomDivisor: 12, acceleration: .10,
  softCeilingStep: .08, eliteThreshold: 88, eliteStep: .055,
} as const;

/** Simulation version, lower and upper development bounds, documented model inputs. */
export type Potential = [version: 1, low: number, high: number, modeled: 0 | 1];

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

export function documentedPlayerAge(player: Pick<Player, "birthDate" | "sourceReferences"> | undefined) {
  if (!player?.sourceReferences.some(ref => ref.fields.includes("birthDate"))) return null;
  const age = ageOn(player.birthDate, POTENTIAL.seasonStart);
  return age !== null && Number.isFinite(age) && age >= 0 ? age : null;
}

export function isDocumentedYoung(player: Pick<Player, "birthDate" | "sourceReferences"> | undefined) {
  const age = documentedPlayerAge(player);
  return age !== null && age <= POTENTIAL.youthAge;
}

export function estimatePotential(player: Player | undefined, base: number): Potential {
  if (player?.scoutRange) return player.scoutRange;
  const ceiling = Math.max(base, POTENTIAL.projectionLimit);
  const range = (lower: number, upper: number, modeled: 0 | 1): Potential =>
    [1, Math.min(ceiling, base + lower), Math.min(ceiling, base + upper), modeled];
  if (player?.generated) {
    const [,minimum] = GENERATION.potential[player.generated.potentialBand];
    return range(minimum, player.generated.ceiling - base, 1);
  }
  const age = documentedPlayerAge(player);
  const games = player?.statsSeason?.gamesPlayed ?? 0;
  const currentMinutes = player?.statsSeason?.minutes ?? 0;
  const previous = player?.sourceReferences.some(ref => ref.fields.includes("statsPreviousSeason")) ? player?.statsPreviousSeason : null;
  const minutes = currentMinutes + (previous?.minutes ?? 0) * POTENTIAL.previousWeight;
  if (age === null || games < POTENTIAL.sampleGames || currentMinutes < POTENTIAL.minimumCurrentMinutes || minutes < POTENTIAL.sampleMinutes
    || (player?.confidence ?? 0) < POTENTIAL.confidence || !player?.sourceReferences.some(ref => ref.fields.includes("stats")))
    return range(...POTENTIAL.unknownRoom, 0);
  const trend = player.performance?.trendPercentile ?? null;
  const ageRoom = clamp(POTENTIAL.peakYouthRoom - (age - POTENTIAL.ageReference) * POTENTIAL.ageSlope, POTENTIAL.minimumRoom, POTENTIAL.peakYouthRoom);
  const workload = clamp((minutes / (games + (previous?.gamesPlayed ?? 0) * POTENTIAL.previousWeight) - POTENTIAL.workloadCenter) / POTENTIAL.workloadDivisor, -1, 2);
  const quality = clamp((base - POTENTIAL.qualityCenter) / POTENTIAL.qualityDivisor, -2, 2);
  const improvement = trend === null ? 0 : clamp((trend - 50) / POTENTIAL.trendDivisor, -2, 2);
  const room = Math.max(POTENTIAL.minimumRoom, Math.round(ageRoom + workload + quality + improvement));
  const spread = trend === null ? POTENTIAL.missingTrendSpread : POTENTIAL.modeledSpread;
  return range(Math.max(0, room - spread), room + spread, 1);
}

export const resolvePotential = (player: Player | undefined, instance?: PlayerInstance) =>
  instance?.potential ?? estimatePotential(player, instance?.baseOVR ?? player?.overallRating ?? 50);

export function validPotential(value: unknown, baseOVR: number): value is Potential {
  return Array.isArray(value) && value.length === 4 && value[0] === 1 && (value[3] === 0 || value[3] === 1)
    && Number.isInteger(value[1]) && Number.isInteger(value[2]) && value[1] >= baseOVR
    && value[1] <= value[2] && value[2] <= Math.max(baseOVR, POTENTIAL.projectionLimit);
}

export function potentialCostFactor(potential: Potential, overall: number) {
  const [, low, high, modeled] = potential;
  const headroom = clamp((low - overall) / POTENTIAL.headroomDivisor, 0, 1);
  return 1 - (modeled ? POTENTIAL.acceleration * headroom : 0)
    + Math.max(0, overall - (high - 1)) * POTENTIAL.softCeilingStep
    + Math.max(0, overall - POTENTIAL.eliteThreshold) * POTENTIAL.eliteStep;
}

export function potentialLabel(potential: Potential) {
  const [, low, high, modeled] = potential;
  return `${low === high ? low : `${low}–${high}`} · ${modeled ? "herný model" : "neutrálne rozpätie"}`;
}
