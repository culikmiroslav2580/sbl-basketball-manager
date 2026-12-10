import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const { createCampaign, createBaseCampaign, initializeWorld, parseCampaign } = load("../src/lib/career-state.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { signPlayer, confirmMatchday } = load("../src/lib/players/campaign-actions.ts");
const { instanceHistory, currentProfile } = load("../src/lib/players/instances.ts");
const { gameDate, nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { automaticRotation, emptyTactics, recommendStarters, saveTactics } = load("../src/lib/tactics.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { aiPlayerHistory } = load("../src/lib/game-world.ts");
const { matchTeam } = load("../src/lib/simulation/team.ts");
const { simulateMatch } = load("../src/lib/simulation/engine.ts");
const { validMatchEvents } = load("../src/lib/simulation/events.ts");
const { preseasonCompetition } = load("../src/lib/competition/preseason.ts");

const date = "2026-12-10T00:00:00.000Z";
const fixture = () => createCampaign("levice", "world-regression", date);
function ready(career, lineup) {
  for (const player of lineup) career = signPlayer(career, player);
  const ids = lineup.map(p => p.id);
  career = confirmMatchday(career, ids, playerCatalog);
  const plan = emptyTactics();
  plan.starters = recommendStarters(ids, playerCatalog, {});
  plan.rotation = automaticRotation(plan.starters, ids);
  return saveTactics(career, plan, playerCatalog);
}
const play = career => playNextMatch(career, nextScheduledMatch(career).fixtureId, playerCatalog);

test("world determinism, independent signings and additive development across catalogs", () => {
  const career = fixture();
  assert.equal(career.world.clubs.length, 10);
  assert.deepEqual(career, fixture());
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  const source = playerCatalog[0];
  const sample = [career, ...career.world.clubs].map(team => {
    const base = { ...team, calendar: career.calendar, budgetEur: 750000, contracts: [], transactions: [] };
    const signed = signPlayer(base, source);
    assert.throws(() => signPlayer(signed, source), /už je/);
    return signed.contracts[0];
  });
  assert.equal(new Set(sample.map(p => p.instance.id)).size, 11);
  const developed = { ...sample[0].instance, development: { attributes: { passing: 20 } } };
  const advanced = currentProfile(source, developed);
  assert.equal(advanced.attributes.passing.value, Math.min(99, source.attributes.passing.value + 20));
  assert.equal(currentProfile(source, sample[1].instance).attributes.passing.value, source.attributes.passing.value);
  const updatedSource = { ...source, overallRating: 1, attributes: { ...source.attributes, passing: { ...source.attributes.passing, value: 1 } } };
  assert.equal(currentProfile(updatedSource, developed).overallRating, advanced.overallRating);
  assert.equal(currentProfile(updatedSource, developed).attributes.passing.value, advanced.attributes.passing.value);
});

test("identical source players on two sides retain separate events, box scores and energy", () => {
  let career = fixture();
  const next = nextScheduledMatch(career);
  const opponent = career.world.clubs.find(team => team.clubId === next.opponentClubId);
  career = ready(career, opponent.contracts.map(c => playerCatalog.find(p => p.id === c.playerId)));
  const matchDay = advanceGameTime(career, "event");
  assert.equal(processGameDay(matchDay, matchDay.calendar.day), matchDay);
  const played = play(matchDay), result = played.simulation.results[0];
  const duplicate = result.players.find(row => result.opponentPlayers.some(p => p.playerId === row.playerId));
  assert.ok(duplicate);
  assert.notEqual(duplicate.instanceId, result.opponentPlayers.find(p => p.playerId === duplicate.playerId).instanceId);
  assert.ok(validMatchEvents(result));
  assert.equal(instanceHistory(played.contracts.find(c => c.playerId === duplicate.playerId), played.simulation.results).length, 1);
  assert.deepEqual(parseCampaign(JSON.stringify(played)), played);
  const forged = structuredClone(played);
  forged.simulation.results[0].events.find(event => event.side === "opponent").instanceId = duplicate.instanceId;
  assert.equal(parseCampaign(JSON.stringify(forged)), null);
  const sourceTeam = matchDay.world.clubs.find(team => team.clubId === opponent.clubId);
  assert.equal(sourceTeam.contracts[0].fitness, 99);
  assert.ok(played.world.clubs.find(team => team.clubId === opponent.clubId).contracts.some(c => c.fitness < 99));
  const otherHistory = aiPlayerHistory(played, opponent.clubId, duplicate.playerId);
  assert.equal(otherHistory.find(entry => entry.fixtureId === result.fixtureId).line[2],
    result.opponentPlayers.find(line => line.playerId === duplicate.playerId).points);
});

test("legacy migration preserves historical results, finances, dates and contract terms", () => {
  let old = ready(createBaseCampaign("levice", "old-world", date), playerCatalog.slice(0, 7));
  old = play(advanceGameTime(old, "event"));
  for (const contract of old.contracts) delete contract.instance;
  const before = structuredClone(old), migrated = initializeWorld(old);
  assert.equal(migrated.world.startsAfterRound, 1);
  assert.deepEqual(migrated.simulation, before.simulation);
  assert.deepEqual(migrated.playerMarket, before.playerMarket);
  assert.deepEqual(migrated.economy, before.economy);
  assert.deepEqual(migrated.calendar, before.calendar);
  for (const [index, { instance, ...rest }] of migrated.contracts.entries()) {
    assert.ok(instance);
    assert.deepEqual(rest, before.contracts[index]);
  }
  assert.deepEqual(old, before);
  const resumed = play(advanceGameTime(migrated, "event"));
  assert.deepEqual(resumed.simulation.results[0], before.simulation.results[0]);
  assert.deepEqual(parseCampaign(JSON.stringify(resumed)), resumed);
});

test("full persistent tournament settles 110 games, two-sided histories and final prizes once", () => {
  let career = ready(fixture(), playerCatalog.slice(0, 7));
  for (let i = 0; i < 20; i++) career = play(advanceGameTime(career, "event"));
  const table = preseasonCompetition(career.clubId, career.season, career.simulation.results, career.world.games);
  assert.equal(career.world.games.length, 90);
  assert.equal(table.games.length, 110);
  assert.equal(gameDate(career.calendar.day), "2026-12-02");
  assert.ok(table.standings.every(team => team.played === 20));
  assert.equal(table.games.filter(game => game.source === "model").length, 0);
  assert.equal(career.economy.placement.rank, table.standings.find(row => row.club.id === career.clubId).rank);
  assert.deepEqual(parseCampaign(JSON.stringify(career)), career);
  assert.throws(() => play(career));
  const corrupt = structuredClone(career); corrupt.world.clubs[0].budgetEur += 1;
  assert.equal(parseCampaign(JSON.stringify(corrupt)), null);
});

test("mirror rosters use the same calibration on both sides", () => {
  const club = fixture().world.clubs[0];
  const side = matchTeam(club, playerCatalog, false);
  const outcomes = Array.from({ length: 60 }, (_, i) => simulateMatch(side.participants, side.settings, `mirror-test:${i}`, side.bonuses, undefined, side));
  assert.ok(outcomes.some(game => game.ownScore > game.opponentScore) && outcomes.some(game => game.ownScore < game.opponentScore));
});

test("daily AI completes a partial state once without touching other teams or retroactively changing purchases", () => {
  const full = fixture();
  const old = full.world.clubs[0];
  const partial = { ...old, budgetEur: old.budgetEur + old.contracts.at(-1).signingFeeEUR,
    contracts: old.contracts.slice(0, -1), transactions: old.transactions.slice(0, -1) };
  const altered = { ...full, world: { ...full.world, clubs: [partial, ...full.world.clubs.slice(1)] } };
  const next = processGameDay(altered, altered.calendar.day + 1);
  assert.equal(next.world.clubs[0].contracts.length, 12);
  assert.deepEqual(next.world.clubs[0].transactions.slice(0, -1), partial.transactions);
  assert.equal(next.world.clubs[0].transactions.at(-1).date, gameDate(next.calendar.day));
  assert.ok(next.world.clubs.slice(1).every((team, i) => team.budgetEur === full.world.clubs[i + 1].budgetEur));
  assert.equal(processGameDay(next, next.calendar.day), next);
  assert.deepEqual(parseCampaign(JSON.stringify(next)), next);
});
