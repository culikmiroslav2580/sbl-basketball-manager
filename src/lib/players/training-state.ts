import { DEVELOPMENT_CONFIG, TRAINABLE_ATTRIBUTES, TRAINING_INTENSITIES, TRAINING_PLANS,
  type TrainingAttribute, type TrainingIntensity, type TrainingPlan } from "../../data/player-development";
import { isGameDay } from "../game-calendar";

export type TrainingAssignment = { plan: TrainingPlan; intensity: TrainingIntensity };
export type ProgressSource = "training" | "match";
/** The final field is a bitset in TRAINABLE_ATTRIBUTES order, one point per set bit. */
export type DevelopmentMilestone = [day: number, match: 0 | 1, ovr: number, gained: number];

export function milestoneAttributes(gained: number) {
  return TRAINABLE_ATTRIBUTES.filter((_, index) => (gained & (1 << index)) !== 0);
}
export type TrainingState = {
  version: 1;
  assignment?: TrainingAssignment;
  trainingXp: number;
  matchXp: number;
  /** Unspent hundredths of XP, stored by attribute. */
  progress: Partial<Record<TrainingAttribute, number>>;
  milestones: DevelopmentMilestone[];
};

export const emptyTraining = (): TrainingState => ({ version: 1, trainingXp: 0, matchXp: 0, progress: {}, milestones: [] });

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;

export function validAssignment(value: unknown): value is TrainingAssignment {
  return record(value) && typeof value.plan === "string" && Object.hasOwn(TRAINING_PLANS, value.plan)
    && typeof value.intensity === "string" && Object.hasOwn(TRAINING_INTENSITIES, value.intensity);
}

export function validTraining(value: unknown): value is TrainingState {
  return record(value) && value.version === 1
    && (value.assignment === undefined || validAssignment(value.assignment))
    && integer(value.trainingXp) && integer(value.matchXp)
    && record(value.progress) && Object.entries(value.progress).every(([key, xp]) =>
      TRAINABLE_ATTRIBUTES.includes(key as TrainingAttribute) && integer(xp, 1))
    && Array.isArray(value.milestones) && value.milestones.length <= DEVELOPMENT_CONFIG.historyLimit
    && value.milestones.every((entry, index, entries) => Array.isArray(entry) && entry.length === 4 && isGameDay(entry[0])
      && (index === 0 || entry[0] >= entries[index - 1][0]) && (entry[1] === 0 || entry[1] === 1)
      && integer(entry[2], 1, DEVELOPMENT_CONFIG.attributeCap) && integer(entry[3], 1, (1 << TRAINABLE_ATTRIBUTES.length) - 1));
}
