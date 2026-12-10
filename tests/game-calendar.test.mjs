import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(
  readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }
).outputText, filename);

const { createBaseCampaign: createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime, advanceTarget, processGameDay } = load("../src/lib/daily-events.ts");
const { gameDate, monthGrid, shiftMonth, nextScheduledMatch, preseasonDays } = load("../src/lib/game-calendar.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { emptyTactics, automaticRotation, recommendStarters, saveTactics } = load("../src/lib/tactics.ts");
const { signPlayer, confirmMatchday, repairMatchday } = load("../src/lib/players/campaign-actions.ts");
const { matchReadiness, playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { purchaseUpgrade } = load("../src/lib/club-development.ts");

function preparedCareer() {
  let career = createCampaign("levice", "sbl-calendar-regression", "2026-09-24T00:00:00.000Z");
  const players = playerCatalog.slice(0, 7);
  for (const player of players) career = signPlayer(career, player);
  const ids = players.map(player => player.id);
  career = confirmMatchday(career, ids, playerCatalog);
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, playerCatalog, {});
  plan.rotation = automaticRotation(plan.starters, ids);
  return saveTactics(career, plan, playerCatalog);
}

test("new careers store the configured Wednesday/Saturday series and stable IDs", () => {
  const career = createCampaign("levice");
  assert.equal(gameDate(career.calendar.day), "2026-09-24");
  assert.equal(gameDate(career.calendar.matchDays[0]), "2026-09-26");
  assert.equal(gameDate(career.calendar.matchDays[1]), "2026-09-30");
  assert.equal(career.calendar.matchDays.length, 20);
  assert.equal(nextScheduledMatch(career).fixtureId, "friendly:2026/27:levice:1");
  assert.equal(gameDate(preseasonDays([1, 4])[0]), "2026-09-24");
  assert.throws(() => preseasonDays([1, 2]), /tri herné dni/);
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
});

test("processing a day twice grants energy once and a jump stops on the mandatory day", () => {
  const career = purchaseUpgrade(preparedCareer(), "arena", 0);
  const first = processGameDay(career, career.calendar.day + 1);
  assert.equal(first.calendar.teamEnergy, 94);
  assert.equal(first.contracts[0].fitness, 99);
  assert.equal(processGameDay(first, first.calendar.day), first);
  assert.throws(() => processGameDay(career, career.calendar.day + 2), /postupne/);
  const jumped = advanceGameTime(career, "event");
  const sequential = advanceGameTime(advanceGameTime(career, "day"), "day");
  assert.deepEqual(jumped, { ...sequential, revision: jumped.revision });
  assert.equal(jumped.revision, career.revision + 1);
  assert.equal(advanceTarget(jumped, "event"), null);
  assert.throws(() => processGameDay(jumped, jumped.calendar.day + 1), /povinný zápas/);
  assert.throws(() => advanceGameTime(jumped, "day"), /povinný zápas/);
  assert.equal(parseCampaign(JSON.stringify({ ...jumped, calendar: { ...jumped.calendar, day: jumped.calendar.day + 1 } })), null);
});

test("all legacy objects survive migration with historical wall-clock timestamps", () => {
  let career = advanceGameTime(preparedCareer(), "event");
  career = playNextMatch(career, nextScheduledMatch(career).fixtureId, playerCatalog);
  career = purchaseUpgrade(career, "recovery", 0);
  const { calendar, ...old } = structuredClone(career);
  const historical = Date.UTC(2030, 0, 15, 12);
  Object.assign(old.simulation.results[0], { playedAt: historical, availableAt: historical + 1800000 });
  Object.assign(old.simulation, { energyUpdatedAt: historical, nextMatchAt: historical + 1800000 });
  old.playerMarket.rounds[0].updatedAt = historical;
  old.economy.settlements[0].settledAt = historical;
  old.development.purchases[0].purchasedAt = historical + 1;
  delete old.development.purchases[0].gameDay;
  old.condition.updatedAt = historical + 1;
  const migrated = parseCampaign(JSON.stringify(old));
  assert.deepEqual(migrated, { ...old, calendar });
  let next = advanceGameTime(migrated, "event");
  if (!matchReadiness(next, playerCatalog).valid) next = repairMatchday(next, playerCatalog);
  const resumed = playNextMatch(next, nextScheduledMatch(next).fixtureId, playerCatalog);
  assert.deepEqual(resumed.simulation.results[0], old.simulation.results[0]);
  assert.ok(resumed.simulation.results[1].playedAt >= old.simulation.nextMatchAt);
  assert.equal(gameDate(resumed.calendar.day), "2026-09-30");
  assert.deepEqual(parseCampaign(JSON.stringify(resumed)), resumed);
});

test("month navigation and a completed career cross into the next year without generating a new series", () => {
  let career = preparedCareer();
  for (let round = 1; round <= 20; round++) {
    career = advanceGameTime(career, "event");
    const readiness = matchReadiness(career, playerCatalog);
    if (!readiness.valid) career = repairMatchday(career, playerCatalog);
    career = playNextMatch(career, nextScheduledMatch(career).fixtureId, playerCatalog);
  }
  assert.equal(gameDate(career.calendar.day), "2026-12-02");
  assert.ok(career.economy.placement);
  const completed = career;
  while (gameDate(career.calendar.day) < "2027-01-03") career = advanceGameTime(career, "day");
  assert.equal(gameDate(career.calendar.day), "2027-01-03");
  assert.equal(gameDate(shiftMonth(completed.calendar.day, 1)), "2027-01-01");
  const jan = monthGrid(career.calendar.day);
  assert.equal(jan.filter(day => day !== null).length, 31);
  assert.equal(jan.findIndex(day => day !== null), 4);
  assert.equal(advanceTarget(career, "event"), null);
  assert.equal(career.simulation, completed.simulation);
  assert.equal(career.economy, completed.economy);
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
});
