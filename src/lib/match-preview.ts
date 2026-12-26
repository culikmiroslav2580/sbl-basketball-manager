import type { CampaignCareer } from "./career-state";
import { leagueScores } from "./competition/league-state";
import { leagueStandings } from "./competition/league-rules";
import { preseasonCompetition } from "./competition/preseason";
import { postseasonView } from "./competition/postseason";

export type PreviewGame = { id: string; day: number; homeId: string; awayId: string; homeScore: number; awayScore: number };
export type PreviewResult = { id: string; day: number; opponentId: string; scored: number; conceded: number; win: boolean };
function resultsFor(games: readonly PreviewGame[], clubId: string) {
  return games.flatMap(game => {
    const home = game.homeId === clubId;
    if (!home && game.awayId !== clubId) return [];
    const scored = home ? game.homeScore : game.awayScore, conceded = home ? game.awayScore : game.homeScore;
    return [{ id:game.id,day:game.day,opponentId:home ? game.awayId : game.homeId,scored,conceded,win:scored>conceded }];
  });
}
export function clubMatchForm(games: readonly PreviewGame[], clubId: string) {
  const results = resultsFor(games,clubId);
  const recent = [...results].sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id)).slice(-5);
  const played = results.length, wins = results.filter(row=>row.win).length;
  return {played,wins,losses:played-wins,recent,
    pointsFor:played ? results.reduce((sum,row)=>sum+row.scored,0)/played : null,
    pointsAgainst:played ? results.reduce((sum,row)=>sum+row.conceded,0)/played : null};
}

/** Uses only recorded matches in the active competition. No future, guessed or hidden scouting data. */
export function matchPreview(career: CampaignCareer, opponentId: string) {
  const regular = leagueScores(career);
  const post = postseasonView(career);
  const prep = career.league ? [] : preseasonCompetition(career.clubId,career.season,career.simulation?.results??[],career.world?.games).games
    .filter(game=>game.source!=="model").map(game=>({...game,day:career.calendar.matchDays[game.stage-1]}));
  const games: PreviewGame[] = career.league ? [...regular,...(post?.played??[]).map(({fixture,game})=>({...fixture,homeScore:game.homeScore,awayScore:game.awayScore}))] : prep;
  const standings = career.league && regular.length ? leagueStandings(regular,career.standingsSeed??career.careerId) : [];
  const rank = (clubId:string) => standings.find(row=>row.clubId===clubId&&row.played)?.rank ?? null;
  const own = {...clubMatchForm(games,career.clubId),rank:rank(career.clubId)};
  const opponent = {...clubMatchForm(games,opponentId),rank:rank(opponentId)};
  const headToHead = resultsFor(games.filter(game=>[game.homeId,game.awayId].includes(career.clubId)&&[game.homeId,game.awayId].includes(opponentId)),career.clubId)
    .sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id)).slice(0,3);
  const series = post?.series.find(row=>!row.winner&&row.teams.includes(career.clubId)&&row.teams.includes(opponentId));
  return {scope:career.league?"Liga a play-off":"Prípravná séria",own,opponent,headToHead,
    series:series ? {own:series.wins[series.teams[0]===career.clubId?0:1],opponent:series.wins[series.teams[0]===opponentId?0:1],target:series.target} : null};
}
