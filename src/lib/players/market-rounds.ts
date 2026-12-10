import { ratePerformance } from "./performance";
import { quotePlayer } from "./economy";
import type { Player } from "./types";
import { monthlyFromWeekly, smoothPrice } from "./pricing";
export type PlayerMarketSnapshot={playerId:string;overall:number;potential:number|null;confidence:number;transferValue:number;weeklyWage:number};
export type MarketRound={roundId:string;updatedAt:number;players:PlayerMarketSnapshot[]};
export type PlayerMarketState={version:1;rounds:MarketRound[]};
/** Re-run the rating model from sourced season inputs when a game round closes. */
export function recalculateMarketCatalog(catalog:readonly Player[]):Player[] {
 const pool=catalog.map(player=>({id:player.id,positions:player.positions,birthDate:player.birthDate,current:player.statsSeason??null,previous:player.statsPreviousSeason??null}));
 return catalog.map((player,index)=>{
  if(!player.performance)return player;
  const performance=ratePerformance(pool[index],pool);
  const rated={...player,performance,overall:performance.overall,overallRating:performance.overall,potential:performance.potential,confidence:performance.confidence,ratingUpdatedAt:performance.updatedAt};
  return {...rated,...quotePlayer(rated)};
 });
}
export function processMarketRound(previous:PlayerMarketState|undefined,roundId:string,catalog:readonly Player[],updatedAt:number):PlayerMarketState {
 if(previous?.rounds.some(round=>round.roundId===roundId))return previous;
 const old=previous?.rounds.at(-1)?.players??[];
 const players=catalog.map(player=>{const last=old.find(p=>p.playerId===player.id);return {playerId:player.id,overall:player.overallRating,potential:player.potential,confidence:player.confidence??0,transferValue:last?smoothPrice(last.transferValue,player.marketValueEUR):player.marketValueEUR,weeklyWage:player.weeklyWage??Math.round(player.monthlyWageEUR*12/52)};});
 return {version:1,rounds:[...(previous?.rounds??[]),{roundId,updatedAt,players}]};
}
export function marketCatalog(career:{playerMarket?:PlayerMarketState},catalog:readonly Player[]):Player[] {
 const snapshots=career.playerMarket?.rounds.at(-1)?.players;
 return catalog.map(player=>{const saved=snapshots?.find(row=>row.playerId===player.id);return saved?{...player,overall:saved.overall,overallRating:saved.overall,potential:saved.potential,confidence:saved.confidence,marketValueEUR:saved.transferValue,transferValue:saved.transferValue,weeklyWage:saved.weeklyWage,monthlyWageEUR:monthlyFromWeekly(saved.weeklyWage)}:player;});
}
/** Additive save validation, including known fixture chronology; no new IDs may overwrite old identities. */
export function validPlayerMarket(value:unknown,results:readonly {fixtureId:string;playedAt:number}[]):value is PlayerMarketState {
 if(!value||typeof value!=="object"||!("version" in value)||value.version!==1||!("rounds" in value)||!Array.isArray(value.rounds)||!value.rounds.length||value.rounds.length>results.length)return false;
 let prev=-1;const ids=new Set<string>();let expectedPlayers:string[]|undefined;
 for(const r of value.rounds){if(!r||typeof r!=="object"||typeof r.roundId!=="string"||ids.has(r.roundId)||!Array.isArray(r.players)||!r.players.length||r.players.length>1000)return false;const index=results.findIndex(result=>result.fixtureId===r.roundId);if(index<=prev||(prev>=0&&index!==prev+1)||results[index]?.playedAt!==r.updatedAt)return false;prev=index;ids.add(r.roundId);const players=new Set<string>();for(const p of r.players){if(!p||typeof p.playerId!=="string"||!p.playerId||players.has(p.playerId)||!Number.isInteger(p.overall)||p.overall<40||p.overall>99||(p.potential!==null&&(!Number.isInteger(p.potential)||p.potential<p.overall||p.potential>99))||!Number.isInteger(p.confidence)||p.confidence<0||p.confidence>100||!Number.isSafeInteger(p.transferValue)||p.transferValue<0||p.transferValue%100!==0||!Number.isSafeInteger(p.weeklyWage)||p.weeklyWage<0||p.weeklyWage%10!==0)return false;players.add(p.playerId);}const sorted=Array.from(players).sort();if(expectedPlayers&&JSON.stringify(sorted)!==JSON.stringify(expectedPlayers))return false;expectedPlayers=sorted;}
 return prev===results.length-1;
}
