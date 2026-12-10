import { CLUB_ECONOMY, type ClubEconomy, type MatchSettlement } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { preseasonCompetition } from "./competition/preseason";
import type { MatchResult } from "./simulation/types";
import { energySnapshot } from "./simulation/energy";
export function matchSettlement(result:MatchResult):MatchSettlement {
  const resultAwardEUR=result.ownScore>result.opponentScore?CLUB_ECONOMY.winEUR:CLUB_ECONOMY.lossEUR;
  const operatingCostEUR=result.home?CLUB_ECONOMY.homeCostEUR:CLUB_ECONOMY.awayCostEUR;
  return {fixtureId:result.fixtureId,round:result.round,settledAt:result.playedAt,resultAwardEUR,appearanceEUR:CLUB_ECONOMY.appearanceEUR,operatingCostEUR,netEUR:resultAwardEUR+CLUB_ECONOMY.appearanceEUR-operatingCostEUR};
}
function placement(career:Pick<CampaignCareer,"clubId"|"season">,results:MatchResult[],now:number) {
  const competition=preseasonCompetition(career.clubId,career.season,results);
  if(!competition.complete)throw new Error("Odmena za umiestnenie je dostupná až po dokončení 20 zápasov turnaja.");
  const rank=competition.standings.find(row=>row.club.id===career.clubId)!.rank;
  return {competitionId:competition.id,rank,amountEUR:CLUB_ECONOMY.placementEUR[rank-1],settledAt:now};
}
/** Used in the same atomic career write as the match and energy. Never called by replay. */
export function settleNewMatch(career:CampaignCareer,result:MatchResult) {
  if(result.round!==(career.simulation?.results.length??0)+1)throw new Error("Neplatné poradie finančného zúčtovania.");
  const previous=career.economy??{version:1 as const,modelVersion:CLUB_ECONOMY.version,startsAtRound:result.round,settlements:[]};
  if(previous.settlements.some(item=>item.fixtureId===result.fixtureId)||previous.placement)throw new Error("Zápas alebo turnaj už bol finančne zúčtovaný.");
  const receipt=matchSettlement(result);
  const economy:ClubEconomy={...previous,settlements:[...previous.settlements,receipt]};
  const results=[...(career.simulation?.results??[]),result];
  if(results.length===20)economy.placement=placement(career,results,result.playedAt);
  return {economy,budgetEur:career.budgetEur+receipt.netEUR+(economy.placement?.amountEUR??0)};
}
/** Explicit one-time placement payment for a career completed before this feature. */
export function settleCompletedTournament(career:CampaignCareer,now=Date.now()):CampaignCareer {
  if(career.economy)throw new Error("Turnaj už má finančné zúčtovanie. Odmena za umiestnenie už bola pripísaná alebo turnaj ešte pokračuje.");
  if(!Number.isSafeInteger(now)||now<0||now>8640000000000000||energySnapshot(career,now).clockProblem)throw new Error("Čas zariadenia je neplatný alebo sa vrátil späť.");
  const reward=placement(career,career.simulation?.results??[],now);
  const economy:ClubEconomy={version:1,modelVersion:CLUB_ECONOMY.version,startsAtRound:21,settlements:[],placement:reward};
  return {...career,revision:career.revision+1,budgetEur:career.budgetEur+reward.amountEUR,economy};
}
