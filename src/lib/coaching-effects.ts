import { COACHING, findCoach, type Coach, type CoachingRole } from "../data/coaching-staff";
import type { CoachingStaff } from "./coaching-staff-state";

const multipliers = COACHING.effects;

export function coachStrength(coach: Coach) {
  const skill = (coach.attributes[0] + coach.attributes[1]) / 2;
  return Math.min(1, Math.max(multipliers.minStrength, (skill - multipliers.qualityFloor) / multipliers.qualitySpan));
}

export function coachingEffects(staff?: CoachingStaff) {
  const strengths: Partial<Record<CoachingRole, number>> = {};
  for (const [id] of staff?.hires ?? []) {
    const coach = findCoach(id);
    if (coach) strengths[coach.role] = coachStrength(coach);
  }
  return {
    shootingXP: (strengths.shooting ?? 0) * multipliers.shootingXP,
    defenseXP: (strengths.defense ?? 0) * multipliers.defenseXP,
    youthXP: (strengths.youth ?? 0) * multipliers.youthXP,
    fatigueDiscount: (strengths.fitness ?? 0) * multipliers.fitnessDiscount,
    personalRecovery: Math.round((strengths.physio ?? 0) * multipliers.physioRecovery),
    injuryProtection: (strengths.physio ?? 0) * multipliers.physioProtection,
    healing: (strengths.physio ?? 0) * multipliers.physioHealing,
    teamPreparation: Math.round((strengths.head ?? 0) * multipliers.headPreparation),
    lossBuffer: (strengths.head ?? 0) * multipliers.headLossBuffer,
    moraleRecovery: Math.round((strengths.head ?? 0) * multipliers.headNeutralRecovery),
  };
}

/** Remaining room is multiplied, so a second source has diminishing impact. */
export function combineCoaching(base: number, extra: number, cap: number) {
  return Math.min(cap, base + (1 - base) * extra);
}
