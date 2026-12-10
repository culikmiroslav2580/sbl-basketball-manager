import assert from "node:assert/strict";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load, preparedCareer, repairInjuryLineup } from "./audit-league-season.mjs";

const { playerCatalog } = load("../src/data/players/catalog.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { assessUpgrade, purchaseUpgrade } = load("../src/lib/club-development.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { LEAGUE_RULES, leagueClubIds, leagueStandings, totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague, leagueScores } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonDayId, postseasonView } = load("../src/lib/competition/postseason.ts");
const { byeId } = load("../src/lib/competition/league-play.ts");
const { playNextMatch, matchReadiness } = load("../src/lib/simulation/campaign.ts");
const { matchTeam } = load("../src/lib/simulation/team.ts");
const { resolveFixture } = load("../src/lib/simulation/fixture-result.ts");
const { repairMatchday } = load("../src/lib/players/campaign-actions.ts");
const { cannotField } = load("../src/lib/players/roster.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { playerWellbeing, unavailable } = load("../src/lib/players/wellbeing-state.ts");

const strategies = { medium: ["medium", false], high: ["high", false], mediumCare: ["medium", true], highCare: ["high", true] };
const mean = xs => xs.length ? xs.reduce((sum, n) => sum + n, 0) / xs.length : null;
const total = xs => xs.reduce((sum, n) => sum + n, 0);
const bytes = state => Buffer.byteLength(JSON.stringify(state));
const units = state => JSON.stringify(state).length;
const teams = state => [state, ...state.world.clubs];

function auditSeason(start, mode) {
  const [intensity, center] = strategies[mode];
  let career = assignTraining(start, start.contracts.map(c => c.playerId), { plan: "balanced", intensity });
  const incidents = new Map(), repairs = new Set();
  function record() {
    for (const team of teams(career)) for (const contract of team.contracts) {
      for (const injury of playerWellbeing(contract)[7]) {
        const [day, available, severity, source, missed] = injury;
        incidents.set(JSON.stringify([contract.instance.id, day]), { club: team.clubId, day, available, severity, source, missed });
      }
    }
  }
  function play(date, id) {
    if (career.calendar.day < date) {
      career = advanceGameTime(career, "event");
      record();
    }
    const before = career;
    career = repairInjuryLineup(career);
    if (career !== before) repairs.add(id);
    assert.ok(!nextScheduledMatch(career) || matchReadiness(career, playerCatalog).valid);
    career = playNextMatch(career, id, playerCatalog);
    record();
  }
  for (let round = 0; round < 20; round++) {
    const fixture = nextScheduledMatch(career);
    play(fixture.day, fixture.fixtureId);
  }
  const preseasonEnd = career.calendar.day;
  if (center) {
    for (let level = 0; level < 2; level++) {
      const offer = assessUpgrade(career, "recovery");
      assert.ok(offer.allowed, offer.reasons.join(" "));
      career = purchaseUpgrade(career, "recovery", level);
    }
  }
  const prepBytes = bytes(career), prepUnits = units(career);
  career = enterLeague(career);
  for (let round = 0; round < totalRounds; round++) {
    const fixture = nextScheduledMatch(career);
    play(fixture?.day ?? career.league.startDay + round * LEAGUE_RULES.gapDays, fixture?.fixtureId ?? byeId(career.league.competitionId, career.league.nextRound));
  }
  assert.equal(career.league.games.length, 165);
  const ranks = new Map(leagueStandings(leagueScores(career), career.careerId).map(row => [row.clubId, row]));
  const states = teams(career).flatMap(team => team.contracts.map(contract => playerWellbeing(contract).slice(1, 3)));
  const regularBytes = bytes(career), regularUnits = units(career);
  const comparison = mode === "medium" ? scorePair(career) : [];
  career = enterPostseason(career);
  while (!postseasonView(career).champion) {
    const fixtures = postseasonView(career).pending;
    const ourMatch = fixtures.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
    play(fixtures[0].day, ourMatch?.id ?? postseasonDayId(fixtures[0]));
  }
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  const games = [...career.simulation.results, ...career.world.games, ...career.league.games, ...career.postseason.games];
  const normalScores = games.filter(game => !game.administrative).map(game => (game.ownScore ?? game.homeScore) + (game.opponentScore ?? game.awayScore));
  const admin = games.filter(game => game.administrative);
  const ownIncidents = [...incidents.values()].filter(i => i.club === start.clubId);
  const playedChampion = postseasonView(career).champion;
  return { mode, games: games.length, normalScores: total(normalScores), normalCount: normalScores.length, states, comparison,
    cases: [...incidents.values()], ownCases: ownIncidents, preseasonEnd, repairs: repairs.size, admin: admin.length,
    invalidTeams: total(admin.map(g => g.administrative === "both" ? 2 : 1)),
    size: bytes(career), sizeUnits: units(career),
    withBackups: bytes(career) + prepBytes + regularBytes + bytes(start),
    withBackupsUnits: units(career) + prepUnits + regularUnits + units(start),
    wellbeingBytes: total(teams(career).flatMap(team => team.contracts.map(c => Buffer.byteLength(JSON.stringify(c.instance.wellbeing ?? null)) + 13))),
    managers: career.world.clubs.map(team => ({ type: team.manager.archetype, wins: ranks.get(team.clubId).wins,
      rank: ranks.get(team.clubId).rank, champion: team.clubId === playedChampion })),
  };
}

function scorePair(career) {
  if (cannotField(career.contracts, playerCatalog)) return [];
  const home = career.confirmedMatchday.some(id => career.contracts.some(c => c.playerId === id && unavailable(c)))
    ? repairMatchday(career, playerCatalog) : career;
  const away = career.world.clubs.find(club => club.confirmedMatchday.length);
  const prepare = (team, homeSide, neutral) => matchTeam({ ...team,
    teamEnergy: "calendar" in team ? team.calendar.teamEnergy : team.teamEnergy,
    contracts: neutral ? team.contracts.map(c => ({ ...c, instance: { ...c.instance, wellbeing: undefined } })) : team.contracts,
  }, playerCatalog, homeSide);
  return [true, false].map(neutral => {
    const first = prepare(home, true, neutral), second = prepare(away, false, neutral);
    return Array.from({ length: 8 }, (_, index) => {
      const score = resolveFixture(first, second, `${career.careerId}:score-pair:${index}`);
      return (score.ownScore + score.opponentScore) / 2;
    });
  });
}

function summarizeInjuries(rows) {
  return { count: rows.length, duration: mean(rows.map(i => i.available - i.day)),
    missed: total(rows.map(i => i.missed)), bySeverity: [0, 1, 2].map(severity => rows.filter(i => i.severity === severity).length),
    bySource: [0, 1].map(source => rows.filter(i => i.source === source).length) };
}

function histogram(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { mean: mean(values), p10: sorted[Math.floor(sorted.length * .1)], median: sorted[Math.floor(sorted.length * .5)],
    p90: sorted[Math.floor(sorted.length * .9)], min: sorted[0], max: sorted.at(-1),
    bins: [20, 40, 60, 80, 101].map((to, i) => values.filter(n => n >= i * 20 && n < to).length) };
}
const sizeSummary = values => ({ mean: Math.round(mean(values)), max: Math.max(...values) });

function report(groups) {
  const runs = groups.flat();
  const control = runs.filter(r => r.mode === "medium");
  const distribution = control.flatMap(r => r.states);
  const managers = control.flatMap(r => r.managers);
  const score = control.flatMap(r => r.comparison[0]?.map((neutral, i) => [neutral, r.comparison[1][i]]) ?? []);
  return {
    seeds: groups.length, seasons: runs.length, games: total(runs.map(r => r.games)),
    injuries: summarizeInjuries(runs.flatMap(r => r.cases)),
    injuriesPerClub: total(runs.map(r => r.cases.length)) / (runs.length * leagueClubIds.length),
    missedPerClub: total(runs.flatMap(r => r.cases).map(i => i.missed)) / (runs.length * leagueClubIds.length),
    byMode: Object.fromEntries(Object.keys(strategies).map(mode => {
      const rows = runs.filter(r => r.mode === mode);
      const cases = summarizeInjuries(rows.flatMap(r => r.ownCases));
      const afterPurchase = summarizeInjuries(rows.flatMap(r => r.ownCases.filter(c => c.day > r.preseasonEnd)));
      return [mode, { ...cases, perClub: cases.count / rows.length, afterPurchase, score: total(rows.map(r => r.normalScores)) / total(rows.map(r => r.normalCount)) / 2,
        repairs: total(rows.map(r => r.repairs)), administrative: total(rows.map(r => r.admin)), invalidTeams: total(rows.map(r => r.invalidTeams)) }];
    })),
    form: histogram(distribution.map(s => s[0])), morale: histogram(distribution.map(s => s[1])),
    scorePair: { matches: score.length, neutral: mean(score.map(s => s[0])), wellbeing: mean(score.map(s => s[1])), delta: mean(score.map(s => s[1] - s[0])) },
    managers: Object.fromEntries([...new Set(managers.map(m => m.type))].sort().map(type => {
      const rows = managers.filter(m => m.type === type);
      return [type, { teams: rows.length, wins: mean(rows.map(m => m.wins)), rank: mean(rows.map(m => m.rank)), titles: rows.filter(m => m.champion).length }];
    })),
    size: Object.fromEntries(["size", "sizeUnits", "withBackups", "withBackupsUnits", "wellbeingBytes"].map(key => [key, sizeSummary(runs.map(r => r[key]))])),
  };
}

if (isMainThread) {
  const count = Number(process.argv[2] ?? 28);
  assert.ok(Number.isInteger(count) && count > 0);
  const workers = Math.min(availableParallelism(), 4, count);
  const data = await Promise.all(Array.from({ length: workers }, (_, offset) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { count, workers, offset } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", code => { if (code) reject(new Error(`Worker exited with code ${code}`)); });
  })));
  console.log(JSON.stringify(report(data.flat().sort((a, b) => a.index - b.index).map(row => row.runs)), null, 2));
} else {
  const { count, workers, offset } = workerData;
  const results = [];
  for (let index = offset; index < count; index += workers) {
    const start = preparedCareer(leagueClubIds[index % leagueClubIds.length], `sbl-wellbeing-5.1:${index}`);
    const runs = Object.keys(strategies).map(mode => auditSeason(start, mode));
    results.push({ index, runs });
    console.error(`Paired seed ${index + 1}/${count} completed`);
  }
  parentPort.postMessage(results);
}
