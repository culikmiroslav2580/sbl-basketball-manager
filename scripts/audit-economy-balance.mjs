import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

// Use the same TypeScript loader as the domain tests. No browser or storage access.
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(
  readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } },
).outputText, filename);

const { playerCatalog: currentCatalog, PLAYER_CATALOG_VERSION } = load("../src/data/players/catalog.ts");
const { ratePlayer } = load("../src/lib/players/ratings.ts");
const playerCatalog = currentCatalog.map(player => ({ ...player, attributes: ratePlayer(player).attributes }));
const { clubs } = load("../src/data/clubs.ts");
const { createBaseCampaign: createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { settleNewMatch } = load("../src/lib/club-economy.ts");
const { confirmMatchday, signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { bandQuote, monthlyFromWeekly, PLAYER_PRICE_CONFIG } = load("../src/lib/players/pricing.ts");
const { gameForeignStatus, MATCHDAY_RULES } = load("../src/lib/players/roster.ts");
const { automaticRotation, emptyTactics, recommendStarters, validateTactics } = load("../src/lib/tactics.ts");
const { MATCH_ENGINE_VERSION, seededRandom, simulateMatch } = load("./reference/match-engine-0.2.ts");
const { fixtureFor } = load("../src/lib/simulation/fixtures.ts");

const seedCount = 320;
const seedPrefix = "sbl-economy-3.3";
const signedAt = "2026-12-10T12:00:00.000Z";
const multipliers = [0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50];
const rosterSize = 12;
const slotLimit = MATCHDAY_RULES.maximumForeignPlayers;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const mean = (values) => values.length ? sum(values) / values.length : null;
const slot = (player) => Number(gameForeignStatus(player) !== "domestic");
const commitment = (player) => player.marketValueEUR + player.monthlyWageEUR * player.contractMonths;
const attributes = [
  "twoPointShooting", "threePointShooting", "freeThrows", "passing", "ballHandling",
  "rebounding", "perimeterDefense", "interiorDefense", "blocking", "speed", "stamina", "teamwork", "basketballIQ",
];
// Simple diagnostic proxy. The game itself runs the actual possession engine below.
const engineProxy = (player) => mean(attributes.map((key) => player.attributes[key].value));
export const strategies = {
  star: (player, noise) => player.overallRating + noise * 12,
  balanced: (player, noise) => player.overallRating - commitment(player) / 5500 + noise * 9,
  cheap: (player, noise) => -commitment(player) / 1000 + noise * 8,
  random: (_player, noise) => noise,
  attributes: (player, noise) => engineProxy(player) - commitment(player) / 10000 + noise * 6,
};

function quantiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return Object.fromEntries([0, 5, 25, 50, 75, 95, 100].map((p) => {
    const index = p * (sorted.length - 1) / 100;
    const lower = Math.floor(index);
    return [p, sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower)];
  }));
}

function correlation(xs, ys) {
  const x = mean(xs), y = mean(ys);
  const covariance = sum(xs.map((value, i) => (value - x) * (ys[i] - y)));
  const scale = Math.sqrt(sum(xs.map((value) => (value - x) ** 2)) * sum(ys.map((value) => (value - y) ** 2)));
  return scale ? covariance / scale : null;
}

function quoteCatalog(multiplier) {
  return playerCatalog.filter((player) => player.isActive !== false && player.injuryStatus !== "injured").map((player) => {
    const quote = bandQuote(player.overallRating, player.captain?.selected, multiplier);
    const priced = {
      ...player,
      marketValueEUR: quote.transferValue,
      weeklyWage: quote.weeklyWage,
      monthlyWageEUR: monthlyFromWeekly(quote.weeklyWage),
    };
    if (multiplier === PLAYER_PRICE_CONFIG.multiplier) {
      assert.equal(priced.marketValueEUR, player.marketValueEUR);
      assert.equal(priced.monthlyWageEUR, player.monthlyWageEUR);
      assert.equal(priced.weeklyWage, player.weeklyWage);
    }
    return priced;
  });
}

function contractualTotals(players) {
  return {
    fees: sum(players.map((player) => player.marketValueEUR)),
    payroll: sum(players.map((player) => player.monthlyWageEUR)),
    wages: sum(players.map((player) => player.monthlyWageEUR * player.contractMonths)),
  };
}

function preferredRoster(ranking) {
  const roster = [];
  let slots = 0;
  for (const player of ranking) {
    if (slots + slot(player) > slotLimit) continue;
    roster.push(player);
    slots += slot(player);
    if (roster.length === rosterSize) break;
  }
  return roster;
}

function signRoster(base, players, catalog) {
  if (players.length !== rosterSize) return { reason: "shortRoster" };
  let career = base;
  for (const player of players) {
    const assessment = signingAssessment(career, player);
    if (!assessment.allowed) {
      const current = financialSummary(career);
      return {
        reason: assessment.payrollAfterEUR > current.monthlyWageCapacityEUR ? "wageCap" : "cashOrReserve",
      };
    }
    career = signPlayer(career, player, signedAt);
  }
  career = confirmMatchday(career, players.map((player) => player.id), catalog);
  const finance = financialSummary(career);
  assert.ok(finance.uncommittedCashEUR >= 0);
  assert.ok(finance.monthlyPayrollEUR <= finance.monthlyWageCapacityEUR);
  assert.equal(career.confirmedMatchday.length, rosterSize);
  assert.ok(sum(players.map(slot)) <= slotLimit);
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  return { career, finance };
}

export function buildRoster(base, ranking, catalog, cheapest) {
  const preferred = preferredRoster(ranking);
  const preferredResult = signRoster(base, preferred, catalog);
  if (preferredResult.career) return { ...preferredResult, players: preferred, preferred: true };

  // Greedy repair with a cheap feasible completion check before each commitment.
  // This is a strategy heuristic, not a proof of globally optimal OVR.
  let career = base, slots = 0;
  const players = [], used = new Set();
  for (const player of ranking) {
    const nextSlots = slots + slot(player);
    if (nextSlots > slotLimit || !signingAssessment(career, player).allowed) continue;
    const next = signPlayer(career, player, signedAt);
    const room = financialSummary(next);
    let remainingSlots = slotLimit - nextSlots;
    const completion = [];
    const need = rosterSize - players.length - 1;
    for (const candidate of cheapest) {
      if (completion.length === need) break;
      if (candidate.id === player.id || used.has(candidate.id) || slot(candidate) > remainingSlots) continue;
      completion.push(candidate);
      remainingSlots -= slot(candidate);
    }
    const totals = contractualTotals(completion);
    if (completion.length !== need || totals.fees + totals.wages > room.uncommittedCashEUR
      || totals.payroll + room.monthlyPayrollEUR > room.monthlyWageCapacityEUR) continue;
    players.push(player);
    used.add(player.id);
    slots = nextSlots;
    career = next;
    if (players.length === rosterSize) break;
  }
  return { ...signRoster(base, players, catalog), players, preferred: false, initialBlock: preferredResult.reason };
}

function matchMetrics(career, players, catalog, seed) {
  const ids = career.confirmedMatchday;
  const energy = Object.fromEntries(career.contracts.map((contract) => [contract.playerId, contract.fitness]));
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, catalog, energy);
  plan.rotation = automaticRotation(plan.starters, ids, "balanced", energy);
  const validation = validateTactics(plan, career, catalog);
  assert.ok(validation.valid, validation.errors.join("; "));
  const playersById = new Map(players.map((player) => [player.id, player]));
  const rotation = Object.entries(validation.playerMinutes).filter(([, minutes]) => minutes > 0)
    .map(([id, minutes]) => ({ player: playersById.get(id), minutes, energy: energy[id] }));
  const result = simulateMatch(rotation, plan.settings, seed);
  return {
    win: Number(result.ownScore > result.opponentScore),
    margin: result.ownScore - result.opponentScore,
    rotationOVR: sum(rotation.map(({ player, minutes }) => player.overallRating * minutes)) / 200,
  };
}

function recap(rows) {
  const legal = rows.filter((row) => row.finance);
  return {
    trials: rows.length, legal: legal.length,
    preferred: rows.filter((row) => row.preferred).length,
    wageCapBlocks: rows.filter((row) => row.initialBlock === "wageCap").length,
    reserveBlocks: rows.filter((row) => row.initialBlock === "cashOrReserve").length,
    distinctLegal: new Set(legal.map((row) => row.rosterKey)).size,
    ...Object.fromEntries(["ovr", "fees", "wages", "payroll", "operatingReserve", "freeCash", "slots"].map(
      (key) => [key, mean(legal.map((row) => row[key]))],
    )),
    freeCashP05: legal.length ? quantiles(legal.map((row) => row.freeCash))[5] : null,
    rotationOVR: mean(legal.flatMap((row) => row.match ? [row.match.rotationOVR] : [])),
    winRate: mean(legal.flatMap((row) => row.match ? [row.match.win] : [])),
    margin: mean(legal.flatMap((row) => row.match ? [row.match.margin] : [])),
  };
}

function run(multiplier, budget = 750000) {
  const catalog = quoteCatalog(multiplier);
  const cheapest = [...catalog].sort((a, b) => commitment(a) - commitment(b) || a.id.localeCompare(b.id));
  const bases = clubs.map((club) => {
    const campaign = createCampaign(club.id);
    assert.equal(campaign.initialBudgetEur, 750000);
    return { ...campaign, careerId: `${seedPrefix}:${club.id}`, startedAt: signedAt, budgetEur: budget, initialBudgetEur: budget };
  });
  const primary = multiplier === PLAYER_PRICE_CONFIG.multiplier && budget === 750000;
  const rows = [];
  const legalSquadsByClub = {};
  for (const [strategy, rank] of Object.entries(strategies)) {
    for (let trial = 0; trial < seedCount; trial++) {
      const random = seededRandom(`${seedPrefix}:draft:${trial}`);
      const ranking = catalog.map((player) => ({ player, score: rank(player, random()) }))
        .sort((a, b) => b.score - a.score || a.player.id.localeCompare(b.player.id)).map(({ player }) => player);
      const base = bases[trial % bases.length];
      const result = buildRoster(base, ranking, catalog, cheapest);
      const { players, finance } = result;
      const row = { strategy, trial, finance, preferred: result.preferred, initialBlock: result.initialBlock };
      if (finance) {
        Object.assign(row, {
          rosterKey: players.map((p) => p.id).sort().join(","),
          ovr: mean(players.map((player) => player.overallRating)),
          fees: finance.totalSigningFeesEUR, payroll: finance.monthlyPayrollEUR,
          wages: finance.committedWagesEUR, operatingReserve: finance.operatingReserveEUR,
          freeCash: finance.uncommittedCashEUR, slots: sum(players.map(slot)),
        });
        row.match = matchMetrics(result.career, players, catalog, `${seedPrefix}:game:${trial}`);
      }
      rows.push(row);
      const count = legalSquadsByClub[base.clubId] ?? { attempts: 0, legal: 0 };
      count.attempts++;
      if (finance) count.legal++;
      legalSquadsByClub[base.clubId] = count;
    }
  }
  // Controlled same-roster comparison removes the difference in seeds between clubs.
  const referencePlayers = preferredRoster(cheapest);
  const referenceByClub = bases.map((base) => {
    const { finance } = signRoster(base, referencePlayers, catalog);
    return { clubId: base.clubId, finance: finance ?? null, ...legalSquadsByClub[base.clubId] };
  });
  const distinctLegal = new Set(rows.filter((row) => row.finance).map((row) => row.rosterKey)).size;
  if (primary) {
    assert.ok(distinctLegal >= 1000, `Only ${distinctLegal} distinct baseline rosters`);
    assert.ok(referenceByClub.every((row) => row.finance), "A club cannot field the reference roster");
    assert.ok(referenceByClub.every((row) => JSON.stringify(row.finance) === JSON.stringify(referenceByClub[0].finance)));
  }

  const played = rows.filter((row) => row.match);
  const attributeMatches = new Map(played.filter((row) => row.strategy === "attributes").map((row) => [row.trial, row.match]));
  const pairedAgainstStar = played.filter((row) => row.strategy === "star" && attributeMatches.has(row.trial))
    .map((row) => ({ win: attributeMatches.get(row.trial).win - row.match.win, margin: attributeMatches.get(row.trial).margin - row.match.margin }));
  const meanAndInterval = (key) => {
    const differences = pairedAgainstStar.map((row) => row[key]);
    if (differences.length < 2) return null;
    const average = mean(differences);
    const halfWidth = 1.96 * Math.sqrt(sum(differences.map((value) => (value - average) ** 2))
      / (differences.length * (differences.length - 1)));
    return { mean: average, low: average - halfWidth, high: average + halfWidth };
  };
  return {
    multiplier, budget, total: recap(rows), distinctLegal, referenceByClub,
    strategies: Object.fromEntries(Object.keys(strategies).map((strategy) => [strategy, recap(rows.filter((row) => row.strategy === strategy))])),
    gameCorrelation: correlation(played.map((row) => row.match.rotationOVR), played.map((row) => row.match.margin)),
    attributesVsStar: { pairs: pairedAgainstStar.length, win: meanAndInterval("win"), margin: meanAndInterval("margin") },
  };
}

function tournamentBracket(wins, clubId) {
  // Synthetic results exercise the production ledger without touching any save.
  let career = createCampaign(clubId);
  const results = [];
  for (let round = 1; round <= 20; round++) {
    const result = {
      ...fixtureFor(career, round), playedAt: Date.parse(signedAt) + round * 3600000,
      ownScore: round <= wins ? 80 : 65, opponentScore: 75,
    };
    const settled = settleNewMatch(career, result);
    results.push(result);
    career = { ...career, ...settled, simulation: { results } };
  }
  assert.throws(() => settleNewMatch(career, results.at(-1)), /poradie/);
  const finance = financialSummary(career);
  const net = career.budgetEur - career.initialBudgetEur;
  assert.equal(net, finance.matchRevenueEUR - finance.matchCostsEUR + finance.placementRevenueEUR);
  return {
    wins, rank: career.economy.placement.rank, gross: finance.matchRevenueEUR,
    matchCosts: finance.matchCostsEUR, award: finance.placementRevenueEUR, net,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataset = playerCatalog;
  assert.equal(dataset.length, 146);
  assert.equal(clubs.length, 11);
  const pricedPlayers = dataset.map((player) => ({
    id: player.id, name: player.fullName, club: player.realWorldClubId,
    fees: player.marketValueEUR, wages: player.monthlyWageEUR * player.contractMonths,
    total: commitment(player), proxy: engineProxy(player), ovr: player.overallRating,
    provisional: player.performance.provisional, captain: !!player.captain?.selected,
  }));
  const runs = multipliers.map((multiplier) => run(multiplier));
  const budgetScenarios = [675000, 700000, 800000].map((budget) => run(0.25, budget));
  const prices = {
    fees: quantiles(dataset.map((player) => player.marketValueEUR)),
    weekly: quantiles(dataset.map((player) => player.weeklyWage)),
    monthly: quantiles(dataset.map((player) => player.monthlyWageEUR)),
    ovr: quantiles(dataset.map((player) => player.overallRating)),
  };
  const output = {
    catalogVersion: PLAYER_CATALOG_VERSION, engineVersion: MATCH_ENGINE_VERSION, seedPrefix, seedCount,
    prices, histogram: Object.fromEntries(Array.from({ length: prices.ovr[100] - prices.ovr[0] + 1 }, (_, index) => {
      const ovr = prices.ovr[0] + index;
      return [ovr, pricedPlayers.filter((player) => player.ovr === ovr).length];
    })),
    provisional: pricedPlayers.filter((player) => player.provisional).length,
    missingStats: dataset.filter((player) => !player.statsSeason).length,
    ovrProxyCorrelation: correlation(pricedPlayers.map((p) => p.ovr), pricedPlayers.map((p) => p.proxy)),
    clubs: clubs.map((club) => {
      const players = dataset.filter((player) => player.realWorldClubId === club.id);
      return {
        id: club.id, name: club.name, count: players.length, domestic: players.filter((player) => !slot(player)).length,
        ovr: mean(players.map((player) => player.overallRating)),
        fees: mean(players.map((player) => player.marketValueEUR)),
        weekly: mean(players.map((player) => player.weeklyWage)),
        provisional: players.filter((player) => player.performance.provisional).length,
      };
    }),
    players: pricedPlayers,
    runs, budgetScenarios,
    tournament: clubs.map((club) => ({
      clubId: club.id, scenarios: [0, 10, 20].map((wins) => tournamentBracket(wins, club.id)),
    })),
  };
  console.log(JSON.stringify(output, null, 2));
}
