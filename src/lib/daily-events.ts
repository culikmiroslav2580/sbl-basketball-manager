import { academyDay } from "./youth-academy";
import { completeReports, trackPrices } from "./scouting";
import { offseason, seasonStart } from "./competition/season-period";
import { expireStaff } from "./coaching-staff";
import { runTransferDay } from "./players/transfers";
import { runCommercialDay } from "./commercial";
import { payClub } from "./payroll";
import type { CampaignCareer } from "./career-state";
import { MAX_ENERGY, MAX_GAME_DAY, nextScheduledMatch } from "./game-calendar";
import { postseasonView } from "./competition/postseason";
import { nextLeagueRound } from "./competition/league-state";
import { preseasonSchedule } from "./competition/preseason";
import { recoverPlayers } from "./players/wellbeing";
import { trainContracts } from "./players/training";
import { runWorldDay } from "./game-world";
import { recoveryRates } from "./simulation/energy";

type DailyEvent = (career: CampaignCareer, day: number) => CampaignCareer;

const dailyEvents: readonly DailyEvent[] = [
  (career, day) => expireStaff(payClub(career, day), day),
  trackPrices,
  completeReports,
  runCommercialDay,
  runTransferDay,
  academyDay,
];

function recoverAndTrain(career: CampaignCareer, day: number, playing: ReadonlySet<string>) {
  const matchday = playing.has(career.clubId);
  const recovery = recoveryRates(career, matchday);
  const contracts = recoverPlayers(career, day, recovery.player);
  return {
    ...career,
    ...(career.world ? { world: runWorldDay(career.world, day, playing,career) } : {}),
    calendar: { ...career.calendar, day, teamEnergy: Math.min(MAX_ENERGY, career.calendar.teamEnergy + recovery.team) },
    contracts: trainContracts({ ...career, contracts }, day, matchday),
  };
}

/** The server supplies the participating clubs from its committed round schedule. */
export function applyDailyEvents(career: CampaignCareer, day: number, playing: ReadonlySet<string>) {
  if (day !== career.calendar.day + 1 || !Number.isInteger(day) || day > MAX_GAME_DAY)
    throw new Error("Herné dni musíš spracovať postupne.");
  return recoverAndTrain(dailyEvents.reduce((state, event) => event(state, day), career), day, playing);
}

function matchClubs(career: CampaignCareer, day: number) {
  if (mandatoryFixture(career)?.day !== day) return new Set<string>();
  const fixtures = career.postseason ? postseasonView(career)?.pending ?? []
    : career.league ? nextLeagueRound(career)
    : preseasonSchedule(career.clubId, career.season).filter(game => game.stage === (career.simulation?.results.length ?? 0) + 1);
  return new Set(fixtures.flatMap(fixture => [fixture.homeId, fixture.awayId]));
}

export function processGameDay(career: CampaignCareer, day: number) {
  if (!Number.isInteger(day) || day > MAX_GAME_DAY) throw new Error("Neplatný herný dátum.");
  if (day <= career.calendar.day) return career;
  if (day !== career.calendar.day + 1) throw new Error("Herné dni musíš spracovať postupne.");
  const fixture = mandatoryFixture(career);
  if (career.postseason && !fixture) throw new Error("Najprv potvrď prechod do ďalšej sezóny.");
  if (fixture && fixture.day < day) throw new Error("Najprv spracuj povinný zápas alebo voľné ligové kolo.");
  const processed = dailyEvents.reduce((state, event) => event(state, day), career);
  return recoverAndTrain(processed, day, matchClubs(processed, day));
}

function mandatoryFixture(career: CampaignCareer) {
  return career.postseason ? postseasonView(career)?.pending[0] : career.league ? nextLeagueRound(career)[0] : nextScheduledMatch(career);
}

export type AdvanceMode = "day" | "event";

export function advanceGameTime(career: CampaignCareer, mode: AdvanceMode) {
  const fixture = mandatoryFixture(career);
  const end = advanceTarget(career, mode);
  if (end === null) throw new Error(fixture?.day === career.calendar.day ? "Najprv spracuj povinný zápas alebo voľné ligové kolo." : "Ďalší herný termín nie je dostupný.");
  let next = career;
  for (let day = career.calendar.day + 1; day <= end; day++) next = processGameDay(next, day);
  return { ...next, revision: career.revision + 1 };
}

export function advanceTarget(career: CampaignCareer, mode: AdvanceMode) {
  const fixture = mandatoryFixture(career);
  const today = career.calendar.day;
  if (career.postseason && !fixture) return null;
  if (fixture?.day === today || today === MAX_GAME_DAY) return null;
  return mode === "day" ? today + 1 : offseason(career, today) ? seasonStart(career) : fixture?.day ?? null;
}
