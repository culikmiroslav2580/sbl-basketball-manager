import { clubBonuses } from "../club-bonuses";
import type { ClubDevelopment } from "../../data/club-upgrades";
import { currentProfile } from "../players/instances";
import type { OwnedContract, Player } from "../players/types";
import { validateTactics, type TacticsPlan } from "../tactics";
import { MATCH_CONFIG, playerEnergyCost, teamEnergyCost } from "./energy";
import type { MatchPlayer } from "./types";

export type TeamInput = { contracts: OwnedContract[]; confirmedMatchday: string[]; tactics: TacticsPlan; teamEnergy: number; development?: ClubDevelopment };

export function matchTeam(team: TeamInput, catalog: Player[], home: boolean) {
  const profiles = new Map(catalog.map(p => [p.id, p]));
  const contracts = new Map(team.contracts.map(c => [c.playerId, c]));
  const validation = validateTactics(team.tactics, team, catalog);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  const settings = team.tactics.settings;
  const fatigue = Math.ceil(Math.max(0, MATCH_CONFIG.teamFatigueThreshold - team.teamEnergy) / 3);
  const bonuses = { ...clubBonuses(team), home };
  const participants = Object.entries(validation.playerMinutes).filter(([, minutes]) => minutes > 0).map(([id, minutes]) => {
    const contract = contracts.get(id)!;
    return { player: currentProfile(profiles.get(id)!, contract.instance), minutes,
      energy: Math.max(1, contract.fitness - fatigue), instanceId: contract.instance?.id };
  });
  const resultRows = (rows: MatchPlayer[]) => rows.map(row => {
    const actual = contracts.get(row.playerId)!.fitness;
    const player = participants.find(p => p.player.id === row.playerId)!.player;
    return { ...row, energyBefore: actual,
      energyAfter: Math.max(1, actual - playerEnergyCost(player, row.minutes, settings, bonuses.playerEnergyReduction)) };
  });
  const teamAfter = (duration: number) => Math.max(0, team.teamEnergy - teamEnergyCost(settings, duration, bonuses.teamEnergyReduction));
  return { participants, settings, bonuses, resultRows, teamAfter };
}

export function applyMatchFitness<T extends TeamInput>(team: T, players: MatchPlayer[], teamEnergy: number): T {
  const fitness = new Map(players.map(p => [p.playerId, p.energyAfter]));
  return { ...team, teamEnergy, contracts: team.contracts.map(c => ({ ...c, fitness: fitness.get(c.playerId) ?? c.fitness })) };
}
