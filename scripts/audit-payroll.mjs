import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, repairInjuryLineup } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { leagueClubIds, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");

function season(index) {
  let career = initializeAccounting(preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-payroll-6.0.1:${index}`));
  for (const role of ["head", "fitness"]) {
    const coach = coachCatalog.find(candidate => candidate.role === role && candidate.quality === 39);
    if (coach) career = hireCoach(career, coach.id, career.calendar.day);
  }
  const affected = new Set();
  function observe() {
    for (const team of [career, ...career.world.clubs]) {
      if (financialSummary(team).unpaidWagesEUR > 0) affected.add(team.clubId);
    }
  }
  while ((career.simulation?.results.length ?? 0) < 20) {
    career = advanceGameTime(career, "event");
    career = playNextMatch(repairInjuryLineup(career), nextScheduledMatch(career).fixtureId, playerCatalog);
    observe();
  }
  career = enterLeague(career);
  for (let n = 0; n < totalRounds; n++) { career = playLeague(career); observe(); }
  career = enterPostseason(career);
  while (!postseasonView(career).champion) { career = playoffDay(career); observe(); }
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  const ledgers = financialLedgers(career);
  return [career, ...career.world.clubs].map(team => {
    const { entries } = ledgers.get(team.clubId);
    assert.equal(new Set(entries.map(row => row.id)).size, entries.length);
    const sum = predicate => entries.filter(predicate).reduce((total, row) => total + row.amountEUR, 0);
    const income = sum(row => row.direction === "income"), expenses = sum(row => row.direction === "expense");
    assert.equal(team.initialBudgetEur + income - expenses, team.budgetEur);
    const finance = financialSummary(team);
    const result = { club: team.clubId, manager: team.manager?.archetype ?? "user", income, expenses,
      playersPaid: sum(row => row.category === "playerWages"), staffPaid: sum(row => row.category === "staffWages"),
      cash: finance.cashEUR, free: finance.uncommittedCashEUR, playerDue: finance.committedWagesEUR,
      staffDue: finance.staffCommittedWagesEUR, arrears: finance.unpaidWagesEUR, affected: Number(affected.has(team.clubId)) };
    assert.ok(result.playersPaid > 0);
    return result;
  });
}

function summarize(rows) {
  const metrics = ["income", "expenses", "playersPaid", "staffPaid", "cash", "free", "playerDue", "staffDue", "arrears"];
  return { clubs: rows.length, affected: rows.reduce((sum, row) => sum + row.affected, 0),
    ...Object.fromEntries(metrics.map(key => {
      const values = rows.map(row => row[key]);
      return [key, { average: Math.round(values.reduce((sum, value) => sum + value, 0) / rows.length), min: Math.min(...values), max: Math.max(...values) }];
    })) };
}

if (isMainThread) {
  const size = 33, workers = Math.min(availableParallelism(), 4);
  const groups = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { offset, workers, size } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited ${code}`)); });
  })));
  const rows = groups.flat();
  assert.equal(rows.length, 363);
  assert.equal(new Set(rows.filter(row => row.manager === "user").map(row => row.club)).size, 11);
  console.log(JSON.stringify({ seasons: size, total: summarize(rows), archetypes: Object.fromEntries([...new Set(rows.map(row => row.manager))]
    .sort().map(manager => [manager, summarize(rows.filter(row => row.manager === manager))])) }, null, 2));
} else {
  const rows = [];
  for (let i = workerData.offset; i < workerData.size; i += workerData.workers) rows.push(...season(i));
  parentPort.postMessage(rows);
}
