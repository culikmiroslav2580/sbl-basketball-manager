import type { CampaignCareer } from "../career-state";
import type { GenerationContext } from "./generation";
import type { OwnedContract, Player } from "./types";
import type { Departure } from "./contract-history";

type MarketTeam = { clubId:string;contracts:readonly OwnedContract[];departed?:readonly Departure[] };
export type MarketContext = GenerationContext & { clubId?:string;contracts?:readonly OwnedContract[];departed?:readonly Departure[];world?:Pick<NonNullable<CampaignCareer["world"]>,"clubs"> };

/** Version 2 local worlds have exactly one active contract for a source identity. */
export const EXCLUSIVE_ROSTER_CAP=12;
export const exclusiveMarket=(context:GenerationContext)=>context.generation?.version===2;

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
  return [...(context.clubId?[{clubId:context.clubId,contracts:context.contracts??[],departed:context.departed}]:[]),...(context.world?.clubs??[])];
}
export function otherClubOwner(context:MarketContext,id:string) {
  return exclusiveMarket(context)?context.world?.clubs.find(club=>club.contracts.some(row=>row.playerId===id))?.clubId:undefined;
}
export function retiredInWorld(context:MarketContext,id:string) {
  return exclusiveMarket(context)&&teams(context).some(team=>team.departed?.some(row=>row.reason==="retired"&&row.contract.playerId===id));
}
export function exclusiveAvailable(context:MarketContext,catalog:readonly Player[]) {
  if(!exclusiveMarket(context))return [...catalog];
  const index=ownershipIndex(teams(context));
  return catalog.filter(p=>!index.owners.has(p.id)&&!index.retired.has(p.id));
}
export function validExclusiveOwnership(career:CampaignCareer) {
  if(!exclusiveMarket(career))return true;
  if(!career.world)return false;
  const roster=teams(career),{owners,retired,duplicates}=ownershipIndex(roster);
  if(duplicates.size||[...retired].some(id=>owners.has(id))||roster.some(team=>team.contracts.length>EXCLUSIVE_ROSTER_CAP))return false;
  const intervals=new Map<string,{start:number;end:number}[]>();
  const add=(contract:OwnedContract,end:number)=>{
    const rows=intervals.get(contract.playerId)??[];
    rows.push({start:Date.parse(contract.signedAt)/86_400_000,end});
    intervals.set(contract.playerId,rows);
  };
  for(const team of roster){
    team.contracts.forEach(row=>add(row,Infinity));
    team.departed?.forEach(row=>add(row.contract,row.day));
  }
  for(const rows of intervals.values()){
    rows.sort((a,b)=>a.start-b.start||a.end-b.end);
    if(rows.some((row,i)=>!Number.isFinite(row.start)||row.start>row.end||i>0&&row.start<rows[i-1].end))return false;
  }
  return true;
}
