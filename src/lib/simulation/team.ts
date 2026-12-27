import { exclusiveMarket } from "../players/market-ownership";
import { positionOverall } from "../players/ratings";
import { POSITIONS } from "../players/types";
import { type GenerationContext, withOwned } from "../players/generation";
import { clubBonuses } from "../club-bonuses";
import type { ClubDevelopment } from "../../data/club-upgrades";
import { effectiveMatchProfile } from "../players/wellbeing";
import { currentProfile } from "../players/instances";
import type { OwnedContract, Player } from "../players/types";
import { validateTactics, type TacticsPlan } from "../tactics";
import { MATCH_CONFIG, playerEnergyCost, teamEnergyCost } from "./energy";
import type { MatchPlayer } from "./types";

export type TeamInput = GenerationContext & { contracts: OwnedContract[]; confirmedMatchday: string[]; tactics: TacticsPlan; teamEnergy: number; development?: ClubDevelopment };

/** Game-model fitness, not a claim about a real athlete's verified position. */
export function roleMismatch(player:Player,minutes:Record<(typeof POSITIONS)[number],number>) {
  const best=Math.max(...POSITIONS.map(role=>positionOverall(player.attributes,role)));
  const total=Object.values(minutes).reduce((sum,n)=>sum+n,0);
  if(!total)return 0;
  return Math.min(11,POSITIONS.reduce((sum,role,index)=>{
    const ratingGap=Math.max(0,best-positionOverall(player.attributes,role));
    const distance=player.positions.length?Math.min(...player.positions.map(pos=>Math.abs(POSITIONS.indexOf(pos)-index))):0;
    // Unverified real positions use an attribute-based suitability gap only.
    const penalty=player.positions.includes(role)?0:player.positions.length?Math.min(11,2+distance*2+ratingGap*.4):Math.min(6,ratingGap*.65);
    return sum+minutes[role]*penalty/total;
  },0));
}

export function matchTeam(team: TeamInput, catalog: Player[], home: boolean) {
  catalog = withOwned(catalog, team.contracts);
  const profiles = new Map(catalog.map(p => [p.id, p]));
  const contracts = new Map(team.contracts.map(c => [c.playerId, c]));
  const validation = validateTactics(team.tactics, team, catalog);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  const settings = team.tactics.settings;
  const fatigue = Math.ceil(Math.max(0, MATCH_CONFIG.teamFatigueThreshold - team.teamEnergy) / 3);
  const advanced=exclusiveMarket(team);
  const bonuses = { ...clubBonuses(team), home,...(advanced?{baselineHomeBonus:.012}:{}) };
  const participants = Object.entries(validation.playerMinutes).filter(([, minutes]) => minutes > 0).map(([id, minutes]) => {
    const contract = contracts.get(id)!;
    const profile = currentProfile(profiles.get(id)!, contract.instance);
    return { player: effectiveMatchProfile(profile, contract), minutes,
      ...(advanced?{positionPenalty:roleMismatch(profile,team.tactics.rotation.find(row=>row.playerId===id)!.minutes)}:{}),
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
