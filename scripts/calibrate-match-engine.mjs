import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { buildRoster, strategies } from "./audit-economy-balance.mjs";

const load = createRequire(import.meta.url);
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { ratePlayer } = load("../src/lib/players/ratings.ts");
const { matchPlayerAttributes } = load("../src/lib/players/match-attributes.ts");
const { simulateMatch: baseline } = load("./reference/match-engine-0.2.ts");
const { simulateMatch: candidate } = load("../src/lib/simulation/engine.ts");
const { seededRandom } = load("../src/lib/simulation/random.ts");
const { createBaseCampaign: createCampaign } = load("../src/lib/career-state.ts");
const { clubs } = load("../src/data/clubs.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");
const { recommendStarters, automaticRotation, validateTactics, emptyTactics } = load("../src/lib/tactics.ts");
const { validMatchEvents } = load("../src/lib/simulation/events.ts");
const { ATTRIBUTE_KEYS } = load("../src/lib/players/types.ts");

const sample = JSON.parse(readFileSync(new URL("./reference/sbl-boxscores-2026-12-10.json", import.meta.url)));
const split = process.argv[2] ?? "validation";
assert.ok(["calibration", "validation"].includes(split), "Use calibration or validation");
const prefix = `sbl:3.4:${split}`;
const seeds = split === "calibration" ? 100 : 600;
const swapContexts = split === "calibration" ? 7 : 20;
const current = playerCatalog.map(player => ({ ...player, attributes: matchPlayerAttributes(player, player.performance) }));
const legacy = playerCatalog.map(player => ({ ...player, attributes: ratePlayer(player).attributes }));
const lookup = new Map(legacy.map(player => [player.id, player]));
const sum = values => values.reduce((total, x) => total + x, 0);
const mean = values => sum(values) / values.length;
const commitment = p => p.marketValueEUR + p.monthlyWageEUR * p.contractMonths;
const metrics = ["points", "possessions", "twoPct", "threePct", "freePct", "threeShare", "assists", "rebounds",
  "offRebounds", "defRebounds", "turnovers", "steals", "blocks", "topScorer", "topRebounder", "topPasser"];
const read = (o, keys) => Object.fromEntries(keys.map(key => [key, o[key]]));
const toLegacy = rotation => rotation.map(p => ({ ...p, player: lookup.get(p.player.id) }));
const describe = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return [mean(sorted), sorted[Math.floor((sorted.length - 1) * .1)], sorted[Math.floor((sorted.length - 1) * .5)],
    sorted[Math.floor((sorted.length - 1) * .9)]];
};
const corr = (xs, ys) => {
  const x = mean(xs), y = mean(ys);
  const a = xs.map(v => v - x), b = ys.map(v => v - y);
  return sum(a.map((v, i) => v * b[i])) / Math.sqrt(sum(a.map(v => v * v)) * sum(b.map(v => v * v)));
};
const statistics = data => Object.fromEntries(metrics.flatMap(key => {
  const values = data.map(row => row[key]).filter(Number.isFinite);
  return values.length ? [[key, describe(values)]] : [];
}));
const defaults = emptyTactics().settings;

function game(engine, rotation, settings, seed) {
  let telemetry;
  const result = engine === "before" ? baseline(toLegacy(rotation), settings, seed)
    : candidate(rotation, settings, seed, undefined, box => { telemetry = box.own; });
  assert.ok(validMatchEvents(result));
  assert.equal(sum(result.players.map(p => p.points)), result.ownScore);
  assert.equal(result.ownScore === result.opponentScore, false);
  const { players } = result;
  const total = key => sum(players.map(p => p[key]));
  return {
    duration: result.duration, win: Number(result.ownScore > result.opponentScore), margin: result.ownScore - result.opponentScore,
    points: result.ownScore, possessions: telemetry?.possessions ?? result.events.filter(e => e.side === "own" && e.kind !== "decider").length,
    twoPct: total("twoMade") / total("twoAttempted"), threePct: total("threeMade") / total("threeAttempted"),
    freePct: total("freeMade") / total("freeAttempted"), threeShare: total("threeAttempted") / (total("threeAttempted") + total("twoAttempted")),
    ...Object.fromEntries(["assists", "rebounds", "turnovers", "steals", "blocks"].map(key => [key, total(key)])),
    ...read(telemetry ?? {}, ["offRebounds", "defRebounds"]),
    topScorer: Math.max(...players.map(p => p.points)), topRebounder: Math.max(...players.map(p => p.rebounds)),
    topPasser: Math.max(...players.map(p => p.assists)),
    individuals: players.map(p => [p.minutes, p.points, p.rebounds, p.assists, p.turnovers]),
  };
}

function draft(catalog, seed, policy, trial) {
  const order = seededRandom(seed);
  const ranking = catalog.map(player => ({ player, score: policy(player, order()) }))
    .sort((a, b) => b.score - a.score || a.player.id.localeCompare(b.player.id)).map(row => row.player);
  const cheapest = [...catalog].sort((a, b) => commitment(a) - commitment(b) || a.id.localeCompare(b.id));
  const clubId = clubs[trial % clubs.length].id;
  const career = { ...createCampaign(clubId), careerId: `${prefix}:draft:${trial}`, startedAt: "2026-12-10T12:00:00.000Z" };
  const signed = buildRoster(career, ranking, catalog, cheapest);
  assert.ok(signed.career);
  const ids = signed.career.confirmedMatchday;
  const energy = Object.fromEntries(ids.map(id => [id, 90]));
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, catalog, energy);
  plan.rotation = automaticRotation(plan.starters, ids, "balanced", energy);
  const valid = validateTactics(plan, signed.career, catalog);
  assert.ok(valid.valid);
  const players = new Map(current.map(player => [player.id, player]));
  return { rotation: Object.entries(valid.playerMinutes).filter(([, minutes]) => minutes)
    .map(([id, minutes]) => ({ player: players.get(id), minutes, energy: energy[id] })),
    cost: sum(signed.players.map(commitment)), preferred: signed.preferred };
}

const purchase = { before: [], after: [], fixedAfter: [] };
for (const [strategy, policy] of Object.entries(strategies)) {
  for (let trial = 0; trial < seeds; trial++) {
    const draftSeed = `${prefix}:draft:${trial}`, matchSeed = `${prefix}:match:${trial}`;
    const before = draft(legacy, draftSeed, policy, trial);
    // The attribution-based policy also sees the new attribute data after deployment.
    const after = strategy === "attributes" ? draft(current, draftSeed, policy, trial) : before;
    for (const [label, selected] of [["before", before], ["after", after], ["fixedAfter", before]]) {
      const row = game(label, selected.rotation, defaults, matchSeed);
      purchase[label].push({ ...row, strategy, cost: selected.cost, preferred: selected.preferred,
        ovr: sum(selected.rotation.map(p => p.minutes * p.player.overallRating)) / 200 });
    }
  }
}

function purchaseSummary(rows) {
  return {
    games: rows.length, correlation: corr(rows.map(x => x.ovr), rows.map(x => x.margin)),
    regulation: statistics(rows.filter(row => row.duration === 40)),
    scoreNet: describe(rows.map(row => row.margin)),
    overtime: mean(rows.map(row => Number(row.duration > 40))),
    strategies: Object.fromEntries(Object.keys(strategies).map(key => {
      const selected = rows.filter(row => row.strategy === key);
      return [key, Object.fromEntries(["ovr", "margin", "win", "cost", "preferred"].map(k => [k, mean(selected.map(row => row[k]))]))];
    })),
    individual: individualSummary(rows.filter(row => row.duration === 40).flatMap(row => row.individuals)),
  };
}

function individualSummary(rows) {
  // Common regulation rotation bands. Compare starters separately from short bench stints.
  const bands = [[5, 10], [26, 34]];
  return Object.fromEntries(bands.map(([from, to]) => {
    const eligible = rows.filter(row => row[0] >= from && row[0] <= to);
    return [`${from}–${to}`, { count: eligible.length, points: describe(eligible.map(row => row[1])),
      rebounds: describe(eligible.map(row => row[2])), assists: describe(eligible.map(row => row[3])),
      turnovers: describe(eligible.map(row => row[4])) }];
  }));
}

function benchmark(year) {
  const games = sample.games.filter(row => row.url.includes(year));
  const regulation = games.filter(game => game.teams[0][0] === 40);
  const complete = game => game.teams.every(team => team[8] + team[9] > 0 && team[13] > 0);
  const lines = regulation.flatMap(game => game.teams.map((team, index) => ({
    topScorer: game.leaders[index]?.[0], topRebounder: complete(game) ? game.leaders[index]?.[1] : null,
    topPasser: game.leaders[index]?.[2],
    points: team[7], possessions: complete(game) ? team[2] + team[4] + .44 * team[6] - team[8] + team[13] : null,
    twoPct: team[1] / team[2], threePct: team[3] / team[4], freePct: team[5] / team[6],
    threeShare: team[4] / (team[2] + team[4]), rebounds: complete(game) ? team[8] + team[9] : null, offRebounds: complete(game) ? team[8] : null,
    defRebounds: complete(game) ? team[9] : null, steals: complete(game) ? team[10] : null, assists: team[11], blocks: team[12], turnovers: complete(game) ? team[13] : null,
  })));
  return { games: games.length, completeRegulationGames: regulation.filter(complete).length, regulation: statistics(lines), scoreNet: describe(games.flatMap(game =>
    [game.teams[0][7] - game.teams[1][7], game.teams[1][7] - game.teams[0][7]])),
    overtime: mean(games.map(game => Number(game.teams[0][0] > 40))),
    individual: individualSummary(regulation.filter(complete).flatMap(game => game.players)) };
}

// Fix nine backgrounds per context. Every comparison within a context changes exactly one 24-minute slot.
const swapRows = { before: [], after: [] };
const high = [...current].sort((a, b) => b.overallRating - a.overallRating).slice(0, 25);
const low = [...current].sort((a, b) => a.overallRating - b.overallRating).slice(0, 25);
const highIds = new Set(high.map(player => player.id)), lowIds = new Set(low.map(player => player.id));
const backgrounds = [];
for (let context = 0; context < swapContexts; context++) {
  const random = seededRandom(`${prefix}:swap-lineup:${context}`);
  const background = current.map(player => ({ player, n: random() })).sort((a, b) => a.n - b.n).slice(0, 9)
    .map(({ player }, index) => ({ player, minutes: index < 5 ? 20 : 19, energy: 90 }));
  backgrounds.push(background);
  const matchSeed = `${prefix}:swap-game:${context}`;
  for (const player of current) {
    if (background.some(p => p.player.id === player.id)) continue;
    const rotation = [{ player, minutes: 24, energy: 90 }, ...background];
    for (const key of ["before", "after"]) {
      const row = game(key, rotation, defaults, matchSeed);
      swapRows[key].push({ id: player.id, context, ovr: player.overallRating, margin: row.margin, win: row.win });
    }
  }
}
function swapSummary(rows) {
  const centered = [];
  const contrasts = [];
  for (let context = 0; context < swapContexts; context++) {
    const group = rows.filter(row => row.context === context);
    const center = mean(group.map(row => row.margin));
    centered.push(...group.map(row => ({ id: row.id, impact: row.margin - center })));
    const strong = group.filter(row => highIds.has(row.id)), weak = group.filter(row => lowIds.has(row.id));
    contrasts.push(Object.fromEntries(["margin", "win"].map(k =>
      [k, mean(strong.map(row => row[k])) - mean(weak.map(row => row[k]))])));
  }
  const impactByPlayer = current.map(player => mean(centered.filter(row => row.id === player.id).map(row => row.impact)));
  const paired = Object.fromEntries(["margin", "win"].map(k => {
    const values = contrasts.map(row => row[k]), average = mean(values);
    const error = 2.1 * Math.sqrt(sum(values.map(value => (value - average) ** 2)) / (values.length * (values.length - 1)));
    return [k, [average, average - error, average + error]];
  }));
  return { games: rows.length, correlation: corr(current.map(p => p.overallRating), impactByPlayer),
    highOVR: mean(high.map(p => p.overallRating)), lowOVR: mean(low.map(p => p.overallRating)), paired };
}

const keys = ATTRIBUTE_KEYS.filter(key => key !== "potential");
const diagnostic = catalog => ({
  correlation: corr(catalog.map(p => p.overallRating), catalog.map(p => mean(keys.map(key => p.attributes[key].value)))),
  attributeDistribution: Object.fromEntries(keys.map(key => [key, describe(catalog.map(p => p.attributes[key].value))])),
  estimates: Object.fromEntries(keys.map(key => [key, catalog.filter(p => p.attributes[key].basis === "estimate").length])),
  meanSpecializationRange: mean(catalog.map(p => {
    const values = keys.map(key => p.attributes[key].value);
    return Math.max(...values) - Math.min(...values);
  })),
});

// Controlled engine response to an isolated +10 attribute increase across the same roster.
const sensitivitySeeds = split === "calibration" ? 0 : 240;
const sensitivity = Object.fromEntries(keys.map(key => [key, []]));
for (let i = 0; i < sensitivitySeeds; i++) {
  const background = backgrounds[i % swapContexts];
  const player = current.find(p => p.overallRating >= 69 && !background.some(row => row.player.id === p.id));
  const rotation = [{ player, minutes: 24, energy: 90 }, ...background];
  const seed = `${prefix}:sensitivity:${i}`;
  const anchor = game("after", rotation, defaults, seed);
  for (const key of keys) {
    const improved = rotation.map(p => ({ ...p, player: { ...p.player, attributes: {
      ...p.player.attributes, [key]: { ...p.player.attributes[key], value: Math.min(99, p.player.attributes[key].value + 10) },
    } } }));
    const result = game("after", improved, defaults, seed);
    sensitivity[key].push(result.margin - anchor.margin);
  }
}

const robustness = { games: 0 };
if (split === "validation") {
  const cases = { normal: [], tired: [], fast: [], threes: [], high: [] };
  for (let trial = 0; trial < 240; trial++) {
    const { rotation } = draft(current, `${prefix}:robustness:draft:${trial}`, strategies.balanced, trial);
    const seed = `${prefix}:robustness:game:${trial}`;
    cases.normal.push(game("after", rotation, defaults, seed));
    cases.tired.push(game("after", rotation.map(p => ({ ...p, energy: 55 })), defaults, seed));
    cases.fast.push(game("after", rotation, { ...defaults, tempo: "fast" }, seed));
    cases.threes.push(game("after", rotation, { ...defaults, offense: "threes" }, seed));
    cases.high.push(game("after", rotation, { ...defaults, intensity: "high" }, seed));
  }
  robustness.games = Object.keys(cases).length * 240;
  robustness.deltas = Object.fromEntries(Object.entries(cases).filter(([key]) => key !== "normal").map(([key, rows]) =>
    [key, Object.fromEntries(["margin", "possessions", "threeShare"].map(k =>
      [k, mean(rows.map((row, i) => row[k] - cases.normal[i][k]))]))]));
}
const sbl = { prior: benchmark("/11613/"), holdout: benchmark("/11641/") };
const purchases = Object.fromEntries(Object.entries(purchase).map(([key, rows]) => [key, purchaseSummary(rows)]));
const swaps = Object.fromEntries(Object.entries(swapRows).map(([key, rows]) => [key, swapSummary(rows)]));
const gates = {};
if (split === "validation") {
  const old = purchases.before, next = purchases.fixedAfter;
  const localTarget = sbl.holdout.regulation;
  gates.rotationCorrelation = next.correlation >= old.correlation + .15;
  gates.swaps = swaps.after.correlation >= swaps.before.correlation + .15 && swaps.after.paired.margin[1] > 0;
  gates.upsets = Object.values(purchases.after.strategies).every(strategy => strategy.win > .01 && strategy.win < .99);
  gates.score = Math.abs(next.regulation.points[0] - localTarget.points[0]) <= 5;
  gates.pace = Math.abs(next.regulation.possessions[0] - localTarget.possessions[0]) <= 5;
  gates.shooting = ["twoPct", "threePct", "freePct"].every(key => Math.abs(next.regulation[key][0] - localTarget[key][0]) <= .05);
  gates.counting = ["rebounds", "assists", "turnovers"].every(key => Math.abs(next.regulation[key][0] - localTarget[key][0]) <= 4);
  gates.specialization = diagnostic(current).meanSpecializationRange >= 16;
  gates.tacticsAndEnergy = robustness.deltas.fast.possessions > 4 && robustness.deltas.threes.threeShare > .06
    && robustness.deltas.tired.margin < -4;
}

console.log(JSON.stringify({
  split, seeds, swapContexts, players: current.length,
  attributeSensitivity: sensitivitySeeds ? Object.fromEntries(keys.map(key => [key, describe(sensitivity[key])])) : null,
  sensitivityGames: sensitivitySeeds * (keys.length + 1),
  sbl, robustness, gates,
  diagnostics: { before: diagnostic(legacy), after: diagnostic(current) },
  purchases, swaps,
  attributeKeys: keys,
  playerAudit: current.map(p => ({ id: p.id, ovr: p.overallRating, confidence: p.confidence, status: gameForeignStatus(p),
    before: keys.map(key => lookup.get(p.id).attributes[key].value), after: keys.map(key => p.attributes[key].value) })),
}, null, 2));
if (Object.values(gates).some(value => !value)) process.exitCode = 1;
