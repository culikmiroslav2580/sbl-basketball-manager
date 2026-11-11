import { clubs } from "./clubs";
import { CAMPAIGN_SEASON } from "./game-config";
import { stableHash } from "../lib/players/ratings";

export type DemoLeagueGame = { homeId: string; awayId: string; homeScore: number; awayScore: number };
/** Fictional fixed showcase. Never mixed with career friendlies or official results. */
export const demoLeagueGames: DemoLeagueGame[] = clubs.flatMap((home, index) => clubs.slice(index + 1).map(away => {
  const seed = `standings-demo:${CAMPAIGN_SEASON}:${home.id}:${away.id}`;
  let homeScore = 68 + stableHash(`${seed}:home`) % 31;
  const awayScore = 68 + stableHash(`${seed}:away`) % 31;
  if (homeScore === awayScore) homeScore++;
  return { homeId: home.id, awayId: away.id, homeScore, awayScore };
}));
export const demoStandings = clubs.map(club => {
  const games = demoLeagueGames.filter(game => game.homeId === club.id || game.awayId === club.id);
  const performances = games.map(game => {
    const home = game.homeId === club.id;
    return { scored: home ? game.homeScore : game.awayScore, conceded: home ? game.awayScore : game.homeScore };
  });
  const wins = performances.filter(game => game.scored > game.conceded).length;
  const scored = performances.reduce((sum, game) => sum + game.scored, 0);
  const conceded = performances.reduce((sum, game) => sum + game.conceded, 0);
  return { club, played: games.length, wins, losses: games.length - wins, scored, conceded, difference: scored - conceded, percentage: wins / games.length * 100, form: performances.slice(-5).map(game => game.scored > game.conceded ? "V" : "P") };
}).sort((a, b) => b.wins - a.wins || b.difference - a.difference || a.club.name.localeCompare(b.club.name, "sk"))
  .map((row, index) => ({ ...row, rank: index + 1 }));
