import assert from "node:assert/strict";
import test from "node:test";
import { offerFixture } from "../scripts/transfer-fixture.mjs";
import { load, preparedCareer, repairInjuryLineup } from "../scripts/audit-league-season.mjs";
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");
const { playerSigningTerms } = load("../src/lib/players/domestic-value.ts");
const { transferOfferEconomics, transactContract } = load("../src/lib/players/transfers.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { activateEconomyRules } = load("../src/lib/economy-version.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { gateQuote } = load("../src/lib/commercial-state.ts");

test("domestic premiums apply to signing only according to actual game eligibility and do not alter ratings", () => {
  const snapshot = JSON.stringify(playerCatalog);
  const increments = playerCatalog.map(player => {
    const old = playerSigningTerms({}, player), revised = playerSigningTerms({ economyRules:2 },player);
    assert.equal(old.monthlyWageEUR,revised.monthlyWageEUR);
    if (gameForeignStatus(player) !== "domestic") assert.deepEqual(old,revised);
    assert.ok(revised.feeEUR - old.feeEUR <= Math.ceil(old.feeEUR * .05));
    return revised.feeEUR - old.feeEUR;
  });
  assert.ok(increments.some(fee => fee > 0));
  assert.equal(JSON.stringify(playerCatalog),snapshot);
});

test("buy-and-flip without development loses money, while development has conditional upside", () => {
  const purchase = 14000, rights = 26000, wages = 5600;
  assert.ok(transferOfferEconomics(purchase,rights,1,0,2).price < purchase);
  const low = transferOfferEconomics(purchase,rights,0,100,2);
  const high = transferOfferEconomics(purchase,rights,1,100,2);
  assert.ok(low.price - low.fee - purchase - wages < 0);
  assert.ok(high.price - high.fee - purchase - wages > 0);
  assert.ok(high.demand < 1);
});

test("legacy live offers and financial history retain exact economics when activating new rules", () => {
  const { career,candidate,offer } = offerFixture();
  const updated = activateEconomyRules(career);
  assert.equal(updated.contracts,career.contracts);
  assert.deepEqual(financialLedgers(updated),financialLedgers(career));
  const result = transactContract(updated,candidate.instance.id,"accept",offer.id);
  assert.equal(result.budgetEur - updated.budgetEur,offer.price - offer.fee);
  assert.equal(result.departed.at(-1).contract.market.offer,offer);
  assert.deepEqual(parseCampaign(JSON.stringify(result)),result);
});

test("mixed old and new stadium gates preserve old revenues and apply new elasticity only to future gates", () => {
  let career = initializeCommercial(initializeAccounting(preparedCareer("levice","gate-version")));
  const play = value => {
    const game = advanceGameTime(value,"event");
    return playNextMatch(repairInjuryLineup(game),nextScheduledMatch(game).fixtureId,playerCatalog);
  };
  while (career.commercial.gates.length === 0) career = play(career);
  const original = career.commercial.gates[0];
  const book = financialLedgers(career).get(career.clubId);
  let updated = activateEconomyRules(career);
  while (updated.commercial.gates.length === 1) updated = play(updated);
  assert.deepEqual(updated.commercial.gates[0],original);
  assert.equal(original.length,7);
  assert.equal(updated.commercial.gates[1][7],2);
  assert.deepEqual(financialLedgers(updated).get(career.clubId).entries.filter(row=>row.source === original[0]),
    book.entries.filter(row=>row.source===original[0]));
  assert.deepEqual(parseCampaign(JSON.stringify(updated)),updated);
  const match = { homeId:"levice", awayId:"slovan", phase:"final", winner:"levice", day:updated.calendar.day };
  const strength = ["sample",11,1400,66,80,74,1];
  assert.ok(gateQuote([...strength,2],match,[]).attendance > gateQuote(strength,match,[]).attendance);
});
