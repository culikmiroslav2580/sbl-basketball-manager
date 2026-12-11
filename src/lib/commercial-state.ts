import { seasonStart, type SeasonPeriod } from "./competition/season-period";
import { ECONOMY_CALIBRATION, type EconomyRules } from "../data/economy-calibration";
import { COMMERCIAL as rules, sponsorsById, type SponsorBonus, type Sponsor } from "../data/commercial";
import { findClub } from "../data/clubs";
import { MAX_UPGRADE_LEVEL } from "../data/club-upgrades";
import { isGameDay } from "./game-calendar";
import type { CommercialCompetition, CommercialFixture } from "./commercial-fixtures";

export type SponsorContract = [sponsorId: string, signedDay: number, duration: number, guarantee: number,
  winTarget: number, bonuses: Record<SponsorBonus, number>];

export function sponsorAgreement(offer: Sponsor, signed: number): SponsorContract {
  return [offer.id, signed, offer.duration, offer.recurringEUR, offer.winTarget, { ...offer.bonuses }];
}
export type Gate = [fixture: string, price: number, fans: number, reputationOfOpponent: number, form: number, star: number, arena: number, economyRules?: EconomyRules];
export type CommercialState = { version: 1; startDay: number; price: number; fans: number; reputation: number; form: number;
  sponsors: SponsorContract[]; promotions: number[]; gates: Gate[];
  openingAudience?: [fans: number, reputation: number];
  carry?: Record<string, { wins: number; paid: SponsorBonus[] }> };

export type CommercialEntry = {
  day: number; source: string; category: "sponsorGuarantee" | "sponsorBonus" | "tickets" | "merchandise" | "marketing";
  direction: "income" | "expense"; amountEUR: number; description: string;
};

const int = (value: unknown, min: number, max: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const validTicket = (price: unknown) => int(price, rules.minTicket, rules.maxTicket);
export const promotionActive = (days: number[], day: number) => days.some(start => start < day && day <= start + rules.marketing.days);
export const derby = (home: string, away: string) => !!findClub(home) && findClub(home)?.city === findClub(away)?.city;

export function gateQuote(gate: Gate, fixture: Pick<CommercialFixture, "homeId" | "awayId" | "phase" | "winner" | "administrative" | "day">, promotions: number[]) {
  const [, price, fans, opponent, form, star, arena, economyRules] = gate;
  const capacity = rules.capacity + arena * rules.arenaSeats;
  const marketing = promotionActive(promotions, fixture.day);
  const config = ECONOMY_CALIBRATION.ticket;
  const rivalry = derby(fixture.homeId, fixture.awayId);
  const elasticity = !economyRules ? rules.elasticity : clamp(rules.elasticity
    - (fans - config.fanNeutral) * config.fanScale - (form - config.formNeutral) * config.formScale
    - (rivalry ? config.derbyDiscount : 0) - (fixture.phase === "preparation" || fixture.phase === "league" ? 0 : config.postseasonDiscount),
    config.minimumElasticity, config.maximumElasticity);
  const demand = (fans * rules.fanDemand + (opponent - rules.initialReputation) * rules.opponentDemand
    + (form - rules.initialForm) * rules.formDemand)
    * rules.phaseDemand[fixture.phase] * (rivalry ? rules.derbyDemand : 1)
    * (marketing ? rules.promotionDemand : 1) * Math.exp(-elasticity * (price - rules.ticketReference));
  const attendance = fixture.administrative ? 0 : clamp(Math.round(demand), 0, capacity);
  const merch = rules.merchandise;
  const sells = attendance >= merch.minAttendance;
  const units = sells ? clamp(Math.round((attendance * merch.attendanceDemand + fans * merch.fanDemand
    + (star - rules.ratingThreshold) * merch.starDemand + (form - rules.initialForm) * merch.formDemand
    + (fixture.winner === fixture.homeId ? merch.winDemand : 0)) * (marketing ? merch.promoDemand : 1)), 0, merch.maxUnits) : 0;
  return { capacity, attendance, units, tickets: attendance * price, gross: units * merch.retail,
    costs: sells ? merch.overhead + units * merch.unitCost : 0 };
}

export function sponsorCashAtDay(state: CommercialState, day: number) {
  return state.sponsors.reduce((sum, [, signed, duration, guarantee]) => {
    const age = day - signed;
    return sum + (age > 0 && age <= duration && age % rules.offers.rotation === 0 ? guarantee : 0);
  }, 0);
}

const agreementKey = (row: SponsorContract) => `${row[0]}:${row[1]}`;
const bonusKinds = ["wins", "playoffs", "final", "title"] as const;

export function carryCommercial(state: CommercialState, clubId: string, day: number, sport: CommercialCompetition): CommercialState {
  const sponsors = state.sponsors.filter(([, signed, duration]) => signed + duration > day);
  const receipts = new Set(commercialEntries(state, clubId, day, sport).filter(row => row.category === "sponsorBonus").map(row => row.source));
  const carry = Object.fromEntries(sponsors.map(row => {
    const target = row[4];
    const key = agreementKey(row);
    const previous = state.carry?.[key];
    const currentWins = (sport.byClub.get(clubId) ?? []).filter(match =>
      match.phase === "league" && match.day > row[1] && match.day <= day && match.winner === clubId).length;
    return [key, { wins: Math.min(target, (previous?.wins ?? 0) + currentWins),
      paid: bonusKinds.filter(bonus => previous?.paid.includes(bonus) || receipts.has(`${key}:${bonus}`)) }];
  }));
  return { ...state, sponsors, carry, openingAudience: [state.fans, state.reputation], gates: [], promotions: state.promotions.filter(start => day - start < rules.marketing.cooldown) };
}

export function commercialEntries(state: CommercialState, clubId: string, through: number, sport: CommercialCompetition) {
  const rows: CommercialEntry[] = [];
  const matches = sport.byClub.get(clubId) ?? [];
  function add(day: number, source: string, category: CommercialEntry["category"], amountEUR: number, description: string,
    direction: CommercialEntry["direction"] = "income") {
    if (amountEUR) rows.push({ day, source, category, amountEUR, direction, description });
  }
  for (const contract of state.sponsors) {
    const [id, signed, duration, guarantee, winTarget, bonuses] = contract;
    const carry = state.carry?.[agreementKey(contract)];
    const sponsor = sponsorsById.get(id)!;
    for (let day = signed + rules.offers.rotation; day <= Math.min(through, signed + duration); day += rules.offers.rotation) {
      add(day, `${id}:${signed}:${day}`, "sponsorGuarantee", guarantee, sponsor.name);
    }
    const wins = matches.filter(game => game.phase === "league" && game.winner === clubId
      && game.day > signed && game.day <= signed + duration);
    const achievements: [SponsorBonus, number | undefined, string][] = [
      ["wins", wins[winTarget - 1 - (carry?.wins ?? 0)]?.day, "Ligové víťazstvá"],
      ["playoffs", matches.find(game => game.phase === "quarterfinal")?.day, "Postup do play-off"],
      ["final", matches.find(game => game.phase === "final")?.day, "Účasť vo finále"],
      ["title", sport.champion === clubId ? sport.championshipDay : undefined, "Majstrovský titul"],
    ];
    for (const [bonus, day, label] of achievements) if (!carry?.paid.includes(bonus) && day !== undefined && day > signed && day <= Math.min(through, signed + duration)) {
      add(day, `${id}:${signed}:${bonus}`, "sponsorBonus", bonuses[bonus], `${sponsor.name} · ${label}`);
    }
  }
  const home = new Map(matches.filter(game => game.homeId === clubId).map(game => [game.id, game]));
  for (const gate of state.gates) {
    const game = home.get(gate[0])!;
    const quote = gateQuote(gate, game, state.promotions);
    add(game.day, game.id, "tickets", quote.tickets, "Vstupné na domáci zápas");
    add(game.day, `${game.id}:sales`, "merchandise", quote.gross, "Tržby klubového tovaru");
    add(game.day, `${game.id}:costs`, "merchandise", quote.costs, "Výroba a predaj klubového tovaru", "expense");
  }
  for (const day of state.promotions) add(day, `promotion:${day}`, "marketing", rules.marketing.cost, "Marketingová kampaň", "expense");
  return rows;
}

export function commercialNet(entries: CommercialEntry[]) {
  return entries.reduce((sum, row) => sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0);
}

export function validCommercial(state: CommercialState | undefined, day: number, start: number | undefined, clubId: string, sport: CommercialCompetition, economyRules?: EconomyRules, period: SeasonPeriod = {}) {
  if (state === undefined) return start === undefined;
  if (!state || start === undefined || state.version !== 1 || state.startDay !== start || !isGameDay(start) || start > day
    || !validTicket(state.price) || !int(state.fans, rules.minFans, rules.maxFans)
    || !int(state.reputation, rules.minReputation, rules.maxReputation) || !int(state.form, 0, 100)
    || !Array.isArray(state.sponsors) || !Array.isArray(state.promotions) || !Array.isArray(state.gates)) return false;
  const cutoff = Math.min(day, seasonStart(period) + rules.offers.lastSigningDay);
  if (!state.promotions.every((value, i, all) => int(value, start, cutoff)
    && (i === 0 || value - all[i - 1] >= rules.marketing.cooldown))) return false;
  const recorded: SponsorContract[] = [];
  if (!state.sponsors.every(row => {
    if (!Array.isArray(row) || row.length !== 6 || !int(row[1], start, cutoff)) return false;
    const [id, signed] = row, sponsor = sponsorsById.get(id);
    if (!sponsor || (recorded.at(-1)?.[1] ?? start) > signed) return false;
    const agreement = sponsorAgreement(sponsor, signed);
    if (row[2] !== agreement[2] || row[3] !== agreement[3] || row[4] !== agreement[4] || !row[5]
      || (Object.keys(agreement[5]) as SponsorBonus[]).some(key => row[5][key] !== agreement[5][key])) return false;
    const active = recorded.filter(([, since, duration]) => since + duration > signed);
    if (active.some(([other]) => other === id) || active.filter(([other]) => sponsorsById.get(other)!.slot === sponsor.slot).length >= (sponsor.slot === "main" ? 1 : 2)) return false;
    recorded.push(row);
    return true;
  })) return false;
  if (state.openingAudience !== undefined && (!period.seasonAccounting || !Array.isArray(state.openingAudience)
    || state.openingAudience.length !== 2 || !int(state.openingAudience[0], rules.minFans, rules.maxFans)
    || !int(state.openingAudience[1], rules.minReputation, rules.maxReputation))) return false;
  if (state.carry !== undefined) {
    if (!period.seasonAccounting || !state.carry || typeof state.carry !== "object" || Array.isArray(state.carry)
      || !Object.entries(state.carry).every(([key, progress]) => {
        const agreement = state.sponsors.find(row => agreementKey(row) === key);
        return !!agreement && agreement[1] <= period.seasonAccounting!.throughDay && progress
          && int(progress.wins, 0, agreement[4]) && Array.isArray(progress.paid) && new Set(progress.paid).size === progress.paid.length
          && progress.paid.every(bonus => bonusKinds.includes(bonus) && agreement[5][bonus] > 0);
      })) return false;
  }
  const home = (sport.byClub.get(clubId) ?? []).filter(game => game.homeId === clubId && game.day > start);
  return state.gates.length === home.length && state.gates.every((row, i) => Array.isArray(row) && (row.length === 7 || row.length === 8 && row[7] === 2 && economyRules === 2)
    && row[0] === home[i].id && validTicket(row[1]) && int(row[2], rules.minFans, rules.maxFans)
    && int(row[3], rules.minReputation, rules.maxReputation) && int(row[4], 0, 100)
    && int(row[5], 1, 99) && int(row[6], 0, MAX_UPGRADE_LEVEL));
}
