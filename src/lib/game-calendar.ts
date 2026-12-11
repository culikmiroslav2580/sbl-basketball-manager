import { fixtureFor } from "./simulation/fixtures";
import { postseasonView } from "./competition/postseason";
import { nextLeagueRound } from "./competition/league-state";
import { leagueFixtures } from "./competition/league-rules";
import type { CampaignCareer } from "./career-state";

const DAY_MS = 86400000;
const MAX_ACTION_TIME = 8639999999999999;
export const GAME_START_DATE = "2026-09-24";
export const GAME_START_DAY = Date.parse(GAME_START_DATE) / DAY_MS;
export const MAX_GAME_DAY = Date.parse("9999-12-31") / DAY_MS;
export const PRESEASON_MATCH_DAYS = [3, 6] as const; // UTC weekdays, Wednesday and Saturday.
export const PRESEASON_MATCH_COUNT = 20;
export const MAX_ENERGY = 99;
export const INITIAL_TEAM_ENERGY = 90;
export const DAILY_TEAM_RECOVERY = 22;
export const DAILY_PLAYER_RECOVERY = 12;
const MIN_MATCH_GAP = 3;

export type GameCalendar = { version: 1; day: number; teamEnergy: number; matchDays: number[] };
export type CalendarState = Pick<CampaignCareer, "calendar" | "clubId" | "season" | "simulation" | "league" | "careerId" | "standingsSeed" | "postseason">;

export function gameDate(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function gameDateLabel(day: number, options: Intl.DateTimeFormatOptions = { dateStyle: "long" }) {
  return new Intl.DateTimeFormat("sk-SK", { ...options, timeZone: "UTC" }).format(day * DAY_MS);
}

export function preseasonDays(weekdays: readonly number[] = PRESEASON_MATCH_DAYS, startDay = GAME_START_DAY) {
  const unique = Array.from(new Set(weekdays)).sort((a, b) => a - b);
  if (!unique.length || unique.some((day, index) => !Number.isInteger(day) || day < 0 || day > 6
    || (unique[index + 1] ?? unique[0] + 7) - day < MIN_MATCH_GAP)) throw new Error("Termíny vyžadujú aspoň tri herné dni odstupu.");
  if (!isGameDay(startDay)) throw new Error("Neplatný začiatok herného kalendára.");
  const days: number[] = [];
  for (let day = startDay; day <= MAX_GAME_DAY && days.length < PRESEASON_MATCH_COUNT; day++) {
    if (unique.includes(new Date(day * DAY_MS).getUTCDay())) days.push(day);
  }
  if (days.length !== PRESEASON_MATCH_COUNT) throw new Error("Rozpis presahuje podporovaný herný kalendár.");
  return days;
}

export function createCalendar(played = 0, teamEnergy = INITIAL_TEAM_ENERGY, startDay = GAME_START_DAY): GameCalendar {
  const matchDays = preseasonDays(PRESEASON_MATCH_DAYS, startDay);
  return { version: 1, day: matchDays[played - 1] ?? startDay, teamEnergy, matchDays };
}

export function isGameDay(day: unknown): day is number {
  return typeof day === "number" && Number.isInteger(day) && day >= GAME_START_DAY && day <= MAX_GAME_DAY;
}

export function validCalendar(value: unknown, played: number): value is GameCalendar {
  if (!value || typeof value !== "object") return false;
  const calendar = value as GameCalendar;
  if (calendar.version !== 1 || !isGameDay(calendar.day) || !Number.isInteger(calendar.teamEnergy)
    || calendar.teamEnergy < 0 || calendar.teamEnergy > MAX_ENERGY || !Array.isArray(calendar.matchDays)
    || calendar.matchDays.length !== PRESEASON_MATCH_COUNT || !calendar.matchDays.every((day, index, dates) =>
      isGameDay(day) && (index === 0 || day - dates[index - 1] >= MIN_MATCH_GAP))) return false;
  return calendar.day >= (calendar.matchDays[played - 1] ?? GAME_START_DAY)
    && calendar.day <= (calendar.matchDays[played] ?? MAX_GAME_DAY);
}

export function nextScheduledMatch(career: CalendarState) {
  if (career.league) {
    const fixture = (career.postseason ? postseasonView(career)?.pending ?? [] : nextLeagueRound(career)).find(f => f.homeId === career.clubId || f.awayId === career.clubId);
    return fixture ? { fixtureId: fixture.id, round: fixture.round, day: fixture.day,
      opponentClubId: fixture.homeId === career.clubId ? fixture.awayId : fixture.homeId, home: fixture.homeId === career.clubId } : null;
  }
  const round = (career.simulation?.results.length ?? 0) + 1;
  const fixture = fixtureFor(career, round);
  return fixture && { ...fixture, day: career.calendar.matchDays[round - 1] };
}

export function calendarDay(career: CalendarState, day: number) {
  if (career.postseason && day >= career.postseason.startDay) {
    const view = postseasonView(career)!;
    const played = view.played.filter(row => row.fixture.day === day);
    const round = played.length ? played.map(row => row.fixture) : view.pending.filter(f => f.day === day);
    const row = round.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
    if (!row) return { day, fixture: null, result: undefined, aiDay: round.length > 0 };
    const game = played.find(p => p.fixture.id === row.id)?.game;
    const home = row.homeId === career.clubId;
    return { day, fixture: { fixtureId: row.id, round: row.round, home, opponentClubId: home ? row.awayId : row.homeId },
      result: game && { ownScore: home ? game.homeScore : game.awayScore, opponentScore: home ? game.awayScore : game.homeScore } };
  }
  if (career.league && day >= career.league.startDay) {
    const round = leagueFixtures(career.season, career.league.startDay, career.league.finalSeeds).filter(f => f.day === day);
    const row = round.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
    if (!row) return { day, fixture: null, result: undefined, bye: round[0]?.round };
    const home = row.homeId === career.clubId;
    const game = career.league.games.find(g => g.id === row.id);
    return { day, fixture: { fixtureId: row.id, round: row.round, home, opponentClubId: home ? row.awayId : row.homeId },
      result: game && { ownScore: home ? game.homeScore : game.awayScore, opponentScore: home ? game.awayScore : game.homeScore } };
  }
  const round = career.calendar.matchDays.indexOf(day) + 1;
  const fixture = round ? fixtureFor(career, round) : null;
  const result = fixture ? career.simulation?.results[round - 1] : undefined;
  return { day, fixture, result };
}

export function monthGrid(day: number) {
  const date = new Date(day * DAY_MS);
  date.setUTCDate(1);
  const first = date.getTime() / DAY_MS;
  const leading = (date.getUTCDay() + 6) % 7;
  date.setUTCMonth(date.getUTCMonth() + 1);
  const length = date.getTime() / DAY_MS - first;
  return Array.from({ length: Math.ceil((leading + length) / 7) * 7 }, (_, index) =>
    index < leading || index >= leading + length ? null : first + index - leading);
}

export function shiftMonth(day: number, delta: number) {
  const date = new Date(day * DAY_MS);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.getTime() / DAY_MS;
}

/** Preserve chronology required by legacy receipts without letting wall time drive the game. */
export function gameActionTime(career: Pick<CampaignCareer, "calendar" | "condition" | "simulation">) {
  const timestamp = Math.max(career.calendar.day * DAY_MS, (career.condition?.updatedAt ?? -1) + 1,
    career.simulation?.nextMatchAt ?? 0);
  if (timestamp > MAX_ACTION_TIME) throw new Error("Historické časové údaje kariéry prekračujú podporovaný rozsah.");
  return timestamp;
}
