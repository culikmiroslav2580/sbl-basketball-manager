import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const { createCampaign, createBaseCampaign, initializeWorld, parseCampaign } = load("../src/lib/career-state.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { signPlayer, confirmMatchday, repairMatchday } = load("../src/lib/players/campaign-actions.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { matchReadiness, playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { byeId, leagueMatchReport } = load("../src/lib/competition/league-play.ts");
const { enterLeague, leagueScores, seasonPhase } = load("../src/lib/competition/league-state.ts");
const { leagueClubIds, leagueStandings, leagueFixtures, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { playerStatistics } = load("../src/lib/competition/statistics.ts");
const { validMatchEvents } = load("../src/lib/simulation/events.ts");
const { leagueIncome } = load("../src/lib/competition/league-validation.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");

export { load };

export function preparedCareer(club, seed, economyRules, recruitArchetype) {
  const started = "2026-09-24T00:00:00.000Z";
  let career = economyRules ? initializeWorld({ ...createBaseCampaign(club, seed, started), economyRules }) : createCampaign(club, seed, started);
  const source = recruitArchetype ? career.world.clubs.find(team => team.manager.archetype === recruitArchetype) : career.world.clubs[0];
  for (const contract of source.contracts) career = signPlayer(career, playerCatalog.find(player => player.id === contract.playerId));
  return { ...confirmMatchday(career, source.confirmedMatchday, playerCatalog), tactics: source.tactics };
}

export function repairInjuryLineup(career) {
  const { fixture, validation, injuryDefault } = matchReadiness(career, playerCatalog);
  if (!fixture || injuryDefault || validation?.valid) return career;
  return career.confirmedMatchday.some(id => career.contracts.some(c => c.playerId === id && c.injuryStatus === "injured"))
    ? repairMatchday(career, playerCatalog) : career;
}

export function preseason(career) {
  while (career.simulation?.results.length !== 20) {
    career = advanceGameTime(career, "event");
    career = playNextMatch(repairInjuryLineup(career), nextScheduledMatch(career).fixtureId, playerCatalog);
  }
  return career;
}

export function playLeague(career) {
  career = advanceGameTime(career, "event");
  const expected = nextScheduledMatch(career)?.fixtureId ?? byeId(career.league.competitionId, career.league.nextRound);
  return playNextMatch(repairInjuryLineup(career), expected, playerCatalog);
}

const mean = xs => xs.reduce((sum,n) => sum + n,0) / xs.length;
function desc(values) {
  const x = [...values].sort((a,b) => a-b);
  return { mean: mean(x), p50: x[Math.floor(x.length*.5)], p90: x[Math.floor(x.length*.9)], max: x.at(-1) };
}

function audit(runs) {
  const bytes = { start: [], preseason: [], half: [], end: [] }, times = [], points = [], margins = [], ot = [];
  const cash = [], net = [], incomeByAi = {}, archetypes = {}, rankCounts = {}, qualification = {};
  const validate = (career, key) => {
    const raw = JSON.stringify(career);
    bytes[key].push(Buffer.byteLength(raw));
    assert.deepEqual(parseCampaign(raw), career, key);
  };
  for (let i=0; i<runs; i++) {
    const club = leagueClubIds[i % leagueClubIds.length];
    const start = preparedCareer(club,`sbl-league-4.0:${i}`);
    validate(start,"start");
    const prepared = preseason(start);
    validate(prepared,"preseason");
    const entered = enterLeague(prepared);
    assert.deepEqual(entered.world,prepared.world);
    assert.deepEqual(entered.contracts,prepared.contracts);
    assert.equal(entered.calendar.day,prepared.calendar.day);
    assert.equal(leagueScores(entered).length,0);
    const begin = performance.now();
    let career = entered;
    for (let round=1; round<=totalRounds; round++) {
      career = playLeague(career);
      assert.equal(career.league.games.length,round*5);
      if (round===17) validate(career,"half");
    }
    times.push(performance.now()-begin);
    validate(career,"end");
    const games = leagueScores(career), standings = leagueStandings(games,career.careerId);
    assert.equal(new Set(games.map(game => game.id)).size,165);
    const fixtures = leagueFixtures(career.season,career.league.startDay,career.league.finalSeeds);
    assert.equal(fixtures.length,165);
    const entries = new Set();
    for (const fixture of fixtures) for (const id of [fixture.homeId,fixture.awayId]) {
      const key = `${id}:${fixture.day}`;
      assert.ok(!entries.has(key));
      entries.add(key);
    }
    const income = leagueIncome(career);
    assert.equal(career.budgetEur, entered.budgetEur + income.get(club));
    assert.deepEqual(career.simulation, prepared.simulation);
    assert.deepEqual(career.economy, prepared.economy);
    assert.ok(standings.every(row => row.played===30 && row.homeWins + row.homeLosses===15
      && row.awayWins + row.awayLosses===15 && row.points===2*row.wins+row.losses));
    const own = standings.find(row => row.clubId===club);
    rankCounts[own.rank] = (rankCounts[own.rank] ?? 0)+1;
    const phase = seasonPhase(career);
    qualification[phase] = (qualification[phase] ?? 0)+1;
    assert.equal(phase,own.rank<=6?"playoffs-ready":own.rank<=10?"play-in-ready":"completed");
    for (const team of career.world.clubs) {
      const row = standings.find(r => r.clubId===team.clubId), type = team.manager.archetype;
      const bucket = archetypes[type] ?? { clubs:0, wins:0, totalRank:0, first:0 };
      bucket.clubs++; bucket.wins += row.wins; bucket.totalRank += row.rank; bucket.first += Number(row.rank===1);
      archetypes[type] = bucket;
      (incomeByAi[type] ??= []).push(income.get(team.clubId));
      assert.ok(financialSummary(team).uncommittedCashEUR >= 0);
    }
    for (const [j,game] of games.entries()) {
      points.push((game.homeScore+game.awayScore)/2);
      margins.push(Math.abs(game.homeScore-game.awayScore));
      ot.push(Number(career.league.games[j].duration>40));
      const report = leagueMatchReport(career,fixtures[j],career.league.games[j]);
      if (report) assert.ok(validMatchEvents(report) && report.ownScore !== report.opponentScore);
    }
    const stats = playerStatistics(career,"league");
    assert.equal(stats.reduce((sum,row) => sum+row.points,0),games.reduce((sum,game) => sum+game.homeScore+game.awayScore,0));
    assert.equal(new Set(stats.map(row=>row.id)).size,stats.length);
    cash.push(career.budgetEur); net.push(income.get(club));
  }
  return { runs, clubs: leagueClubIds.length, leagueGames: points.length,
    points: desc(points), margin: desc(margins), overtime: mean(ot), userRank: rankCounts, qualification, userCash: desc(cash), userLeagueNet: desc(net),
    archetypes: Object.fromEntries(Object.entries(archetypes).map(([k,v]) => [k,{ clubs:v.clubs, win:v.wins/(v.clubs*30), rank:v.totalRank/v.clubs,
      first:v.first, leagueNet:mean(incomeByAi[k]) }])),
    milliseconds: desc(times), bytes: Object.fromEntries(Object.entries(bytes).map(([k,v]) => [k,desc(v)])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(audit(Number(process.argv[2] ?? 110)),null,2));
