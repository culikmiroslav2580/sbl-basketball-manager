import { clubBonuses } from "../club-bonuses";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import type { TacticsSettings } from "../tactics";

/** Fictional game balance, independent of real athlete health and club reputation. */
export const MATCH_CONFIG = {
  cooldownMs: 30 * 60 * 1000, recoveryPointMs: 5 * 60 * 1000,
  initialTeamEnergy: 90, maximumEnergy: 99, minimumTeamEnergy: 65, minimumPlayerEnergy: 35,
  seriesMatches: 20,
} as const;
export function energySnapshot(career: CampaignCareer, now: number) {
  const state = career.simulation;
  const startedAt = Date.parse(career.startedAt);
  const signDates = career.contracts.map(c => Date.parse(c.signedAt)).filter(Number.isFinite);
  const anchor = career.condition?.updatedAt ?? state?.energyUpdatedAt ?? (Number.isFinite(startedAt) ? startedAt : signDates.length ? Math.min(...signDates) : now);
  const effectiveNow = Math.max(anchor, now);
  const recovered = (since: number) => Math.floor(Math.max(0, effectiveNow - since) / (MATCH_CONFIG.recoveryPointMs - clubBonuses(career).recoveryReductionMs));
  return {
    team: Math.min(99, (career.condition?.teamEnergy ?? state?.teamEnergy ?? MATCH_CONFIG.initialTeamEnergy) + recovered(anchor)),
    players: Object.fromEntries(career.contracts.map(contract => {
      const signedAt = Date.parse(contract.signedAt);
      const since = Math.max(anchor, Number.isFinite(signedAt) ? signedAt : anchor);
      return [contract.playerId, Math.min(99, contract.fitness + recovered(since))];
    })) as Record<string, number>,
    clockProblem: !Number.isFinite(now) || now < anchor,
    cooldownUntil: state?.nextMatchAt ?? 0,
  };
}
export function playerEnergyCost(player: Player, minutes: number, settings: TacticsSettings, reduction = 0) {
  if (minutes <= 0) return 0;
  const intensity = settings.intensity === "high" ? 1.25 : settings.intensity === "conserve" ? .8 : 1;
  const tempo = settings.tempo === "fast" ? 1.1 : settings.tempo === "slow" ? .9 : 1;
  return Math.ceil(minutes * .6 * (1.2 - player.attributes.stamina.value / 200) * intensity * tempo * (1 - reduction));
}
export function teamEnergyCost(settings: TacticsSettings, duration = 40, reduction = 0) {
  return Math.max(0, Math.ceil((26 + (settings.intensity === "high" ? 6 : settings.intensity === "conserve" ? -5 : 0) + (settings.tempo === "fast" ? 3 : settings.tempo === "slow" ? -2 : 0)) * duration / 40) - reduction);
}
