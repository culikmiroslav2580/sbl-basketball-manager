import { COACHING } from "../../data/coaching-staff";
import { coachingEffects } from "../coaching-effects";
import { clubBonuses } from "../club-bonuses";
import { DAILY_PLAYER_RECOVERY, DAILY_TEAM_RECOVERY, INITIAL_TEAM_ENERGY, MAX_ENERGY, PRESEASON_MATCH_COUNT } from "../game-calendar";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import type { TacticsSettings } from "../tactics";

/** Fictional game balance, independent of real athlete health and club reputation. */
export const MATCH_CONFIG = {
  initialTeamEnergy: INITIAL_TEAM_ENERGY, maximumEnergy: MAX_ENERGY, teamFatigueThreshold: 65,
  seriesMatches: PRESEASON_MATCH_COUNT,
} as const;

export function recoveryRates(career: Pick<CampaignCareer, "development" | "staff">, matchDay = false) {
  const bonus = clubBonuses(career).dailyRecoveryBonus;
  const staff = coachingEffects(career.staff);
  return { team: DAILY_TEAM_RECOVERY + bonus + (matchDay ? staff.teamPreparation : 0),
    player: DAILY_PLAYER_RECOVERY + Math.min(COACHING.effects.totalPersonalRecoveryBonus, bonus + staff.personalRecovery) };
}

export function energySnapshot(career: Pick<CampaignCareer, "calendar" | "contracts">) {
  return {
    team: career.calendar.teamEnergy,
    players: Object.fromEntries(career.contracts.map(contract => [contract.playerId, contract.fitness])),
  };
}
export function playerEnergyCost(player: Player, minutes: number, settings: TacticsSettings, reduction = 0, live=false) {
  if (minutes <= 0) return 0;
  const intensity = settings.intensity === "high" ? (live?1.65:1.25) : settings.intensity === "conserve" ? .8 : 1;
  const tempo = settings.tempo === "fast" ? 1.1 : settings.tempo === "slow" ? .9 : 1;
  return Math.ceil(minutes * .6 * (1.2 - player.attributes.stamina.value / 200) * intensity * tempo * (1 - reduction));
}
export function teamEnergyCost(settings: TacticsSettings, duration = 40, reduction = 0, live=false) {
  return Math.max(0, Math.ceil((26 + (settings.intensity === "high" ? (live?12:6) : settings.intensity === "conserve" ? -5 : 0) + (settings.tempo === "fast" ? 3 : settings.tempo === "slow" ? -2 : 0)) * duration / 40) - reduction);
}
