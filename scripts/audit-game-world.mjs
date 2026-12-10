import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const { createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { clubs } = load("../src/data/clubs.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { MANAGERS } = load("../src/lib/ai-manager.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { validateTactics } = load("../src/lib/tactics.ts");
const { matchTeam } = load("../src/lib/simulation/team.ts");
const { simulateMatch } = load("../src/lib/simulation/engine.ts");
const { processGameDay, advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { signPlayer, confirmMatchday } = load("../src/lib/players/campaign-actions.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");

const average = values => values.reduce((sum, n) => sum + n, 0) / values.length;
const summary = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return { mean: average(values), p10: sorted[Math.floor(values.length * .1)],
    p50: sorted[Math.floor(values.length * .5)], p90: sorted[Math.floor(values.length * .9)] };
};
const seeds = 1001, opponents = 5, mirrors = 1200;
const start = "2026-12-10T00:00:00.000Z";
const byType = Object.fromEntries(Object.keys(MANAGERS).map(key => [key, { clubs: [], scores: [], margins: [], wins: [], rosterKeys: new Set() }]));
const times = { initialization: [], day: [], parse: [] }, bytes = [], games = [], mirrorMargins = [], homeEffects = [], fatigueEffects = [], tacticEffects = [];
const membership = new Map(), distinct = new Set();
const folds = [new Map(), new Map()];
const duration = (metric, fn) => {
  const begin = performance.now();
  const result = fn();
  times[metric].push(performance.now() - begin);
  return result;
};
const run = (a, b, seed) => simulateMatch(a.participants, a.settings, seed, a.bonuses, undefined, b);
const delta = match => match.ownScore - match.opponentScore;
for (let i = 0; i < seeds; i++) {
  const clubId = clubs[i % clubs.length].id;
  membership.set(clubId, (membership.get(clubId) ?? 0) + 1);
  const seed = `sbl-world-3.6:${i}`;
  const career = duration("initialization", () => createCampaign(clubId, seed, start));
  assert.equal(career.world.clubs.length, 10);
  const serialized = JSON.stringify(career);
  bytes.push(Buffer.byteLength(serialized));
  const parsed = duration("parse", () => parseCampaign(serialized));
  assert.deepEqual(parsed, career);
  if (i % 101 === 0) assert.deepEqual(createCampaign(clubId, seed, start), career);
  const next = duration("day", () => processGameDay(career, career.calendar.day + 1));
  assert.equal(processGameDay(next, next.calendar.day), next);
  assert.ok(next.world.clubs.every((club, index) => club.contracts.length === career.world.clubs[index].contracts.length
    && club.budgetEur === career.world.clubs[index].budgetEur));
  if (i === 0) {
    for (const team of [career, ...career.world.clubs]) {
      const blank = { ...team, calendar: career.calendar, budgetEur: 750000, contracts: [], transactions: [] };
      const signed = signPlayer(blank, playerCatalog[0]);
      assert.throws(() => signPlayer(signed, playerCatalog[0]));
      assert.equal(signed.contracts[0].playerId, playerCatalog[0].id);
    }
  }
  for (const team of career.world.clubs) {
    const validation = validateTactics(team.tactics, team, playerCatalog);
    assert.ok(validation.valid && validation.totalMinutes === 200 && validation.slots.valid && team.confirmedMatchday.length === 12);
    const finance = financialSummary(team);
    assert.ok(finance.monthlyPayrollEUR <= 20000 && finance.uncommittedCashEUR >= 0);
    const key = team.contracts.map(player => player.playerId).sort().join(",");
    distinct.add(key);
    const bucket = byType[team.manager.archetype];
    bucket.rosterKeys.add(key);
    bucket.clubs.push({ ovr: average(team.contracts.map(player => player.instance.baseOVR)),
      cash: finance.cashEUR, fees: finance.totalSigningFeesEUR, wages: finance.committedWagesEUR, free: finance.uncommittedCashEUR });
  }
  const order = career.world.clubs.slice(i % 10).concat(career.world.clubs.slice(0, i % 10));
  for (let j = 0; j < opponents; j++) {
    const a = order[j], b = order[9 - j];
    const game = run(matchTeam(a, playerCatalog, false), matchTeam(b, playerCatalog, false), `${seed}:match:${j}`);
    const margin = delta(game);
    games.push({ points: (game.ownScore + game.opponentScore) / 2, margin: Math.abs(margin) });
    for (const [club, score, teamMargin] of [[a, game.ownScore, margin], [b, game.opponentScore, -margin]]) {
      const bucket = byType[club.manager.archetype];
      bucket.scores.push(score); bucket.margins.push(teamMargin); bucket.wins.push(Number(teamMargin > 0));
      const fold = folds[Number(i >= 501)], group = fold.get(club.manager.archetype) ?? [];
      group.push(Number(teamMargin > 0));
      fold.set(club.manager.archetype, group);
    }
  }
  if (i < 300) {
    const team = order[0], side = matchTeam(team, playerCatalog, false);
    const arena = { ...side, bonuses: { ...side.bonuses, home: true, homeShootingBonus: .03 } };
    const tired = matchTeam({ ...team, teamEnergy: 45, contracts: team.contracts.map(c => ({ ...c, fitness: 52 })) }, playerCatalog, false);
    const tactical = { ...side, settings: { ...side.settings, tempo: "fast", offense: "threes" } };
    for (let j = 0; j < mirrors / 300; j++) {
      const pair = `${seed}:mirror:${j}`;
      const neutral = run(side, side, pair);
      mirrorMargins.push(delta(neutral));
      if (j === 0) {
        homeEffects.push(delta(run(arena, side, pair)) - delta(neutral));
        fatigueEffects.push(delta(run(tired, side, pair)) - delta(neutral));
        const active = run(tactical, side, pair);
        const share = game => game.players.reduce(([th, fg], p) => [th + p.threeAttempted, fg + p.twoAttempted + p.threeAttempted], [0, 0]);
        const [th, fg] = share(neutral), [activeTh, activeFg] = share(active);
        tacticEffects.push(activeTh / activeFg - th / fg);
      }
    }
  }
}
function finishedSave() {
  let career = createCampaign("levice", "sbl-world-3.6:full", start);
  const team = career.world.clubs[0];
  for (const c of team.contracts) career = signPlayer(career, playerCatalog.find(p => p.id === c.playerId));
  career = { ...confirmMatchday(career, team.confirmedMatchday, playerCatalog), tactics: team.tactics };
  for (let i = 0; i < 20; i++) {
    career = advanceGameTime(career, "event");
    career = playNextMatch(career, nextScheduledMatch(career).fixtureId, playerCatalog);
  }
  const raw = JSON.stringify(career);
  assert.deepEqual(parseCampaign(raw), career);
  return Buffer.byteLength(raw);
}
const mirrorMean = average(mirrorMargins);
const mirrorWin = average(mirrorMargins.map(m => Number(m > 0)));
assert.ok(Math.abs(mirrorMean) < 1.3 && Math.abs(mirrorWin - .5) < .045, "Mirror design showed a side bias");
assert.ok(average(homeEffects) > 0 && average(fatigueEffects) < 0 && average(tacticEffects) > 0);
console.log(JSON.stringify({
  seeds, userClubs: Object.fromEntries(membership), aiTeams: seeds * 10, distinctRosters: distinct.size,
  aiGames: games.length, mirrorGames: mirrorMargins.length, pairedVariants: homeEffects.length + fatigueEffects.length + tacticEffects.length,
  scores: summary(games.map(game => game.points)), margins: summary(games.map(game => game.margin)),
  mirror: { meanMargin: mirrorMean, firstSideWin: mirrorWin }, effects: {
    arena3: summary(homeEffects), fatigue: summary(fatigueEffects), fastAndThrees: summary(tacticEffects),
  },
  folds: folds.map(fold => Object.fromEntries([...fold].map(([key, wins]) => [key, average(wins)]))),
  strategies: Object.fromEntries(Object.entries(byType).map(([key, info]) => [key, {
    teams: info.clubs.length, unique: info.rosterKeys.size, games: info.wins.length, win: average(info.wins),
    score: average(info.scores), margin: average(info.margins),
    ...Object.fromEntries(["ovr", "cash", "fees", "wages", "free"].map(metric => [metric, summary(info.clubs.map(club => club[metric]))])),
  }])),
  timingMs: Object.fromEntries(Object.entries(times).map(([key, values]) => [key, summary(values)])),
  initialBytes: summary(bytes), completedBytes: finishedSave(),
}, null, 2));
