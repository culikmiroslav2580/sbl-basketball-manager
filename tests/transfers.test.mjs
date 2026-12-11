import assert from "node:assert/strict";
import test from "node:test";
import { offerFixture } from "../scripts/transfer-fixture.mjs";
import { load, preparedCareer, preseason } from "../scripts/audit-league-season.mjs";
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting, contractEnd, currentWage, playerTerms, payrollSummary } = load("../src/lib/payroll.ts");
const { initializeTransfers, contractActionQuote, currentOffer, transactContract, transferEntries } = load("../src/lib/players/transfers.ts");
const { playerValuation } = load("../src/lib/players/valuation.ts");
const { canSignAgain, instanceOnDay } = load("../src/lib/players/contract-history.ts");
const { signingAssessment } = load("../src/lib/players/economy.ts");
const { copyCareer } = load("../src/lib/storage/career-copy.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { validateMatchday } = load("../src/lib/players/roster.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");

const activate = career => initializeTransfers(initializeCommercial(initializeAccounting(career)));
const fixture = offerFixture();
const { career, candidate, offer, extended } = fixture;

test("seller retains history and accrued wages, while sales affect only one club instance", () => {
  const sold = transactContract(career, candidate.instance.id, "accept", offer.id);
  const old = sold.departed.at(-1);
  assert.deepEqual(old, { contract: candidate, day: career.calendar.day, reason: "sale", fee: offer.fee });
  assert.equal(sold.contracts.some(row => row.playerId === candidate.playerId), false);
  assert.equal(sold.world, career.world);
  assert.equal(sold.simulation, career.simulation);
  assert.ok(career.world.clubs.some(club => club.contracts.some(row => row.playerId === candidate.playerId)));
  assert.equal(sold.budgetEur - career.budgetEur, offer.price - Math.round(offer.price * .08));
  assert.ok(payrollSummary(sold).remaining[0] < payrollSummary(career).remaining[0]);
  assert.ok(payrollSummary(sold).arrears[0] > payrollSummary(career).arrears[0]);
  assert.deepEqual(payrollSummary(sold).paid, payrollSummary(career).paid);
  assert.equal(validateMatchday(sold.confirmedMatchday, sold.contracts, playerCatalog).valid, true);
  assert.deepEqual(parseCampaign(JSON.stringify(sold)), sold);
  assert.equal(parseCampaign(JSON.stringify({ ...sold, budgetEur: sold.budgetEur + offer.price })), null);
  assert.throws(() => transactContract(sold, candidate.instance.id, "accept", offer.id));
  assert.equal(canSignAgain(sold, candidate.playerId, old.day + 41), false);
  assert.equal(canSignAgain(sold, candidate.playerId, old.day + 42), true);
  const profile = playerCatalog.find(player => player.id === candidate.playerId);
  assert.equal(signingAssessment(sold, profile).allowed, false);
  let upcoming = sold;
  for (let i = 0; i < 42; i++) upcoming = advanceGameTime(upcoming, "day");
  const returned = signPlayer(upcoming, profile);
  const replacement = returned.contracts.at(-1);
  assert.equal(replacement.generation, 1);
  assert.notEqual(replacement.instance.id, candidate.instance.id);
  assert.equal(instanceOnDay(returned, returned.clubId, candidate.playerId, old.day), candidate.instance.id);
  assert.equal(instanceOnDay(returned, returned.clubId, candidate.playerId, returned.calendar.day), replacement.instance.id);
  assert.deepEqual(parseCampaign(JSON.stringify(returned)), returned);
  const copy = copyCareer(returned, "Kópia generácií", "0123456789abcdef01234567");
  assert.deepEqual(JSON.parse(copy.contracts.at(-1).instance.id), [copy.careerId, copy.clubId, replacement.playerId, 1]);
  assert.deepEqual(JSON.parse(copy.departed.at(-1).contract.instance.id), [copy.careerId, copy.clubId, replacement.playerId]);
  assert.deepEqual(parseCampaign(JSON.stringify(copy)), JSON.parse(JSON.stringify(copy)));
});

test("holding period, offer revision, expiry and rejection prevent replaying a deal", () => {
  const start = activate(preparedCareer("levice", "holding"));
  assert.throws(() => transactContract(start, start.contracts[0].instance.id, "list"));
  assert.throws(() => transactContract(career, candidate.instance.id, "accept", offer.id + "-wrong"));
  assert.equal(currentOffer(candidate, offer.expires + 1), undefined);
  const refused = transactContract(career, candidate.instance.id, "reject", offer.id);
  assert.throws(() => transactContract(refused, candidate.instance.id, "accept", offer.id));
  const relisted = transactContract(transactContract(refused, candidate.instance.id, "withdraw"), candidate.instance.id, "list");
  assert.equal(currentOffer(relisted.contracts.find(row => row.playerId === candidate.playerId), relisted.calendar.day), undefined);
  assert.equal(relisted.budgetEur, career.budgetEur);
});

test("future wage is negotiated and paid only after the current term ends", () => {
  const [signed] = extended.extensions;
  const terms = playerTerms(career, extended, career.payroll.startDay);
  assert.equal(terms.length, 2);
  assert.equal(currentWage(career, extended, terms[1].start - 1), extended.monthlyWageEUR);
  assert.equal(currentWage(career, extended, terms[1].start), signed.wage);
  assert.ok(contractEnd(career, extended, signed.day) > terms[1].start);
  assert.equal(transferEntries(career).find(row => row.source.startsWith(extended.instance.id)).amount, -signed.fee);
  assert.equal(contractActionQuote(career, extended, signed.day).canExtendAt(signed.wage), false);
});

test("early release posts one severance and retains the old instance in the archive", () => {
  const row = career.contracts.find(row => row !== candidate && contractActionQuote(career, row, career.calendar.day).canRelease);
  assert.ok(row);
  const released = transactContract(career, row.instance.id, "release");
  assert.equal(released.departed.at(-1).contract, row);
  assert.equal(released.budgetEur, career.budgetEur - row.monthlyWageEUR);
  assert.equal(transferEntries(released).filter(line => line.category === "severance").length, 1);
  assert.deepEqual(parseCampaign(JSON.stringify(released)), released);
});

test("natural expiry costs no severance and preserves prior matches and accrued wages", () => {
  const start = preparedCareer("levice", "expiry");
  const short = { ...start.contracts[0], contractMonths: 1 };
  const season = preseason(activate({ ...start, contracts: [short, ...start.contracts.slice(1)] }));
  const departure = season.departed.find(row => row.contract.instance.id === short.instance.id);
  assert.equal(departure.reason, "expired");
  assert.equal(departure.day, contractEnd(season, short, start.calendar.day));
  assert.equal(season.contracts.some(row => row.playerId === short.playerId), false);
  assert.equal(transferEntries(season).some(row => row.category === "severance"), false);
  assert.ok(season.simulation.results.some(game => game.players.some(row => row.instanceId === short.instance.id)));
  assert.deepEqual(parseCampaign(JSON.stringify(season)), season);
});

test("valuation holds the last scheduled market estimate while contract rights run down", () => {
  const day = career.calendar.day;
  const point = candidate.market.history.at(-1);
  assert.equal(playerValuation(career, candidate, day).market, point[1]);
  assert.equal(playerValuation(career, candidate, day + 1).market, point[1]);
  assert.ok(playerValuation(career, candidate, day + 1).rights <= playerValuation(career, candidate, day).rights);
});
