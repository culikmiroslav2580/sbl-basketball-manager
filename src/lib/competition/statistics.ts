import type { CampaignCareer } from "../career-state";
import { instanceOnDay } from "../players/contract-history";
import { preseasonSchedule } from "./preseason";
import { postseasonView } from "./postseason";
import { leagueFixtures } from "./league-rules";
import { line, type LeagueLine } from "./league-state";

export type CompetitionFilter = "all" | "preseason" | "league" | "play-in" | "playoffs";
export function playerStatistics(career: CampaignCareer, filter: CompetitionFilter) {
  function blank(clubId: string, playerId: string) {
    return { clubId, playerId, games: 0, points: 0, minutes: 0, assists: 0, rebounds: 0, steals: 0, blocks: 0, turnovers: 0,
      made: 0, attempts: 0, doubleDouble: 0, shootingGames: 0 };
  }
  const byInstance = new Map<string, ReturnType<typeof blank>>();
  function add(clubId: string, rows: LeagueLine[], duration: number, day: number, full = true) {
    for (const item of rows) {
      const [id, min, points, assists, rebounds, steals, blocks, turnovers, two, twoA, three, threeA] = item;
      const key = instanceOnDay(career, clubId, id, day);
      const row = byInstance.get(key) ?? blank(clubId, id);
      row.games++; row.minutes += full ? item[16]??min * duration / 40 : min;
      row.points += points; row.assists += assists; row.rebounds += rebounds; row.steals += steals;
      row.blocks += blocks; row.turnovers += turnovers;
      if (full) { row.made += two + three; row.attempts += twoA + threeA; row.shootingGames++; }
      if ([points, assists, rebounds, steals, blocks].filter(n => n >= 10).length >= 2) row.doubleDouble++;
      byInstance.set(key, row);
    }
  }
  if (filter === "all" || filter === "preseason") {
    for (const game of career.simulation?.results ?? []) {
      add(career.clubId, game.players.map(line), game.duration, career.calendar.matchDays[game.round - 1]);
      if (game.opponentPlayers) add(game.opponentClubId, game.opponentPlayers.map(line), game.duration, career.calendar.matchDays[game.round - 1]);
    }
    const fixtures = new Map(preseasonSchedule(career.clubId, career.season).map(f => [f.id, f]));
    for (const game of career.world?.games ?? []) {
      const fixture = fixtures.get(game.id)!;
      const compact = (rows: typeof game.homePlayers) => rows.map(row => [...row,0,0,0,0,0,0,0,0] as LeagueLine);
      add(fixture.homeId, compact(game.homePlayers), game.duration, career.calendar.matchDays[fixture.stage - 1], false);
      add(fixture.awayId, compact(game.awayPlayers), game.duration, career.calendar.matchDays[fixture.stage - 1], false);
    }
  }
  if ((filter === "all" || filter === "league") && career.league) {
    const fixtures = leagueFixtures(career.season, career.league.startDay, career.league.finalSeeds);
    career.league.games.forEach((game, i) => {
      add(fixtures[i].homeId, game.home, game.duration, fixtures[i].day);
      add(fixtures[i].awayId, game.away, game.duration, fixtures[i].day);
    });
  }
  if (filter === "all" || filter === "play-in" || filter === "playoffs") {
    for (const {fixture,game} of postseasonView(career)?.played ?? []) {
      if (filter !== "all" && (fixture.stage === "play-in") !== (filter === "play-in")) continue;
      add(fixture.homeId,game.home,game.duration,fixture.day);
      add(fixture.awayId,game.away,game.duration,fixture.day);
    }
  }
  return [...byInstance.entries()].map(([id, row]) => ({ id, ...row, fg: row.attempts ? row.made / row.attempts * 100 : null }));
}

export const leaderMetrics = {
  points: "Body na zápas", rebounds: "Doskoky na zápas", assists: "Asistencie na zápas", steals: "Zisky na zápas",
  blocks: "Bloky na zápas", fg: "Úspešnosť streľby", minutes: "Minúty na zápas", doubleDouble: "Double-double",
} as const;
export type LeaderMetric = keyof typeof leaderMetrics;
export type PlayerTotals = ReturnType<typeof playerStatistics>[number];
export function leaderValue(row: PlayerTotals, metric: LeaderMetric) {
  if (metric === "fg") return row.fg ?? 0;
  if (metric === "doubleDouble") return row.doubleDouble;
  return row[metric] / row.games;
}
export function leaderboard(rows: PlayerTotals[], metric: LeaderMetric, teamGames: ReadonlyMap<string, number>) {
  return rows.filter(row => row.games >= Math.max(3, Math.ceil((teamGames.get(row.clubId) ?? 0) * .5))
    && (metric !== "fg" || row.attempts >= 20 && row.shootingGames >= 3))
    .sort((a,b) => leaderValue(b, metric) - leaderValue(a, metric) || b.games - a.games || a.id.localeCompare(b.id));
}
