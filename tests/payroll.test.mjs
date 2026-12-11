import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";
const { initializeAccounting, payClub, payrollSummary, validPayroll, wageSchedule } = load("../src/lib/payroll.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { processGameDay } = load("../src/lib/daily-events.ts");
const day = value => Date.parse(value) / 86_400_000;

test("month/year crossings prorate at contract rate and final clipped anniversary closes the balance", () => {
  const start = day("2026-12-20");
  assert.deepEqual(wageSchedule({ start, months: 1, rate: 3100 }, start), [
    { day: day("2027-01-01"), amount: 1200 }, { day: day("2027-01-20"), amount: 1900 },
  ]);
  assert.deepEqual(wageSchedule({ start, months: 1, rate: 3100 }, day("2026-12-31")), [
    { day: day("2027-01-01"), amount: 100 }, { day: day("2027-01-20"), amount: 1900 },
  ]);
  const leap = day("2028-01-31");
  const rounded = wageSchedule({ start: leap, months: 2, rate: 101 }, leap);
  assert.equal(rounded.at(-1).day, day("2028-03-31"));
  assert.equal(rounded.reduce((sum, item) => sum + item.amount, 0), 202);
  assert.deepEqual(wageSchedule({ start, months: 1, rate: 100 }, day("2027-01-20")), []);
});

test("short cash creates arrears, blocks purchases, and does not debit twice", () => {
  const start = day("2026-12-20"), payday = day("2027-01-01");
  const club = { budgetEur: 20, initialBudgetEur: 750000,
    contracts: [{ playerId: "test", signedAt: "2026-12-20", monthlyWageEUR: 3100, contractMonths: 1 }],
    staff: { version: 1, hires: [["staff", 0, 3100, 1, start]] },
    payroll: { version: 1, startDay: start, through: payday - 1, openingCashEUR: 20, payments: [] } };
  const partial = payClub(club, payday);
  assert.equal(partial.budgetEur, 0);
  assert.deepEqual(partial.payroll.payments, [[payday, 20, 0]]);
  assert.deepEqual(payrollSummary(partial).arrears, [1180, 1200]);
  assert.equal(signingAssessment({ ...partial, budgetEur: 750000 }, playerCatalog[0]).allowed, false);
  assert.equal(payClub(partial, payday), partial);
  const clear = payClub({ ...partial, budgetEur: 3000 }, payday + 1);
  assert.equal(clear.budgetEur, 620);
  assert.deepEqual(payrollSummary(clear).arrears, [0, 0]);
  assert.deepEqual(payrollSummary(clear).remaining, [1900, 1900]);
  assert.ok(validPayroll(clear, payday + 1));
  assert.equal(validPayroll({ ...clear, payroll: { ...clear.payroll, payments: [[payday, 1201, 0]] } }, payday + 1), false);
});

test("accounting opens at saved cash and legacy dates never produce retroactive payments", () => {
  const old = preparedCareer("levice", "payroll-migration");
  const future = { ...old.contracts[0], signedAt: "2028-01-01" };
  const legacy = { ...old, contracts: [future, ...old.contracts.slice(1)],
    transactions: old.transactions.map(row => row.playerId === future.playerId ? { ...row, date: future.signedAt } : row) };
  assert.deepEqual(parseCampaign(JSON.stringify(legacy)), legacy);
  const opened = initializeAccounting(legacy);
  assert.equal(opened.budgetEur, legacy.budgetEur);
  assert.equal(opened.payroll.openingCashEUR, legacy.budgetEur);
  assert.deepEqual(opened.payroll.assumedPlayers, [future.playerId]);
  assert.deepEqual(opened.payroll.payments, []);
  assert.equal(initializeAccounting(opened), opened);
  const next = processGameDay(opened, opened.calendar.day + 1);
  assert.equal(processGameDay(next, next.calendar.day), next);
  assert.deepEqual(parseCampaign(JSON.stringify(next)), next);
  for (const team of [next, ...next.world.clubs]) {
    const ledger = financialLedgers(next).get(team.clubId);
    assert.equal(team.initialBudgetEur + ledger.entries.reduce((sum, row) => sum + (row.direction === "income" ? row.amountEUR : -row.amountEUR), 0), team.budgetEur);
    assert.equal(financialSummary(team).unpaidWagesEUR, 0);
  }
  assert.equal(parseCampaign(JSON.stringify({ ...next, budgetEur: next.budgetEur + 1 })), null);
});
