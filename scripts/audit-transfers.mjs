import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, repairInjuryLineup } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting, playerTerms, wageSchedule } = load("../src/lib/payroll.ts");
const { initializeTransfers, transactContract, contractActionQuote } = load("../src/lib/players/transfers.ts");
const { allContracts } = load("../src/lib/players/contract-history.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { leagueClubIds, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");

function season(index) {
  let career = initializeTransfers(initializeCommercial(initializeAccounting(preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-commercial-6.0.2:${index}`))));
  career = assignTraining(career, career.contracts.filter((_, n) => n % 2 === 0).map(row => row.playerId), { plan: "balanced", intensity: "medium" });
  function manage() {
    const day = career.calendar.day;
    const listed = career.contracts.find(row => row.market?.listed !== undefined);
    if (listed) {
      const quote = contractActionQuote(career, listed, day);
      if (quote.canAccept) career = transactContract(career, listed.instance.id, "accept", quote.offer.id);
    } else if (career.contracts.length >= 9 && (career.departed?.length ?? 0) < 3) {
      const selected = [...career.contracts].reverse().find(row => contractActionQuote(career, row, day).canList);
      if (selected) career = transactContract(career, selected.instance.id, "list");
    }
    const candidate = career.contracts.find(row => !row.extensions && row.market?.listed === undefined && rationed(career, row, day));
    if (candidate) {
      const wage = contractActionQuote(career, candidate, day).request;
      career = transactContract(career, candidate.instance.id, "extend", wage);
    }
  }
  function rationed(team, row, day) {
    const quote = contractActionQuote(team, row, day);
    return !team.contracts.some(player => player.extensions?.length) && quote.canExtendAt(quote.request);
  }
  while ((career.simulation?.results.length ?? 0) < 20) {
    career = advanceGameTime(career, "event");
    career = playNextMatch(repairInjuryLineup(career), nextScheduledMatch(career).fixtureId, playerCatalog);
    manage();
  }
  career = enterLeague(career);
  for (let round = 0; round < totalRounds; round++) { career = playLeague(career); manage(); }
  career = enterPostseason(career);
  while (!postseasonView(career).champion) { career = playoffDay(career); manage(); }
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  const ledgers = financialLedgers(career);
  return [career, ...career.world.clubs].map(team => {
    const entries = ledgers.get(team.clubId).entries;
    const sum = (category, direction = "income") => entries.filter(row => (!category || row.category === category) && row.direction === direction)
      .reduce((n, row) => n + row.amountEUR, 0);
    assert.equal(team.initialBudgetEur + sum() - sum(null, "expense"), team.budgetEur);
    assert.equal(new Set(entries.map(row => row.id)).size, entries.length);
    const sales = (team.departed ?? []).filter(row => row.reason === "sale").map(({ contract, day }) => {
      const offer = contract.market.offer;
      const wages = playerTerms(team, contract, team.payroll.startDay).flatMap(term => wageSchedule({ ...term, cutoff: day }, team.payroll.startDay))
        .reduce((sum, item) => sum + item.amount, 0);
      return { price: offer.price, market: offer.market, rights: offer.rights, realizedNet: offer.price - offer.fee - contract.signingFeeEUR
        - wages - (contract.extensions ?? []).reduce((n, item) => n + item.fee, 0) };
    });
    const contracts = allContracts(team);
    const growth = trained => contracts.filter(row => Boolean(row.instance?.development?.training?.trainingXp) === trained
      && (row.market?.history.length ?? 0) >= 2).map(row => row.market.history.at(-1)[1] - row.market.history[0][1]);
    const finances = financialSummary(team);
    return { club: team.clubId, manager: team.manager?.archetype ?? "user", sales,
      offers: contracts.reduce((n, item) => n + (item.market?.offered ?? 0), 0),
      extensions: contracts.reduce((n, item) => n + (item.extensions?.length ?? 0), 0),
      extensionFees: sum("extensionFee", "expense"), payrollPaid: sum("playerWages", "expense"),
      committed: finances.committedWagesEUR, arrears: finances.unpaidWagesEUR, growth: growth(true), untrained: growth(false),
      cash: team.budgetEur, free: finances.uncommittedCashEUR, profit: team.budgetEur - team.initialBudgetEur };
  });
}
function summarize(rows) {
  const mean = values => values.length ? Math.round(values.reduce((acc, n) => acc + n, 0) / values.length) : null;
  const sales = rows.flatMap(row => row.sales);
  return { clubs: rows.length, sales: sales.length, offers: rows.reduce((acc, row) => acc + row.offers, 0),
    price: mean(sales.map(row => row.price)), gap: mean(sales.map(row => row.market - row.price)),
    rightsGap: mean(sales.map(row => row.rights - row.price)), netPerSale: mean(sales.map(row => row.realizedNet)),
    gainfulSales: sales.filter(row => row.realizedNet > 0).length,
    growth: mean(rows.flatMap(row => row.growth)), untrained: mean(rows.flatMap(row => row.untrained)),
    trainedSample: rows.flatMap(row => row.growth).length, untrainedSample: rows.flatMap(row => row.untrained).length,
    extensions: rows.reduce((acc, row) => acc + row.extensions, 0),
    arrearsCases: rows.filter(row => row.arrears > 0).length, minCash: Math.min(...rows.map(row => row.cash)), maxCash: Math.max(...rows.map(row => row.cash)),
    ...Object.fromEntries(["extensionFees", "payrollPaid", "cash", "free", "committed", "profit"].map(key => [key, mean(rows.map(row => row[key]))])) };
}
if (isMainThread) {
  const seasons = Number(process.env.SBL_TRANSFER_SEEDS ?? 33), workers = Math.min(availableParallelism(), 5);
  const groups = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { offset, workers, seasons } });
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited ${code}`)); });
    worker.once("message", resolve);
  })));
  const rows = groups.flat();
  assert.equal(rows.length, seasons * 11);
  console.log(JSON.stringify({ seasons, total: summarize(rows), archetypes: Object.fromEntries([...new Set(rows.map(row => row.manager))]
    .sort().map(manager => [manager, summarize(rows.filter(row => row.manager === manager))])) }, null, 2));
} else {
  const rows = [];
  for (let i = workerData.offset; i < workerData.seasons; i += workerData.workers) rows.push(...season(i));
  parentPort.postMessage(rows);
}
