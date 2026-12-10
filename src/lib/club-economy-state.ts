import { CLUB_ECONOMY, type ClubEconomy } from "../data/club-economy";
import { matchSettlement } from "./club-economy";
import { preseasonCompetition } from "./competition/preseason";
import type { AILeagueResult } from "./game-world";
import type { MatchResult } from "./simulation/types";
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const time=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
export function isClubEconomy(value:unknown,career:{clubId:string;season:string},results:MatchResult[], aiResults?: AILeagueResult[]):value is ClubEconomy {
  if(!object(value)||value.version!==1||value.modelVersion!==CLUB_ECONOMY.version||typeof value.startsAtRound!=="number"||!Number.isInteger(value.startsAtRound)||value.startsAtRound<1||value.startsAtRound>21||!Array.isArray(value.settlements)||!results.length||value.startsAtRound>results.length+1)return false;
  if(value.settlements.length!==results.length-value.startsAtRound+1)return false;
  for(let i=0;i<value.settlements.length;i++){
    const receipt=value.settlements[i],expected=matchSettlement(results[value.startsAtRound-1+i]);
    if(!object(receipt)||!Object.entries(expected).every(([key,expectedValue])=>receipt[key]===expectedValue))return false;
  }
  if(results.length===20){
    const p=value.placement,competition=preseasonCompetition(career.clubId,career.season,results,aiResults);
    const rank=competition.standings.find(row=>row.club.id===career.clubId)!.rank;
    if(!object(p)||p.competitionId!==competition.id||p.rank!==rank||p.amountEUR!==CLUB_ECONOMY.placementEUR[rank-1]||!time(p.settledAt)||p.settledAt<results[19].playedAt)return false;
    if(value.startsAtRound<=20&&p.settledAt!==results[19].playedAt)return false;
  }else if(value.placement!==undefined||!value.settlements.length)return false;
  return true;
}
