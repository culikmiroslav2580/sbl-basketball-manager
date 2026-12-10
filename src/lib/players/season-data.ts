import type { RawPlayer } from "./types";
import type { SeasonStats } from "./performance-types";
export function seasonFromRaw(player:RawPlayer):SeasonStats|null {
 const s=player.stats;if(!player.statsContext||s.games===null)return null;
 const source=player.sourceReferences.find(ref=>ref.fields.includes("stats"));if(!source)return null;
 return {season:player.season,units:"totals",gamesPlayed:s.games,gamesAvailable:null,minutes:s.minutes,points:s.points,assists:s.assists,rebounds:s.offensiveRebounds===null||s.defensiveRebounds===null?null:s.offensiveRebounds+s.defensiveRebounds,steals:s.steals,blocks:s.blocks,turnovers:s.turnovers,FGA:s.twoPointAttempted===null||s.threePointAttempted===null?null:s.twoPointAttempted+s.threePointAttempted,FTA:s.freeThrowAttempted,FGM:s.twoPointMade===null||s.threePointMade===null?null:s.twoPointMade+s.threePointMade,threePM:s.threePointMade,FTM:s.freeThrowMade,gameLogs:null,source:source.url,sourceDate:source.accessedAt,throughDate:player.statsContext.throughDate,minutesPrecision:player.statsContext.minutesPrecision};
}
export function rawFromSeason(s:SeasonStats):RawPlayer["stats"] {
 return {games:s.gamesPlayed,minutes:s.minutes,points:s.points,twoPointMade:s.FGM===null||s.threePM===null?null:s.FGM-s.threePM,twoPointAttempted:s.twoPA??null,threePointMade:s.threePM,threePointAttempted:s.threePA??null,freeThrowMade:s.FTM,freeThrowAttempted:s.FTA,offensiveRebounds:s.offensiveRebounds??null,defensiveRebounds:s.defensiveRebounds??null,assists:s.assists,turnovers:s.turnovers,steals:s.steals,blocks:s.blocks,fouls:null};
}
