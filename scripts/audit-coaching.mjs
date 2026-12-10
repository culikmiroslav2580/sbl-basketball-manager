import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, playLeague, preparedCareer, preseason } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const { COACHING_POSITIONS, coachCatalog } = load("../src/data/coaching-staff.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");
const { leagueClubIds, leagueStandings, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague, leagueScores } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { instanceOverall } = load("../src/lib/players/instances.ts");
const { isDocumentedYoung } = load("../src/lib/players/potential.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { playerWellbeing } = load("../src/lib/players/wellbeing-state.ts");

const strategies = { none: null, basic: 39, quality: 94 };
const players = new Map(playerCatalog.map(player => [player.id, player]));
const all = (values, fn) => values.reduce((sum, value) => sum + fn(value), 0);
const mean = values => values.length ? all(values, n => n) / values.length : null;
const size = values => ({ mean: Math.round(mean(values)), max: Math.max(...values) });

function playSeason(prepared, original, strategy) {
  let career = prepared;
  const target = strategies[strategy];
  if (target !== null) for (const role of COACHING_POSITIONS) {
    const coach = coachCatalog.find(candidate => candidate.role === role && candidate.quality === target);
    assert.ok(coach);
    career = hireCoach(career, coach.id, career.calendar.day);
  }
  const prepSnapshot = JSON.stringify(career);
  const injuries = new Map();
  const morale = [];
  function sample() {
    for (const team of [career, ...career.world.clubs]) for (const contract of team.contracts)
      for (const entry of playerWellbeing(contract)[7]) injuries.set(JSON.stringify([contract.instance.id, entry[0]]),
        { user: team.clubId === career.clubId, missed: entry[4] });
  }
  sample();
  career = enterLeague(career);
  for (let round = 0; round < totalRounds; round++) {
    career = playLeague(career);
    sample();
    morale.push(...career.contracts.map(contract => playerWellbeing(contract)[2]));
  }
  const leagueSnapshot = JSON.stringify(career);
  const positions = new Map(leagueStandings(leagueScores(career), career.careerId).map(row => [row.clubId, row]));
  career = enterPostseason(career);
  while (!postseasonView(career).champion) {
    career = playoffDay(career);
    sample();
  }
  const raw = JSON.stringify(career);
  assert.deepEqual(parseCampaign(raw), career);
  const champion = postseasonView(career).champion;
  const finance = financialSummary(career);
  const roster = career.contracts.map(contract => ({
    id: contract.playerId, youth: isDocumentedYoung(players.get(contract.playerId)),
    growth: instanceOverall(contract.instance) - contract.instance.baseOVR,
    final: instanceOverall(contract.instance),
    xp: (contract.instance.development?.training?.trainingXp ?? 0) / 100,
    morale: playerWellbeing(contract)[2],
  }));
  assert.ok(career.world.clubs.every(club => financialSummary(club).uncommittedCashEUR >= 0));
  const baseline = position => positions.get(position);
  return { strategy, roster, champion: champion === career.clubId, wins: baseline(career.clubId).wins,
    injuries: [...injuries.values()].filter(i => i.user), allInjuries: injuries.size,
    games: 110 + career.league.games.length + career.postseason.games.length,
    moraleDuringLeague: mean(morale), moraleBelow45: morale.filter(value => value < 45).length / morale.length,
    cash: finance.cashEUR, free: finance.uncommittedCashEUR, fees: finance.staffSigningFeesEUR, reserves: finance.staffCommittedWagesEUR,
    staffPayroll: finance.staffMonthlyPayrollEUR,
    bytes: Buffer.byteLength(raw), unitsWithBackups: raw.length + prepSnapshot.length + leagueSnapshot.length + JSON.stringify(original).length,
    ai: career.world.clubs.map(club => ({ type: club.manager.archetype, wins: baseline(club.clubId).wins,
      rank: baseline(club.clubId).rank, champion: champion === club.clubId, hires: club.staff?.hires.length ?? 0,
      cost: financialSummary(club).staffSigningFeesEUR + financialSummary(club).staffCommittedWagesEUR })),
  };
}

function pairedSeed(index) {
  const start = preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-coaching-5.2:${index}`);
  const plans = ["balanced", "shooting", "defense"];
  let trained = start;
  plans.forEach((plan, group) => {
    const ids = start.contracts.filter((_, i) => i % plans.length === group).map(c => c.playerId);
    if (ids.length) trained = assignTraining(trained, ids, { plan, intensity: "medium" });
  });
  const prepared = preseason(trained);
  return Object.keys(strategies).map(strategy => playSeason(prepared, start, strategy));
}

function report(groups) {
  const scenarios = groups.flat();
  const control = groups.map(group => group.find(row => row.strategy === "none"));
  const modes = Object.fromEntries(Object.keys(strategies).map(strategy => {
    const rows = groups.map(group => group.find(row => row.strategy === strategy));
    const contracts = rows.flatMap(row => row.roster), young = contracts.filter(row => row.youth);
    const costs = rows.map(row => row.fees + row.reserves);
    const extraIncome = rows.map((row, i) => row.cash + row.fees - control[i].cash);
    return [strategy, { growth: mean(contracts.map(c => c.growth)), maxGrowth: Math.max(...contracts.map(c => c.growth)),
      maxOVR: Math.max(...contracts.map(c => c.final)), xp: mean(contracts.map(c => c.xp)), morale: mean(contracts.map(c => c.morale)), moraleDuringLeague: mean(rows.map(row => row.moraleDuringLeague)),
      moraleBelow45: mean(rows.map(row => row.moraleBelow45)),
      injuries: all(rows, row => row.injuries.length), missed: all(rows, row => all(row.injuries, i => i.missed)),
      young: { instances: young.length, unique: new Set(young.map(c => c.id)).size, growth: mean(young.map(c => c.growth)), xp: mean(young.map(c => c.xp)) },
      fees: mean(rows.map(row => row.fees)), reserves: mean(rows.map(row => row.reserves)), staffPayroll: mean(rows.map(row => row.staffPayroll)),
      cash: mean(rows.map(row => row.cash)), free: mean(rows.map(row => row.free)), grossDifference: mean(extraIncome),
      cashDifference: mean(rows.map((row, i) => row.cash - control[i].cash)),
      roiVsCommitment: strategy === "none" ? null : (mean(extraIncome) - mean(costs)) / mean(costs),
      wins: mean(rows.map(row => row.wins)), winsDifference: mean(rows.map((row, i) => row.wins - control[i].wins)),
      pairsMoreWins: rows.filter((row, i) => row.wins > control[i].wins).length,
      pairsFewerWins: rows.filter((row, i) => row.wins < control[i].wins).length,
      champions: rows.filter(row => row.champion).length }];
  }));
  const ai = control.flatMap(row => row.ai);
  const archetypes = Object.fromEntries([...new Set(ai.map(row => row.type))].sort().map(type => {
    const rows = ai.filter(row => row.type === type);
    return [type, { teams: rows.length, wins: mean(rows.map(row => row.wins)), rank: mean(rows.map(row => row.rank)),
      champions: rows.filter(row => row.champion).length, hires: mean(rows.map(row => row.hires)), cost: mean(rows.map(row => row.cost)) }];
  }));
  return { seeds: groups.length, seasons: scenarios.length, games: all(scenarios, row => row.games),
    allClubInjuries: all(scenarios, row => row.allInjuries), modes, archetypes,
    save: { activeUTF8: size(scenarios.map(row => row.bytes)), withBackupsUTF16Units: size(scenarios.map(row => row.unitsWithBackups)) } };
}

if (isMainThread) {
  const count = Number(process.argv[2] ?? 22);
  assert.ok(Number.isInteger(count) && count > 0);
  const workers = Math.min(availableParallelism(), 4, count);
  const output = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { count, workers, offset } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited with code ${code}`)); });
  })));
  console.log(JSON.stringify(report(output.flat().sort((a, b) => a.index - b.index).map(row => row.runs)), null, 2));
} else {
  const { count, workers, offset } = workerData;
  const samples = [];
  for (let index = offset; index < count; index += workers) {
    samples.push({ index, runs: pairedSeed(index) });
    console.error(`Paired seed ${index + 1}/${count} completed`);
  }
  parentPort.postMessage(samples);
}
