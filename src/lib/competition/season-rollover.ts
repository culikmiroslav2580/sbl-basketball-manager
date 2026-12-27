import { newGeneration } from "../players/generation";
import { reviewCareerLifecycle } from "../players/lifecycle";
import type { CampaignCareer } from "../career-state";
import { commercialCompetition } from "../commercial-fixtures";
import { initializeCommercial } from "../commercial";
import { carryCommercial } from "../commercial-state";
import { processGameDay } from "../daily-events";
import { activateEconomyRules } from "../economy-version";
import { createCalendar } from "../game-calendar";
import { initializeAccounting } from "../payroll";
import { instanceOverall } from "../players/instances";
import type { OwnedContract } from "../players/types";
import { initializeTransfers } from "../players/transfers";
import { postseasonView } from "./postseason";
import { careerSeason, type SeasonOpening } from "./season-identity";
import type { SeasonAccounting } from "./season-period";

/** Build the pending state at the closing balance, then book the first new-period day. */
export function rollSeason(source: CampaignCareer): CampaignCareer {
  if (!source.world || !postseasonView(source)?.champion) throw new Error("Sezónu možno uzavrieť až po dokončení finále.");
  const day = source.calendar.day;
  const identity = careerSeason(source);
  const startYear = identity.endYear;
  const endYear = startYear + 1;
  const startDay = Math.max(Date.UTC(startYear, 8, 24) / 86_400_000, day + 42);
  const season = `${startYear}/${String(endYear).slice(-2)}`;
  const seasonOpening: SeasonOpening = { ordinal: identity.ordinal + 1, startYear, endYear, startDay };
  const generation = source.generation ?? newGeneration(source.careerId, startYear);
  const book = (openingCashEUR: number): SeasonAccounting => ({
    previousSeasonId: source.season, throughDay: day, sourceRevision: source.revision, openingCashEUR,
  });
  const activated = initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(source))));
  const competition = commercialCompetition(source);
  const markProgress = (rows: OwnedContract[]) => rows.map(row => row.instance
    ? { ...row, seasonOVR: instanceOverall(row.instance) } : row);
  const { simulation, league, postseason, condition, playerMarket, economy, ...live } = activated;
  void simulation; void league; void postseason; void condition; void playerMarket; void economy;
  const pending: CampaignCareer = {
    ...live, generation, contracts: markProgress(live.contracts), season, seasonOpening, seasonAccounting: book(live.budgetEur), revision: source.revision + 1,
    calendar: { ...createCalendar(0, live.calendar.teamEnergy, startDay), day },
    commercial: carryCommercial(live.commercial!, live.clubId, day, competition),
    world: { ...live.world!, games: [], startsAfterRound: 0, clubs: live.world!.clubs.map(team => ({
      ...team, generation, contracts: markProgress(team.contracts), season, seasonOpening, seasonAccounting: book(team.budgetEur),
      commercial: carryCommercial(team.commercial!, team.clubId, day, competition),
    })) },
  };
  const review = day + 1;
  return processGameDay(reviewCareerLifecycle(pending, review), review);
}

export function seasonClosure(previous: CampaignCareer) {
  return {
    identity: careerSeason(previous), careerId: previous.careerId, clubId: previous.clubId,
    startedAt: previous.startedAt, initialBudgetEur: previous.initialBudgetEur, lifecycleStart: previous.lifecycleStart, generation: previous.generation, matchRules:previous.matchRules, day: previous.calendar.day,
    cash: new Map([previous, ...(previous.world?.clubs ?? [])].map(team => [team.clubId, team.budgetEur])),
  };
}

/** Closure receipts must agree with the sealed predecessor for all eleven clubs. */
export function followsClosure(next: CampaignCareer, prior: ReturnType<typeof seasonClosure>) {
  const opening = next.seasonOpening;
  if (!opening || opening.ordinal !== prior.identity.ordinal + 1 || opening.startYear !== prior.identity.endYear
    || next.careerId !== prior.careerId || next.clubId !== prior.clubId || next.startedAt !== prior.startedAt
    || next.initialBudgetEur !== prior.initialBudgetEur || !next.world) return false;
  if (prior.lifecycleStart !== undefined && next.lifecycleStart !== prior.lifecycleStart
    || prior.lifecycleStart === undefined && next.lifecycleStart !== undefined && next.lifecycleStart !== prior.day + 1) return false;
  if(next.matchRules!==prior.matchRules)return false;
  if (prior.generation && JSON.stringify(next.generation) !== JSON.stringify(prior.generation)
    || !prior.generation && next.generation && next.generation.firstYear !== opening.startYear) return false;
  return prior.cash.size === 11 && [next, ...next.world.clubs].every(team => {
    const book = team.seasonAccounting;
    return !!book && book.previousSeasonId === prior.identity.seasonId && book.throughDay === prior.day
      && book.openingCashEUR === prior.cash.get(team.clubId);
  });
}

export function followsSeason(next: CampaignCareer, previous: CampaignCareer) {
  return followsClosure(next, seasonClosure(previous));
}
