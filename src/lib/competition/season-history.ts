import type { CampaignCareer } from "../career-state";
import { leagueScores } from "./league-state";
import { postseasonView } from "./postseason";
import { leaderboard, playerStatistics, type PlayerTotals } from "./statistics";

export function performanceIndex(row: PlayerTotals) {
  return (row.points + row.rebounds + row.assists + row.steals + row.blocks - row.turnovers - (row.attempts-row.made))/row.games;
}

export function seasonHistory(career: CampaignCareer) {
  const view = postseasonView(career);
  if (!view?.champion) return null;
  const id = `${career.league!.competitionId}:history:v1`;
  const league = playerStatistics(career,"league");
  const playoffs = playerStatistics(career,"playoffs");
  const own = playerStatistics(career,"all").filter(row => row.clubId === career.clubId);
  const post = view.played.filter(row => row.fixture.stage !== "play-in");
  const teamGames = new Map<string,number>();
  for (const {fixture} of post) for (const club of [fixture.homeId,fixture.awayId]) teamGames.set(club,(teamGames.get(club) ?? 0)+1);
  const leagueGames = new Map([...view.rank.keys()].map(club => [club,30]));
  const mvp = (rows: PlayerTotals[], games: Map<string,number>) => leaderboard(rows,"points",games)
    .sort((a,b) => performanceIndex(b)-performanceIndex(a) || b.games-a.games || a.id.localeCompare(b.id))[0];
  const awards = [
    ["scoring","Najlepší strelec ligy",leaderboard(league,"points",leagueGames)[0]],
    ["rebounds","Najlepší doskakujúci hráč",leaderboard(league,"rebounds",leagueGames)[0]],
    ["assists","Najlepší nahrávač",leaderboard(league,"assists",leagueGames)[0]],
    ["league-mvp","MVP základnej časti",mvp(league,leagueGames)],
    ["playoffs-mvp","MVP play-off",mvp(playoffs,teamGames)],
  ] as const;
  const won = (home: string, a: number, b: number) => home === career.clubId ? a > b : b > a;
  const games = [...leagueScores(career), ...view.played.map(({fixture,game}) => ({...fixture,...game}))]
    .filter(game => [game.homeId,game.awayId].includes(career.clubId));
  const prep = career.simulation?.results ?? [];
  const wins = games.filter(g => won(g.homeId,g.homeScore,g.awayScore)).length + prep.filter(g => g.ownScore > g.opponentScore).length;
  return { id, season: career.season, champion: view.champion, runnerUp: view.runnerUp!, third: view.third!,
    clubId: career.clubId, rank: view.rank.get(career.clubId)!, wins, losses: games.length+prep.length-wins,
    reached: view.series.filter(s => s.teams.includes(career.clubId)).at(-1)?.stage,
    series: view.series.map(({id,stage,teams,wins,winner}) => ({id,stage,teams,wins,winner})),
    ownLeaders: [...own].sort((a,b) => b.points-a.points || a.id.localeCompare(b.id)).slice(0,3),
    records: { highestScore: Math.max(...view.played.flatMap(({game}) => [game.homeScore,game.awayScore])),
      largestMargin: Math.max(...view.played.map(({game}) => Math.abs(game.homeScore-game.awayScore))) },
    awards: awards.flatMap(([key,label,player]) => player ? [{id:`${id}:award:${key}`,label,player,
      value: key.endsWith("mvp") ? performanceIndex(player) : key === "scoring" ? player.points/player.games : key === "rebounds" ? player.rebounds/player.games : player.assists/player.games}] : []) };
}

export function finalPlacements(history: NonNullable<ReturnType<typeof seasonHistory>>, standings: { clubId: string; rank: number }[]) {
  const rank = new Map(standings.map(row => [row.clubId, row.rank]));
  const finalists = [history.champion, history.runnerUp, history.third];
  for (const stage of ["semifinal", "quarterfinal", "play-in"] as const) {
    finalists.push(...history.series.filter(row => row.stage === stage)
      .flatMap(row => row.teams).filter(id => !finalists.includes(id))
      .filter((id, i, all) => all.indexOf(id) === i).sort((a, b) => rank.get(a)! - rank.get(b)!));
  }
  finalists.push(...standings.map(row => row.clubId).filter(id => !finalists.includes(id)));
  return finalists.map((clubId, i) => ({ clubId, rank: i + 1 }));
}
