import { clubs } from "../../data/clubs";
import { stableHash } from "../players/ratings";
import type { AILeagueResult } from "../game-world";
import type { MatchResult } from "../simulation/types";

export type TournamentGame = { id:string; stage:number; homeId:string; awayId:string; homeScore:number; awayScore:number; source:"career"|"model"|"ai" };
export type ScheduledTournamentGame = Pick<TournamentGame, "id" | "stage" | "homeId" | "awayId"> & { user: boolean };

function* preparationPairs() {
  let rotation: (string | null)[] = [...clubs.map(club => club.id), null];
  for (let round = 0; round < rotation.length - 1; round++) {
    const pairs: [string, string][] = [];
    for (let index = 0; index < rotation.length / 2; index++) {
      const a = rotation[index], b = rotation[rotation.length - 1 - index];
      if (a && b) pairs.push(round % 2 ? [b, a] : [a, b]);
    }
    yield pairs;
    rotation = [rotation[0], rotation[rotation.length - 1], ...rotation.slice(1, -1)];
  }
}

/** Two shared legs. The odd club count requires a bye in each calendar round. */
export function sharedPreparation(season: string) {
  const rounds = [...preparationPairs()];
  return [...rounds, ...rounds.map(pairs => pairs.map(([a,b]) => [b,a] as const))]
    .map((pairs, index) => pairs.map(([homeId,awayId]) => ({
      id: `preseason:${season}:${homeId}:${awayId}`, round: index+1, homeId, awayId,
    })));
}

export function preseasonSchedule(clubId: string, season: string): ScheduledTournamentGame[] {
  const opponents = clubs.filter(club => club.id !== clubId);
  const games: ScheduledTournamentGame[] = [];
  for (const pairs of preparationPairs()) {
    const ownOpponent = pairs.find(pair => pair.includes(clubId))?.find(id => id !== clubId);
    const stageInHalf = ownOpponent ? opponents.findIndex(club => club.id === ownOpponent) + 1 : opponents.length;
    for (let half = 0; half < 2; half++) for (const pair of pairs) {
      const user = pair.includes(clubId);
      const homeId = user ? (half === 0 ? clubId : ownOpponent!) : pair[half];
      const awayId = user ? (half === 0 ? ownOpponent! : clubId) : pair[1 - half];
      games.push({ id: `preseason:${season}:${homeId}:${awayId}`, stage: stageInHalf + half * opponents.length, homeId, awayId, user });
    }
  }
  return games.sort((a, b) => a.stage - b.stage || a.id.localeCompare(b.id));
}

export function preseasonCompetition(clubId: string, season: string, results: readonly MatchResult[], aiResults: readonly AILeagueResult[] = []) {
  const stored = new Map(aiResults.map(game => [game.id, game]));
  const games: TournamentGame[] = [];
  for (const fixture of preseasonSchedule(clubId, season)) {
    if (fixture.stage > results.length) break;
    const { user, ...game } = fixture;
    if (user) {
      const result = results[fixture.stage - 1];
      games.push({ ...game, homeScore: result.home ? result.ownScore : result.opponentScore,
        awayScore: result.home ? result.opponentScore : result.ownScore, source: "career" });
      continue;
    }
    const played = stored.get(fixture.id);
    if (played) {
      games.push({ ...game, homeScore: played.homeScore, awayScore: played.awayScore, source: "ai" });
      continue;
    }
    const seed = `preseason-model-1:${season}:${game.homeId}:${game.awayId}`;
    let homeScore = 65 + stableHash(`${seed}:home`) % 34;
    const awayScore = 65 + stableHash(`${seed}:away`) % 34;
    if (homeScore === awayScore) homeScore++;
    games.push({ ...game, homeScore, awayScore, source: "model" });
  }
  return {id:`preseason:${season}:${clubId}`,games,standings:preseasonStandings(games),complete:results.length===(clubs.length-1)*2};
}

export function preseasonStandings(games: readonly Pick<TournamentGame,"homeId"|"awayId"|"homeScore"|"awayScore">[]) {
  return clubs.map(club=>{
    const performances=games.filter(game=>game.homeId===club.id||game.awayId===club.id).map(game=>({scored:game.homeId===club.id?game.homeScore:game.awayScore,conceded:game.homeId===club.id?game.awayScore:game.homeScore}));
    const wins=performances.filter(game=>game.scored>game.conceded).length;
    const scored=performances.reduce((sum,game)=>sum+game.scored,0),conceded=performances.reduce((sum,game)=>sum+game.conceded,0);
    return {club,played:performances.length,wins,losses:performances.length-wins,scored,conceded,difference:scored-conceded,percentage:performances.length?wins/performances.length*100:0,form:performances.slice(-5).map(game=>game.scored>game.conceded?"V":"P")};
  }).sort((a,b)=>b.wins-a.wins||b.difference-a.difference||b.scored-a.scored||a.club.name.localeCompare(b.club.name,"sk")).map((row,index)=>({...row,rank:index+1}));
}
