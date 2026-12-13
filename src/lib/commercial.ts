import { CURRENT_ECONOMY_RULES } from "../data/economy-calibration";
import { COMMERCIAL as rules, sponsorCatalog, sponsorsById, sponsorStyles, type Sponsor } from "../data/commercial";
import type { CampaignCareer } from "./career-state";
import type { AIClub } from "./ai-manager";
import { upgradeLevel } from "./club-bonuses";
import { commercialCompetition, type CommercialFixture, type CommercialCompetition } from "./commercial-fixtures";
import { clamp, commercialEntries, commercialNet, derby, gateQuote, promotionActive, sponsorAgreement, sponsorCashAtDay,
  validTicket, type CommercialState, type Gate } from "./commercial-state";
import { leagueFixtures } from "./competition/league-rules";
import { postseasonView } from "./competition/postseason";
import { preseasonSchedule } from "./competition/preseason";
import { offseason, seasonStart } from "./competition/season-period";
import { GAME_START_DAY } from "./game-calendar";
import { financialSummary } from "./players/economy";
import { instanceOverall } from "./players/instances";
import { stableHash } from "./players/ratings";

type Team = Pick<CampaignCareer, "clubId" | "contracts" | "commercial" | "development" | "economyRules" | "seasonOpening" | "seasonAccounting">;

function open<T extends Team>(team: T, day: number): T {
  return { ...team, commercial: { version: 1, startDay: day, price: rules.initialTicket, fans: rules.initialFans,
    reputation: rules.initialReputation, form: rules.initialForm, sponsors: [], promotions: [], gates: [] } };
}

export function initializeCommercial(career: CampaignCareer): CampaignCareer {
  if (career.commercial) return career;
  const day = career.calendar.day;
  const initialized = open(career, day);
  return career.world ? { ...initialized, world: { ...career.world, clubs: career.world.clubs.map(team => open(team, day)) } } : initialized;
}

export function activeSponsors(state: CommercialState, day: number) {
  return state.sponsors.filter(([, signed, duration]) => signed + duration > day);
}

export function sponsorshipOffers(team: Team, day: number): Sponsor[] {
  const state = team.commercial;
  if (!state || day > seasonStart(team) + rules.offers.lastSigningDay) return [];
  const active = activeSponsors(state, day);
  const F = rules.offers;
  const target = clamp(Math.ceil((state.reputation * F.reputationFactor + state.fans / F.fanScale * F.fanFactor
    + state.form * F.formFactor) / F.fanScale), F.tierMinimum, F.tierMaximum);
  const window = Math.floor((day - GAME_START_DAY) / F.rotation);
  return (["main", "local"] as const).flatMap(slot => {
    if (active.filter(([id]) => sponsorsById.get(id)!.slot === slot).length >= (slot === "main" ? 1 : 2)) return [];
    return sponsorStyles.flatMap(style => {
      const pool = sponsorCatalog.filter(sponsor => sponsor.slot === slot && sponsor.style === style
        && !active.some(([id]) => id === sponsor.id));
      const distance = Math.min(...pool.map(sponsor => Math.abs(sponsor.tier - target)));
      const candidates = pool.filter(sponsor => Math.abs(sponsor.tier - target) <= distance + F.offerTierVariation);
      return candidates.length ? [candidates[(stableHash(`${team.clubId}:${slot}:${style}`) + window) % candidates.length]] : [];
    });
  });
}

function contract<T extends Team>(team: T, sponsorId: string, day: number): T {
  const offer = sponsorshipOffers(team, day).find(candidate => candidate.id === sponsorId);
  if (!team.commercial || !offer) {
    throw new Error("Ponuka už nie je dostupná alebo je sponzorská pozícia obsadená.");
  }
  return { ...team, commercial: { ...team.commercial, sponsors: [...team.commercial.sponsors, sponsorAgreement(offer, day)] } };
}

export function signSponsor(career: CampaignCareer, sponsorId: string) {
  return { ...contract(career, sponsorId, career.calendar.day), revision: career.revision + 1 };
}

export function setTicketPrice(career: CampaignCareer, price: number) {
  if (!career.commercial || !validTicket(price)) throw new Error("Cena vstupenky je mimo herného rozsahu.");
  return { ...career, revision: career.revision + 1, commercial: { ...career.commercial, price } };
}

type BudgetTeam = Team & Parameters<typeof financialSummary>[0];

export function canPromote(team: BudgetTeam, day: number) {
  const state = team.commercial;
  if (!state || day > seasonStart(team) + rules.offers.lastSigningDay
    || day - (state.promotions.at(-1) ?? -Infinity) < rules.marketing.cooldown) return false;
  const finance = financialSummary(team);
  return finance.unpaidWagesEUR === 0 && finance.uncommittedCashEUR >= rules.marketing.cost;
}

function promote<T extends BudgetTeam>(team: T, day: number): T {
  if (!canPromote(team, day)) throw new Error("Kampaň nie je dostupná alebo rozpočet nepokrýva jej cenu.");
  const state = team.commercial!;
  return { ...team, budgetEur: team.budgetEur - rules.marketing.cost,
    commercial: { ...state, promotions: [...state.promotions, day] } };
}

export function buyPromotion(career: CampaignCareer) {
  return { ...promote(career, career.calendar.day), revision: career.revision + 1 };
}

function payGuarantees<T extends { budgetEur: number; commercial?: CommercialState }>(team: T, day: number): T {
  const amount = team.commercial ? sponsorCashAtDay(team.commercial, day) : 0;
  return amount ? { ...team, budgetEur: team.budgetEur + amount } : team;
}

export function runCommercialDay(career: CampaignCareer, day: number): CampaignCareer {
  if (!career.commercial) return career;
  const paid = payGuarantees(career, day);
  if (!paid.world) return paid;
  const clubs = paid.world.clubs.map(team => {
    let next = payGuarantees(team, day);
    if (!next.commercial) return next;
    const strategy = rules.ai[next.manager.archetype];
    next = { ...next, commercial: { ...next.commercial, price: strategy.ticket } };
    const score = (offer: Sponsor) => offer.duration / rules.offers.rotation * offer.recurringEUR * strategy.weights[0]
      + (offer.bonuses.wins + offer.bonuses.playoffs) * strategy.weights[1] + (offer.bonuses.final + offer.bonuses.title) * strategy.weights[2];
    let offers = sponsorshipOffers(next, day);
    while (offers.length) {
      next = contract(next, offers.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0].id, day);
      offers = sponsorshipOffers(next, day);
    }
    if (!offseason(next, day) && next.commercial!.form >= rules.marketing.aiForm && canPromote(next, day)
      && financialSummary(next).uncommittedCashEUR >= rules.marketing.aiMinCash) next = promote(next, day);
    return next;
  });
  return { ...paid, world: { ...paid.world, clubs } };
}

function starRating(team: Team) {
  const ratings = team.contracts.flatMap(contract => contract.instance ? [instanceOverall(contract.instance)] : [])
    .sort((a, b) => b - a).slice(0, rules.stars);
  return ratings.length ? Math.round(ratings.reduce((sum, n) => sum + n, 0) / ratings.length) : rules.neutralStar;
}

function gateFor(team: Team, opponent: Team | undefined, id: string): Gate {
  const state = team.commercial!;
  const quote: Gate = [id, state.price, state.fans, opponent?.commercial?.reputation ?? rules.initialReputation, state.form,
    starRating(team), upgradeLevel(team.development, "arena")];
  if (team.economyRules) quote.push(team.economyRules);
  return quote;
}

function updateFans(team: Team, fixture: CommercialFixture, rank: number | undefined, homeGate?: Gate): CommercialState {
  const state = team.commercial!;
  const won = fixture.winner === team.clubId;
  const form = Math.round(state.form * (1 - rules.formWeight) + (won ? 100 : 0) * rules.formWeight);
  const e = rules.sportEvent;
  const delta = (won ? e.win : e.loss) * (derby(fixture.homeId, fixture.awayId) ? e.derby : 1)
    + (form - rules.initialForm) * e.form + (starRating(team) - rules.ratingThreshold) * e.star
    + (rank === undefined ? 0 : (e.neutralRank - rank) * e.rank) + upgradeLevel(team.development, "arena") * e.arena
    + (promotionActive(state.promotions, fixture.day) ? e.promotion : 0);
  const rep = Number(form >= e.eliteForm) - Number(form <= e.poorForm);
  return { ...state, form, fans: clamp(state.fans + Math.round(clamp(delta, -e.maxChange, e.maxChange)), rules.minFans, rules.maxFans),
    reputation: clamp(state.reputation + rep * e.reputationStep, rules.minReputation, rules.maxReputation),
    gates: homeGate ? [...state.gates, homeGate] : state.gates };
}

export function settleCommercialFixtures(previous: CampaignCareer, next: CampaignCareer): CampaignCareer {
  if (!previous.commercial) return next;
  const before = commercialCompetition(previous), after = commercialCompetition(next);
  const teams = settleCommercialTeams(
    [previous, ...(previous.world?.clubs ?? [])], [next, ...(next.world?.clubs ?? [])],
    before, after, previous.calendar.day, next.calendar.day, previous.commercial.startDay,
  );
  return { ...teams.get(next.clubId)! as CampaignCareer, ...(next.world && previous.world ? {
    world: { ...next.world, clubs: previous.world.clubs.map(team => teams.get(team.clubId)! as AIClub) },
  } : {}) };
}

export function settleCommercialTeams<T extends BudgetTeam>(
  previous: readonly T[], next: readonly T[], before: CommercialCompetition, after: CommercialCompetition,
  previousDay: number, day: number, commonStart?: number,
) {
  const processed = new Set(before.fixtures.map(game => game.id));
  const teams = new Map(next.map(team => [team.clubId, team]));
  for (const fixture of after.fixtures) {
    if (processed.has(fixture.id)) continue;
    const home = teams.get(fixture.homeId), away = teams.get(fixture.awayId);
    if (home?.commercial && fixture.day > (commonStart ?? home.commercial.startDay))
      teams.set(home.clubId, { ...home, commercial: updateFans(home, fixture, after.ranks.get(home.clubId), gateFor(home, away, fixture.id)) });
    if (away?.commercial && fixture.day > (commonStart ?? away.commercial.startDay))
      teams.set(away.clubId, { ...away, commercial: updateFans(away, fixture, after.ranks.get(away.clubId)) });
  }
  for (const original of previous) {
    const team = teams.get(original.clubId)!;
    if (!team.commercial || !original.commercial) continue;
    const net = commercialNet(commercialEntries(team.commercial, team.clubId, day, after))
      - commercialNet(commercialEntries(original.commercial, original.clubId, previousDay, before));
    teams.set(team.clubId, { ...team, budgetEur: team.budgetEur + net });
  }
  return teams;
}

export function expectedGate(career: CampaignCareer, fixture: Pick<CommercialFixture, "id" | "homeId" | "awayId" | "phase" | "day">) {
  if (!career.commercial) return null;
  const opponent = career.world?.clubs.find(team => team.clubId === fixture.awayId);
  return gateQuote(gateFor({ ...career, economyRules: CURRENT_ECONOMY_RULES }, opponent, fixture.id), { ...fixture, administrative: false, winner: "" }, career.commercial.promotions);
}

export function nextHomeCommercialFixture(career: CampaignCareer) {
  if (career.postseason) {
    const fixture = postseasonView(career)?.pending.find(game => game.homeId === career.clubId);
    return fixture && { ...fixture, phase: fixture.stage };
  }
  if (career.league) {
    const fixture = leagueFixtures(career.season, career.league.startDay, career.league.finalSeeds)
      .find(game => game.round >= career.league!.nextRound && game.homeId === career.clubId);
    return fixture && { ...fixture, phase: "league" as const };
  }
  const fixture = preseasonSchedule(career.clubId, career.season)
    .find(game => game.user && game.stage > (career.simulation?.results.length ?? 0) && game.homeId === career.clubId);
  return fixture && { ...fixture, day: career.calendar.matchDays[fixture.stage - 1], phase: "preparation" as const };
}
