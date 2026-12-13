import { CLUB_ECONOMY, type ClubEconomy, type MatchSettlement } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { preseasonCompetition } from "./competition/preseason";
import type { MatchResult } from "./simulation/types";
import { gameActionTime } from "./game-calendar";
export function matchAmounts(won: boolean, home: boolean) {
  const resultAwardEUR = won ? CLUB_ECONOMY.winEUR : CLUB_ECONOMY.lossEUR;
  const operatingCostEUR = home ? CLUB_ECONOMY.homeCostEUR : CLUB_ECONOMY.awayCostEUR;
  const appearanceEUR = CLUB_ECONOMY.appearanceEUR;
  return { resultAwardEUR, operatingCostEUR, appearanceEUR, netEUR: resultAwardEUR + appearanceEUR - operatingCostEUR };
}

export function matchSettlement(result: MatchResult): MatchSettlement {
  return { fixtureId: result.fixtureId, round: result.round, settledAt: result.playedAt,
    ...matchAmounts(result.ownScore > result.opponentScore, result.home) };
}
function placement(career:Pick<CampaignCareer,"clubId"|"season"|"world">,results:MatchResult[],now:number) {
  const competition=preseasonCompetition(career.clubId,career.season,results,career.world?.games);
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
export function settleCompletedTournament(career:CampaignCareer):CampaignCareer {
  if(career.economy)throw new Error("Turnaj už má finančné zúčtovanie. Odmena za umiestnenie už bola pripísaná alebo turnaj ešte pokračuje.");
  const reward=placement(career,career.simulation?.results??[],gameActionTime(career));
  const economy:ClubEconomy={version:1,modelVersion:CLUB_ECONOMY.version,startsAtRound:21,settlements:[],placement:reward};
  return {...career,revision:career.revision+1,budgetEur:career.budgetEur+reward.amountEUR,economy};
}
