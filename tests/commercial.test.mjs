import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer, repairInjuryLineup } from "../scripts/audit-league-season.mjs";
const { COMMERCIAL, sponsorCatalog } = load("../src/data/commercial.ts");
const { initializeCommercial, signSponsor, buyPromotion, sponsorshipOffers, activeSponsors } = load("../src/lib/commercial.ts");
const { commercialCompetition } = load("../src/lib/commercial-fixtures.ts");
const { commercialEntries, gateQuote, sponsorAgreement, sponsorCashAtDay } = load("../src/lib/commercial-state.ts");
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { GAME_START_DAY, nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");

test("offers are deterministic, rotate in virtual windows and respect one main plus two local slots", () => {
  const career = initializeCommercial(preparedCareer("levice", "sponsor-slots"));
  assert.equal(new Set(sponsorCatalog.map(item => item.id)).size, 36);
  const day = career.calendar.day;
  const offers = sponsorshipOffers(career, day);
  assert.deepEqual(offers, sponsorshipOffers(structuredClone(career), day));
  assert.notDeepEqual(offers, sponsorshipOffers(career, day + COMMERCIAL.offers.rotation));
  const main = offers.find(offer => offer.slot === "main");
  let signed = signSponsor(career, main.id);
  assert.throws(() => signSponsor(signed, main.id));
  for (let i = 0; i < 2; i++) {
    signed = signSponsor(signed, sponsorshipOffers(signed, day).find(offer => offer.slot === "local").id);
  }
  assert.equal(activeSponsors(signed.commercial, day).length, 3);
  assert.deepEqual(sponsorshipOffers(signed, day), []);
  assert.equal(career.budgetEur, signed.budgetEur);
});

test("transfer, attendance limits, merchandise costs and one-off sponsor milestones are explicit", () => {
  const signed = GAME_START_DAY;
  const offer = sponsorCatalog.find(row => row.slot === "main" && row.style === "ambitious");
  const team = initializeCommercial(preparedCareer("levice", "sponsor-milestones")).commercial;
  const state = { ...team, sponsors: [sponsorAgreement(offer, signed)] };
  const make = (offset, phase) => ({ id: `game-${offset}`, day: signed + offset, homeId: "levice", awayId: "inter",
    winner: "levice", phase, administrative: false });
  const fixtures = [...Array.from({ length: 10 }, (_, i) => make(i + 1, "league")), make(40, "quarterfinal"), make(70, "final"), make(80, "final")];
  const sport = { byClub: new Map([["levice", fixtures]]), champion: "levice", championshipDay: signed + 80 };
  const calc = day => commercialEntries(state, "levice", signed + day, sport);
  assert.deepEqual(calc(8), []);
  const rows = calc(100);
  assert.equal(rows.filter(row => row.category === "sponsorBonus").length, 4);
  assert.equal(rows.filter(row => row.category === "sponsorGuarantee").length, 3);
  assert.equal(sponsorCashAtDay(state, signed + 28), offer.recurringEUR);
  assert.equal(sponsorCashAtDay(state, signed + 29), 0);
  assert.equal(sponsorCashAtDay(state, signed + offer.duration + 28), 0);
  const gate = [fixtures[0].id, 6, 1800, 85, 100, 95, 5];
  const cheaper = gateQuote(gate, fixtures[0], []);
  assert.ok(cheaper.attendance <= cheaper.capacity && cheaper.costs > 0);
  assert.ok(gateQuote([gate[0], 14, ...gate.slice(2)], fixtures[0], []).attendance < cheaper.attendance);
  assert.equal(gateQuote(gate, { ...fixtures[0], administrative: true }, []).tickets, 0);
});

test("old matches never get commercial receipts, valid matches affect only home gates and rolling finances", () => {
  let legacy = initializeAccounting(preparedCareer("levice", "commercial-boundary"));
  legacy = advanceGameTime(legacy, "event");
  legacy = playNextMatch(repairInjuryLineup(legacy), nextScheduledMatch(legacy).fixtureId, playerCatalog);
  let career = initializeCommercial(legacy);
  assert.equal(career.budgetEur, legacy.budgetEur);
  assert.equal(financialLedgers(career).get(career.clubId).entries.filter(row => row.category === "tickets").length, 0);
  career = buyPromotion(career);
  assert.throws(() => buyPromotion(career));
  career = advanceGameTime(career, "event");
  assert.equal(processGameDay(career, career.calendar.day), career);
  const fixture = nextScheduledMatch(career);
  const next = playNextMatch(repairInjuryLineup(career), fixture.fixtureId, playerCatalog);
  const competition = commercialCompetition(next);
  assert.throws(() => playNextMatch(next, fixture.fixtureId, playerCatalog));
  const ledger = financialLedgers(next);
  for (const team of [next, ...next.world.clubs]) {
    const entries = ledger.get(team.clubId).entries;
    const tickets = entries.filter(row => row.category === "tickets");
    assert.ok(tickets.every(row => competition.byClub.get(team.clubId).some(game => game.homeId === team.clubId
      && game.id === row.source && row.day > team.commercial.startDay)));
    assert.equal(team.initialBudgetEur + entries.reduce((sum, row) => sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0), team.budgetEur);
  }
  assert.ok([...ledger.values()].some(book => book.entries.some(row => row.category === "tickets")));
  assert.deepEqual(parseCampaign(JSON.stringify(next)), next);
  const invalid = structuredClone(next);
  const team = [invalid, ...invalid.world.clubs].find(club => club.commercial.gates.length);
  team.commercial.gates.push(team.commercial.gates[0]);
  assert.equal(parseCampaign(JSON.stringify(invalid)), null);
});
