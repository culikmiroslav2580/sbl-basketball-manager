import { clubs } from "../../data/clubs";
import { playerCatalog } from "../../data/players/catalog";
import { stableHash } from "./ratings";
import { resolveContractPlayer } from "./generation";
import { gameForeignStatus } from "./roster";
import { academyRoster, type Academy } from "../youth-academy";
import { GAME_START_DATE } from "../game-calendar";
import type { CampaignCareer } from "../career-state";
import type { GenerationContext } from "./generation";
import type { OwnedContract, Player } from "./types";
import type { Departure } from "./contract-history";

type MarketTeam = { clubId:string;contracts:readonly OwnedContract[];departed?:readonly Departure[];academy?:Academy };
export type MarketContext = GenerationContext & { clubId?:string;contracts?:readonly OwnedContract[];departed?:readonly Departure[];academy?:Academy;world?:Pick<NonNullable<CampaignCareer["world"]>,"clubs"> };

/** Exclusive local worlds derive one authoritative ownership registry from professional contracts. */
export const EXCLUSIVE_ROSTER_CAP=12;
export const exclusiveMarket=(context:GenerationContext)=>context.generation?.version===2||context.generation?.version===3;
export const draftMarket=(context:GenerationContext)=>context.generation?.version===3;
export const OPENING_ROSTER_SIZE=10;
export type OpeningDraft = {version:1;order:string[];picks:{clubId:string;playerId:string}[]};

export function openingDraftOrder(seed:string) {
  return clubs.map(club=>club.id).sort((a,b)=>stableHash(seed+":draft:"+a)-stableHash(seed+":draft:"+b)||a.localeCompare(b));
}

export function validOpeningDraft(career:CampaignCareer) {
  if(!draftMarket(career))return career.world?.openingDraft===undefined;
  const draft=career.world?.openingDraft;
  if(!draft||draft.version!==1||!Array.isArray(draft.order)||!Array.isArray(draft.picks))return false;
  const order=openingDraftOrder(career.generation!.seed);
  if(JSON.stringify(draft.order)!==JSON.stringify(order)||draft.picks.length!==clubs.length*OPENING_ROSTER_SIZE)return false;
  const activeTeams=[career,...career.world!.clubs];
  const known=new Set(playerCatalog.map(p=>p.id)),seen=new Set<string>();
  const byClub=new Map(activeTeams.map(team=>[team.clubId,[] as string[]]));
  for(let i=0;i<draft.picks.length;i++){
    const pick=draft.picks[i];
    const expected=order[Math.floor(i/order.length)%2?order.length-1-i%order.length:i%order.length];
    if(!pick||pick.clubId!==expected||!known.has(pick.playerId)||seen.has(pick.playerId))return false;
    seen.add(pick.playerId);byClub.get(pick.clubId)!.push(pick.playerId);
  }
  return activeTeams.every(team=>{
    const ids=byClub.get(team.clubId)!;
    return ids.length===OPENING_ROSTER_SIZE&&ids.every((id,i)=>team.transactions[i]?.playerId===id
      &&team.transactions[i].date===GAME_START_DATE);
  });
}

export function ownershipIndex(teams:readonly MarketTeam[]) {
  const owners=new Map<string,string>(),retired=new Set<string>(),duplicates=new Set<string>();
  for(const team of teams){
    for(const row of team.contracts){
      if(owners.has(row.playerId))duplicates.add(row.playerId);
      else owners.set(row.playerId,team.clubId);
    }
    for(const row of team.departed??[])if(row.reason==="retired")retired.add(row.contract.playerId);
  }
  return {owners,retired,duplicates};
}

function teams(context:MarketContext):MarketTeam[] {
  return [...(context.clubId?[{clubId:context.clubId,contracts:context.contracts??[],departed:context.departed,academy:context.academy}]:[]),...(context.world?.clubs??[])];
}
export function worldOwnership(context:MarketContext) {return ownershipIndex(teams(context));}
export function otherClubOwner(context:MarketContext,id:string) {
  if(!exclusiveMarket(context)||!context.world)return undefined;
  const owner=worldOwnership(context).owners.get(id);
  return owner===context.clubId?undefined:owner;
}
export function retiredInWorld(context:MarketContext,id:string) {
  return exclusiveMarket(context)&&worldOwnership(context).retired.has(id);
}
export function exclusiveAvailable(context:MarketContext,catalog:readonly Player[]) {
  if(!exclusiveMarket(context))return [...catalog];
  const index=worldOwnership(context);
  return catalog.filter(p=>!index.owners.has(p.id)&&!index.retired.has(p.id));
}
export function validExclusiveOwnership(career:CampaignCareer) {
  if(!exclusiveMarket(career))return true;
  if(!career.world)return false;
  const roster=teams(career),{owners,retired,duplicates}=ownershipIndex(roster);
  if(draftMarket(career)&&(!validOpeningDraft(career)||roster.some(team=>team.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length>6)))return false;
  if(draftMarket(career)){
    const academyIds=new Set<string>();
    for(const team of roster)for(const row of academyRoster(team)){
      if(academyIds.has(row.profile.id)||owners.has(row.profile.id)||retired.has(row.profile.id))return false;
      academyIds.add(row.profile.id);
    }
  }
  if(duplicates.size||[...retired].some(id=>owners.has(id))||roster.some(team=>team.contracts.length>EXCLUSIVE_ROSTER_CAP))return false;
  if(draftMarket(career)){
    // Every outgoing transfer must have one matching incoming contract, including after later departures.
    const receipts=roster.flatMap(team=>[...team.contracts,...(team.departed??[]).map(d=>d.contract)].filter(c=>c.transferFrom!==undefined).map(c=>({clubId:team.clubId,c})));
    const sales=roster.flatMap(team=>(team.departed??[]).filter(d=>d.reason==="transfer").map(d=>({clubId:team.clubId,d})));
    if(receipts.length!==sales.length||sales.some(({clubId,d})=>receipts.filter(({clubId:to,c})=>to===d.destination&&c.transferFrom===clubId&&c.playerId===d.contract.playerId&&Date.parse(c.signedAt)/86_400_000===d.day&&c.signingFeeEUR===d.gross).length!==1))return false;
    if(receipts.some(({clubId:to,c})=>sales.filter(({clubId,d})=>to===d.destination&&c.transferFrom===clubId&&c.playerId===d.contract.playerId&&Date.parse(c.signedAt)/86_400_000===d.day&&c.signingFeeEUR===d.gross).length!==1))return false;
  }
  const intervals=new Map<string,{start:number;end:number;retired:boolean}[]>();
  const add=(contract:OwnedContract,end:number,retired=false)=>{
    const rows=intervals.get(contract.playerId)??[];
    rows.push({start:Date.parse(contract.signedAt)/86_400_000,end,retired});
    intervals.set(contract.playerId,rows);
  };
  for(const team of roster){
    team.contracts.forEach(row=>add(row,Infinity));
    team.departed?.forEach(row=>add(row.contract,row.day,row.reason==="retired"));
  }
  for(const rows of intervals.values()){
    rows.sort((a,b)=>a.start-b.start||a.end-b.end);
    if(rows.some((row,i)=>!Number.isFinite(row.start)||row.start>row.end||i>0&&(row.start<rows[i-1].end||draftMarket(career)&&rows[i-1].retired)))return false;
  }
  return true;
}
