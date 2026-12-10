import { clubs } from "../../data/clubs";
import { stableHash } from "../players/ratings";

export const LEAGUE_RULES = { version: 1, engineVersion: "sbl-match-0.3", firstLegs: 2, winPoints: 2, lossPoints: 1, quarterfinal: 6, playIn: 10, gapDays: 3 } as const;
export type LeagueStage = "first" | "final";
export type LeagueFixture = { id: string; round: number; stage: LeagueStage; day: number; homeId: string; awayId: string };
export type LeagueScore = LeagueFixture & { homeScore: number; awayScore: number };
export const leagueClubIds = clubs.map(club => club.id);
export const roundsPerLeg = leagueClubIds.length;
export const firstRounds = roundsPerLeg * LEAGUE_RULES.firstLegs;
export const totalRounds = firstRounds + roundsPerLeg;
export const gamesPerRound = Math.floor(leagueClubIds.length / 2);
export const competitionId = (season: string) => `league:sbl:${season}:v${LEAGUE_RULES.version}`;

export function leagueFixtures(season: string, startDay: number, finalSeeds: readonly string[] = []): LeagueFixture[] {
  const fixtures: LeagueFixture[] = [];
  function leg(ids: readonly string[], legIndex: number) {
    let ring = [...ids, ""];
    for (let round = 0; round < roundsPerLeg; round++) {
      for (let i = 0; i < ring.length / 2; i++) {
        const a = ring[i], b = ring[ring.length - 1 - i];
        if (!a || !b) continue;
        // A circular orientation gives every seed five home dates in each leg.
        const home = (ids.indexOf(b) - ids.indexOf(a) + ids.length) % ids.length <= gamesPerRound ? a : b;
        const away = home === a ? b : a;
        const index = round + roundsPerLeg * legIndex;
        const stage = legIndex < LEAGUE_RULES.firstLegs ? "first" : "final";
        const [homeId, awayId] = stage === "first" && legIndex % 2 === 1 ? [away, home] : [home, away];
        fixtures.push({ id: `${competitionId(season)}:${stage}:${index + 1}:${homeId}:${awayId}`, stage,
          round: index + 1, day: startDay + index * LEAGUE_RULES.gapDays, homeId, awayId });
      }
      ring = [ring[0], ring.at(-1)!, ...ring.slice(1, -1)];
    }
  }
  for (let index = 0; index < LEAGUE_RULES.firstLegs; index++) leg(leagueClubIds, index);
  if (finalSeeds.length) leg(finalSeeds, LEAGUE_RULES.firstLegs);
  return fixtures;
}

function totals(clubId: string, games: readonly LeagueScore[]) {
  const record = { clubId, played: 0, wins: 0, losses: 0, points: 0, scored: 0, conceded: 0, difference: 0,
    homeWins: 0, homeLosses: 0, awayWins: 0, awayLosses: 0, form: [] as ("V" | "P")[], streak: "" };
  let streak = 0;
  for (const game of games) {
    if (game.homeId !== clubId && game.awayId !== clubId) continue;
    const home = game.homeId === clubId;
    const scored = home ? game.homeScore : game.awayScore, conceded = home ? game.awayScore : game.homeScore;
    const win = scored > conceded, outcome = win ? "V" : "P";
    streak = record.form.at(-1) === outcome ? streak + 1 : 1;
    record.form.push(outcome);
    record.played++;
    if (win) { record.wins++; if (home) record.homeWins++; else record.awayWins++; }
    else { record.losses++; if (home) record.homeLosses++; else record.awayLosses++; }
    record.scored += scored;
    record.conceded += conceded;
  }
  record.points = record.wins * LEAGUE_RULES.winPoints + record.losses * LEAGUE_RULES.lossPoints;
  record.difference = record.scored - record.conceded;
  record.streak = streak ? `${record.form.at(-1)}${streak}` : "—";
  return { ...record, form: record.form.slice(-5), percentage: record.played ? record.wins / record.played * 100 : 0 };
}
type Row = ReturnType<typeof totals>;

function groups<T>(rows: T[], metric: (row: T) => number) {
  const ordered = [...rows].sort((a, b) => metric(b) - metric(a));
  const result: T[][] = [];
  for (const row of ordered) {
    const last = result.at(-1);
    if (last && metric(last[0]) === metric(row)) last.push(row);
    else result.push([row]);
  }
  return result;
}

export function leagueStandings(games: readonly LeagueScore[], seed: string) {
  function resolve(rows: Row[]): Row[] {
    if (rows.length <= 1) return rows;
    const ids = new Set(rows.map(row => row.clubId));
    const direct = games.filter(game => ids.has(game.homeId) && ids.has(game.awayId));
    const mini = new Map(rows.map(row => [row.clubId, totals(row.clubId, direct)]));
    for (const metric of [
      (row: Row) => mini.get(row.clubId)!.wins,
      (row: Row) => mini.get(row.clubId)!.difference,
      (row: Row) => mini.get(row.clubId)!.scored,
      (row: Row) => row.difference,
      (row: Row) => row.scored,
    ]) {
      const split = groups(rows, metric);
      if (split.length > 1) return split.flatMap(resolve);
    }
    return [...rows].sort((a, b) => stableHash(`${seed}:draw:${a.clubId}`) - stableHash(`${seed}:draw:${b.clubId}`) || a.clubId.localeCompare(b.clubId));
  }
  return groups(leagueClubIds.map(id => totals(id, games)), row => row.points).flatMap(resolve)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

export type SeasonPhase = "preseason" | "first" | "final" | "completed" | "play-in-ready" | "playoffs-ready";
export const phaseLabel: Record<SeasonPhase, string> = {
  preseason: "Príprava", first: "Základná časť · prvá fáza", final: "Základná časť · záverečná fáza",
  completed: "Základná časť ukončená", "play-in-ready": "Postup do play-in", "playoffs-ready": "Postup do play-off",
};
export function qualification(rank: number): SeasonPhase {
  return rank <= LEAGUE_RULES.quarterfinal ? "playoffs-ready" : rank <= LEAGUE_RULES.playIn ? "play-in-ready" : "completed";
}
