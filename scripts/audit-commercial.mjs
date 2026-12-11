import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, repairInjuryLineup } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const { initializeCommercial, setTicketPrice, signSponsor, sponsorshipOffers } = load("../src/lib/commercial.ts");
const { commercialCompetition } = load("../src/lib/commercial-fixtures.ts");
const { gateQuote } = load("../src/lib/commercial-state.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { leagueClubIds, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const variants = [
  { id: "stable-low", price: 6, style: "guaranteed" },
  { id: "stable-high", price: 11, style: "guaranteed" },
  { id: "ambitious-low", price: 6, style: "ambitious" },
];

function season(index, variant) {
  let career = initializeCommercial(initializeAccounting(preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-commercial-6.0.2:${index}`)));
  career = setTicketPrice(career, variant.price);
  const arrears = new Set();
  function manage() {
    const offer = sponsorshipOffers(career, career.calendar.day).find(offer => offer.style === variant.style);
    if (offer) career = signSponsor(career, offer.id);
    for (const team of [career, ...career.world.clubs]) if (financialSummary(team).unpaidWagesEUR > 0) arrears.add(team.clubId);
  }
  manage(); manage(); manage();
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
  const ledgers = financialLedgers(career), sport = commercialCompetition(career);
  const clubs = [career, ...career.world.clubs].map(team => {
    const { entries } = ledgers.get(team.clubId);
    assert.equal(new Set(entries.map(row => row.id)).size, entries.length);
    const sum = (category, direction = "income") => entries.filter(row => (!category || row.category === category) && row.direction === direction)
      .reduce((acc, row) => acc + row.amountEUR, 0);
    const finance = financialSummary(team);
    const income = sum(), expenses = sum(null, "expense");
    assert.equal(team.initialBudgetEur + income - expenses, team.budgetEur);
    const home = new Map((sport.byClub.get(team.clubId) ?? []).map(fixture => [fixture.id, fixture]));
    const gates = team.commercial.gates.map(gate => gateQuote(gate, home.get(gate[0]), team.commercial.promotions));
    assert.ok(gates.every(gate => gate.attendance <= gate.capacity));
    const sponsorship = sum("sponsorGuarantee") + sum("sponsorBonus"), tickets = sum("tickets");
    const merchNet = sum("merchandise") - sum("merchandise", "expense"), marketing = sum("marketing", "expense");
    return { club: team.clubId, manager: team.manager?.archetype ?? "user",
      sponsorship, bonus: sum("sponsorBonus"), tickets, merchNet, marketing, commercialNet: sponsorship + tickets + merchNet - marketing,
      attendance: gates.reduce((n, gate) => n + gate.attendance, 0) / gates.length, fans: team.commercial.fans,
      cash: team.budgetEur, free: finance.uncommittedCashEUR, profit: income - expenses, arrears: finance.unpaidWagesEUR,
      loss: Number(expenses > income), affected: Number(arrears.has(team.clubId)) };
  });
  return { clubs, matches: JSON.stringify(sport.fixtures.map(game => [game.id, game.winner])) };
}

function summarize(rows) {
  const keys = ["sponsorship", "bonus", "tickets", "merchNet", "marketing", "commercialNet", "attendance", "fans",
    "cash", "free", "profit", "arrears"];
  return { count: rows.length, losses: rows.reduce((n, row) => n + row.loss, 0), affected: rows.reduce((n, row) => n + row.affected, 0),
    ...Object.fromEntries(keys.map(key => {
      const values = rows.map(row => row[key]);
      return [key, { average: Math.round(values.reduce((acc, n) => acc + n, 0) / values.length), min: Math.round(Math.min(...values)), max: Math.round(Math.max(...values)) }];
    })) };
}

if (isMainThread) {
  const seeds = Number(process.env.SBL_COMMERCIAL_SEEDS ?? 33), workers = Math.min(availableParallelism(), 5);
  const batches = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { offset, workers, seeds } });
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited ${code}`)); });
    worker.once("message", resolve);
  })));
  const paired = batches.flat();
  assert.equal(paired.length, seeds);
  const comparisons = Object.fromEntries(variants.slice(1).map((variant, i) => {
    const rows = paired.map(pair => {
      const baseline = pair[0].clubs[0], alternative = pair[i + 1].clubs[0];
      return Object.fromEntries(["attendance", "tickets", "sponsorship", "commercialNet", "cash"].map(key => [key, alternative[key] - baseline[key]]));
    });
    return [variant.id, { unchangedSport: paired.filter(pair => pair[0].matches === pair[i + 1].matches).length,
      differences: Object.fromEntries(Object.keys(rows[0]).map(key => [key, Math.round(rows.reduce((acc, row) => acc + row[key], 0) / rows.length)])) }];
  }));
  const base = paired.flatMap(pair => pair[0].clubs);
  console.log(JSON.stringify({ seasons: seeds * variants.length, assessments: seeds * variants.length * 11,
    baseline: summarize(base), variants: Object.fromEntries(variants.map((v, i) => [v.id, summarize(paired.map(pair => pair[i].clubs[0]))])),
    comparisons, clubs: Object.fromEntries(leagueClubIds.filter(id => base.some(row => row.club === id)).map(id => [id, summarize(base.filter(row => row.club === id))])),
    archetypes: Object.fromEntries([...new Set(base.map(row => row.manager))].sort().map(manager => [manager, summarize(base.filter(row => row.manager === manager))])) }, null, 2));
} else {
  const rows = [];
  for (let i = workerData.offset; i < workerData.seeds; i += workerData.workers) rows.push(variants.map(variant => season(i, variant)));
  parentPort.postMessage(rows);
}
