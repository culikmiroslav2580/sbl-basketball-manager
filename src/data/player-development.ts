import { ATTRIBUTE_KEYS, type AttributeKey } from "../lib/players/types";

export const TRAINABLE_ATTRIBUTES = ATTRIBUTE_KEYS.filter(key => key !== "potential");
export type TrainingAttribute = Exclude<AttributeKey, "potential">;

type PlanDefinition = { label: string; attributes: readonly TrainingAttribute[] };
export const TRAINING_PLANS = {
  shooting: { label: "Streľba", attributes: ["twoPointShooting", "threePointShooting", "freeThrows"] },
  playmaking: { label: "Tvorba hry", attributes: ["ballHandling", "passing"] },
  defense: { label: "Obrana", attributes: ["perimeterDefense", "interiorDefense", "blocking"] },
  rebounding: { label: "Doskoky", attributes: ["rebounding", "interiorDefense", "rebounding", "blocking"] },
  physical: { label: "Kondícia", attributes: ["speed", "stamina"] },
  basketballIQ: { label: "Basketbalové IQ", attributes: ["basketballIQ", "teamwork"] },
  balanced: { label: "Všestranný rozvoj", attributes: TRAINABLE_ATTRIBUTES },
  recovery: { label: "Regenerácia", attributes: [] },
} as const satisfies Record<string, PlanDefinition>;
export type TrainingPlan = keyof typeof TRAINING_PLANS;

export const TRAINING_INTENSITIES = {
  low: { label: "Nízka", xp: 30, energy: 4 },
  medium: { label: "Stredná", xp: 45, energy: 9 },
  high: { label: "Vysoká", xp: 90, energy: 19 },
} as const;
export type TrainingIntensity = keyof typeof TRAINING_INTENSITIES;

export const DEVELOPMENT_CONFIG = {
  weekdays: [1, 2, 4, 5] as readonly number[], // UTC, Monday, Tuesday, Thursday and Friday.
  seasonTrainingDays: 220,
  minPostWorkoutFitness: 64,
  recoveryFitness: 7,
  trainingXpPerCenterLevel: .04,
  trainingEnergyReductionPerGymLevel: .05,
  specialistShare: .60,
  xpPrecision: 100,
  attributeCap: 99,
  cost: { base: 80, ratingFloor: 45, ratingDivisor: 18, perImprovement: 21 },
  historyLimit: 16,
  match: {
    minuteRate: .55, minutesCap: 40,
    performance: {
      shooting: { perStat: 1.15, cap: 8 },
      playmaking: { perStat: 1.75, cap: 7, turnoverPenalty: .5 },
      defense: { perStat: 2, cap: 6 },
      rebounding: { perStat: 1, cap: 6 },
    },
  },
  ai: { recoveryBelow: 81, documentedYouthMaxAge: 23, offensivePlaymakingGap: 2 },
} as const;

export const DEFAULT_TRAINING = { plan: "balanced", intensity: "medium" } as const;
