import type { CampaignCareer } from "../career-state";
import { CURRENT_ECONOMY_RULES } from "../../data/economy-calibration";
import { visiblePlayer } from "../scouting";
import { signingAssessment } from "./economy";
import { careerCatalog, careerRosterCatalog } from "./generation";
import { currentProfile } from "./instances";
import { exclusiveAvailable } from "./market-ownership";
import { marketCatalog } from "./market-rounds";
import { resolvePotential } from "./potential";
import { automaticRotation, emptyTactics, validateTactics } from "../tactics";
import { MATCHDAY_RULES, validateMatchday, gameForeignStatus } from "./roster";
import { POSITIONS, type Position, type Player } from "./types";
import { unavailable } from "./wellbeing-state";

export type DepthPlayer = { id: string; name: string; positions: readonly Position[]; overall: number; fitness: number };
type Assignment = { score: number; slots: (DepthPlayer | null)[] };
const popcount = (mask:number) => POSITIONS.reduce((n,_,index)=>n+Number(Boolean(mask&(1<<index))),0);
const sorted = (a:DepthPlayer,b:DepthPlayer) => b.overall-a.overall||b.fitness-a.fitness||a.id.localeCompare(b.id);

/** Exact maximum-cardinality matching of five distinct natural-position players.
 * Tie-break by current rating, then fitness; never counts a versatile player twice.
 * A five-player unit cannot exceed the existing six foreign-slot limit.
 */
export function naturalLineup(players: readonly DepthPlayer[]) {
  const unique = [...new Map(players.map(p=>[p.id,p])).values()].sort((a,b)=>a.id.localeCompare(b.id));
  const states = new Map<number,Assignment>([[0,{score:0,slots:POSITIONS.map(()=>null)}]]);
  for(const player of unique){
    const previous = [...states.entries()];
    for(const [mask,state] of previous) {
      POSITIONS.forEach((position,index)=>{
        if(mask&(1<<index)||!player.positions.includes(position))return;
        const nextMask=mask|(1<<index), score=state.score+player.overall*1000+player.fitness;
        const prior=states.get(nextMask);
        if(prior&&prior.score>=score)return;
        const slots=[...state.slots]; slots[index]=player;
        states.set(nextMask,{score,slots});
      });
    }
  }
  const [mask,best]=[...states.entries()].sort((a,b)=>popcount(b[0])-popcount(a[0])||b[1].score-a[1].score||a[0]-b[0])[0];
  return {covered:popcount(mask),slots:best.slots};
}

export function rosterDepth(career: CampaignCareer) {
  const catalog=new Map(careerRosterCatalog(career).map(p=>[p.id,p]));
  const rotation=new Map(career.tactics?.rotation.map(row=>[row.playerId,row.minutes]));
  const owned=career.contracts.flatMap(contract=>{
    const base=catalog.get(contract.playerId);
    if(!base)return [];
    const p=currentProfile(base,contract.instance);
    const minutes=rotation.get(p.id);
    const starterRole=POSITIONS.find(role=>career.tactics?.starters[role]===p.id)??null;
    return [{id:p.id,name:contract.fullName,positions:p.positions,overall:p.overallRating,fitness:contract.fitness,
      unavailable:unavailable(contract),nominated:career.confirmedMatchday.includes(p.id),starterRole,
      plannedMinutes:minutes?POSITIONS.reduce((sum,role)=>sum+minutes[role],0):0}];
  });
  const healthy=owned.filter(p=>!p.unavailable);
  const lineup=naturalLineup(healthy);
  const rows=POSITIONS.map((position,index)=>{
    const candidates=healthy.filter(p=>p.positions.includes(position)).sort(sorted);
    return {position,starter:lineup.slots[index],eligible:candidates.length,candidates,
      unavailablePlayers:owned.filter(p=>p.unavailable&&p.positions.includes(position)).sort(sorted),
      unavailable:owned.filter(p=>p.unavailable&&p.positions.includes(position)).length};
  });
  const priority=[...rows].sort((a,b)=>Number(!!a.starter)-Number(!!b.starter)||a.eligible-b.eligible||((a.starter?.overall??0)-(b.starter?.overall??0)))[0]?.position ?? "PG";
  return {covered:lineup.covered,rows,priority,available:healthy,healthy:healthy.length,unknown:healthy.filter(p=>p.positions.length===0).length,
    missingProfile:career.contracts.length-owned.length};
}

/** Legal nomination plus a natural starting five; prior playing style is preserved. */
export function naturalLineupPlan(career: CampaignCareer) {
  const depth=rosterDepth(career);
  if(depth.covered!==5)return null;
  const catalog=careerRosterCatalog(career);
  const profiles=new Map(catalog.map(p=>[p.id,p]));
  const starters=Object.fromEntries(depth.rows.map(row=>[row.position,row.starter!.id])) as Record<Position,string>;
  const playerIds=POSITIONS.map(role=>starters[role]);
  const foreign=(id:string)=>Number(gameForeignStatus(profiles.get(id))!=="domestic");
  let remaining=MATCHDAY_RULES.maximumForeignPlayers-playerIds.reduce((sum,id)=>sum+foreign(id),0);
  for(const player of [...depth.available].sort(sorted)){
    if(playerIds.length>=MATCHDAY_RULES.maximumPlayers)break;
    if(playerIds.includes(player.id)||foreign(player.id)>remaining)continue;
    playerIds.push(player.id);remaining-=foreign(player.id);
  }
  const energy=Object.fromEntries(depth.available.map(p=>[p.id,p.fitness]));
  const tactics={...emptyTactics(),starters,rotation:automaticRotation(starters,playerIds,"balanced",energy,career.matchRules===2?catalog:undefined),
    settings:career.tactics?.settings??emptyTactics().settings};
  if(!validateMatchday(playerIds,career.contracts,catalog).valid||!validateTactics(tactics,{...career,confirmedMatchday:playerIds},catalog).valid)return null;
  return {playerIds,tactics};
}

export function marketDecision(career: CampaignCareer, player: Player) {
  const visible=visiblePlayer(career,player);
  const terms=signingAssessment({...career,economyRules:CURRENT_ECONOMY_RULES},player);
  return {player:visible,terms,potential:resolvePotential(visible),eligibility:gameForeignStatus(player)};
}

/** Shortlist considers only current market, shown scouting values and individual legal signing terms. */
export function recruitmentTargets(career: CampaignCareer, position: Position, limit=3) {
  const owned=new Set(career.contracts.map(c=>c.playerId));
  return marketCatalog(career,exclusiveAvailable(career,careerCatalog(career))).filter(p=>!owned.has(p.id)&&p.positions.includes(position)&&p.injuryStatus!=="injured")
    .map(p=>marketDecision(career,p)).filter(row=>row.terms.allowed)
    .sort((a,b)=>b.player.overallRating-a.player.overallRating||a.terms.totalCostEUR-b.terms.totalCostEUR||a.player.id.localeCompare(b.player.id)).slice(0,limit);
}
