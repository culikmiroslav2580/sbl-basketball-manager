import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";

const { DEVELOPMENT_CONFIG, TRAINABLE_ATTRIBUTES } = load("../src/data/player-development.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { initializeWorld, parseCampaign } = load("../src/lib/career-state.ts");
const { processGameDay, advanceGameTime } = load("../src/lib/daily-events.ts");
const { GAME_START_DAY, nextScheduledMatch, preseasonDays } = load("../src/lib/game-calendar.ts");
const { aiTrainingPlan, isDocumentedYouth } = load("../src/lib/players/ai-training.ts");
const { instanceOverall, currentProfile } = load("../src/lib/players/instances.ts");
const { trainContracts, assignTraining, applyMatchDevelopment } = load("../src/lib/players/training.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");

const firstTrainingDay = GAME_START_DAY + 1;
const plan = (plan, intensity = "medium") => ({ plan, intensity });
const training = contract => contract.instance?.development?.training;
const fixture = () => preparedCareer("levice", "sbl-phase-5-regression");
const play = state => playNextMatch(state, nextScheduledMatch(state).fixtureId, playerCatalog);

test("virtual days apply each assignment only once and keep duplicate catalog players independent", () => {
  const start = fixture();
  const copy = structuredClone(start);
  const own = start.contracts[0], rival = start.world.clubs[0].contracts.find(c => c.playerId === own.playerId);
  const original = playerCatalog.find(player => player.id === own.playerId);
  const tuned = assignTraining(start, [own.playerId], plan("shooting", "high"));
  const first = processGameDay(tuned, firstTrainingDay);
  assert.deepEqual(first, processGameDay(tuned, firstTrainingDay));
  assert.equal(first.contracts[0].fitness, 80);
  assert.equal(training(first.contracts[0]).trainingXp, 9000);
  assert.equal(training(first.contracts[1]), undefined);
  const rivalAfter = first.world.clubs[0].contracts.find(c => c.playerId === own.playerId);
  assert.notEqual(own.instance.id, rival.instance.id);
  assert.deepEqual(rivalAfter, processGameDay(start, firstTrainingDay).world.clubs[0].contracts.find(c => c.playerId === own.playerId));
  assert.equal(training(rival), undefined);
  assert.deepEqual(start, copy);
  assert.equal(original.overallRating, own.instance.baseOVR);
  assert.equal(processGameDay(first, firstTrainingDay), first);
  assert.equal(processGameDay(first, firstTrainingDay - 1), first);
  assert.throws(() => processGameDay(first, firstTrainingDay + 2), /postupne/);
  assert.throws(() => assignTraining(first, ["unknown"], plan("shooting")), /súpisky/);
  assert.throws(() => assignTraining(first, [own.playerId], plan("potential")), /Neplatný/);
  const reloaded = parseCampaign(JSON.stringify(first));
  assert.deepEqual(reloaded, first);
  assert.equal(processGameDay(reloaded, firstTrainingDay), reloaded);
  const clock = Date.now;
  try {
    Date.now = () => 0;
    assert.deepEqual(processGameDay(tuned, firstTrainingDay), first);
    Date.now = () => 8e12;
    assert.deepEqual(processGameDay(tuned, firstTrainingDay), first);
  } finally { Date.now = clock; }
});

test("training respects intensity, fatigue, recovery, fixture days and facility levels", () => {
  const start = fixture(), [contract] = start.contracts;
  const team = { contracts: [{ ...contract, fitness: 90 }] };
  const practice = (assignment, club = team) => trainContracts(club, firstTrainingDay, false, () => assignment)[0];
  const low = practice(plan("physical", "low")), high = practice(plan("physical", "high"));
  assert.ok(training(high).trainingXp > training(low).trainingXp);
  assert.ok(high.fitness < low.fitness);
  const withFacilities = practice(plan("physical", "high"), {
    ...team, development: { version: 1, purchases: [{ upgradeId: "coaches", level: 2 }, { upgradeId: "gym", level: 2 }] },
  });
  assert.equal(training(withFacilities).trainingXp, 9720);
  assert.equal(high.fitness, 71);
  assert.equal(withFacilities.fitness, 73);
  assert.ok(training(high).progress.speed > training(high).progress.passing);
  const recovery = practice(plan("recovery", "high"));
  assert.equal(recovery.fitness, 97);
  assert.equal(training(recovery), undefined);
  assert.equal(practice(plan("balanced", "high"), { contracts: [{ ...contract, fitness: 70 }] }).fitness, 70);
  const afterLimit = trainContracts(team, GAME_START_DAY + DEVELOPMENT_CONFIG.seasonTrainingDays + 1, false, () => plan("balanced"));
  assert.equal(afterLimit, team.contracts);

  // The first Friday is both a scheduled training day and the opening fixture in this calendar.
  const scheduled = { ...start, calendar: { ...start.calendar, matchDays: preseasonDays([2, 5]) } };
  const assigned = assignTraining(scheduled, [contract.playerId], plan("balanced", "high"));
  const gameDay = processGameDay(assigned, firstTrainingDay);
  assert.equal(training(gameDay.contracts[0]).trainingXp, 0);
  assert.equal(gameDay.contracts[0].fitness, 99);
  const opponent = nextScheduledMatch(gameDay).opponentClubId;
  assert.ok(gameDay.world.clubs.find(c => c.clubId === opponent).contracts.every(c => !training(c)));
  const played = play(gameDay);
  assert.ok(played.contracts.some(c => training(c)?.matchXp > 0));
  assert.ok(played.world.clubs.find(c => c.clubId === opponent).contracts.some(c => training(c)?.matchXp > 0));
  assert.throws(() => playNextMatch(played, nextScheduledMatch(gameDay).fixtureId, playerCatalog), /odohraný/);
});

test("XP improves actual attributes gradually and keeps the original profile immutable", () => {
  const [contract] = fixture().contracts;
  const source = playerCatalog.find(player => player.id === contract.playerId);
  const base = [...contract.instance.base];
  // The same reserve buys a low-rated attribute but cannot buy an elite attribute.
  const simulated = value => ({ ...contract, fitness: 99, instance: { ...contract.instance, base: base.map(() => value) } });
  const workout = c => trainContracts({ contracts: [{ ...c, fitness: 99 }] }, firstTrainingDay, false, () => plan("shooting", "high"))[0];
  let low = simulated(50), elite = simulated(94);
  for (let day = 0; day < 40; day++) { low = workout(low); elite = workout(elite); }
  const lowProfile = currentProfile(source, low.instance), eliteProfile = currentProfile(source, elite.instance);
  assert.ok(lowProfile.attributes.twoPointShooting.value - 50 > eliteProfile.attributes.twoPointShooting.value - 94);
  let nearCap = simulated(98);
  for (let day = 0; day < 45; day++) nearCap = workout(nearCap);
  assert.equal(currentProfile(source, nearCap.instance).attributes.twoPointShooting.value, 99);
  assert.equal(training(nearCap).progress.twoPointShooting, undefined);
  assert.equal(eliteProfile.attributes.potential.value, 94);
  assert.equal(training(low).milestones.at(-1)[2], instanceOverall(low.instance));
  assert.ok(training(low).milestones.length <= DEVELOPMENT_CONFIG.historyLimit);
  assert.ok(training(low).milestones.every(row => row[3] < 1 << TRAINABLE_ATTRIBUTES.length));
  assert.deepEqual(contract.instance.base, base);
  assert.equal(currentProfile(source, elite.instance).overallRating, eliteProfile.overallRating);
});

test("match minutes and capped performance award separate deterministic XP for the correct instance", () => {
  const [own, bench] = fixture().contracts;
  const row = { playerId: own.playerId, instanceId: own.instance.id, minutes: 24, points: 18, assists: 5, rebounds: 5, steals: 3, blocks: 1, turnovers: 2, energyAfter: 80 };
  const settle = (line) => applyMatchDevelopment([own, bench], [line], firstTrainingDay);
  const [played, unused] = settle(row);
  assert.ok(training(played).matchXp > training(settle({ ...row, points: 0, assists: 0, rebounds: 0, blocks: 0, steals: 0 })[0]).matchXp);
  assert.ok(training(played).matchXp > training(settle({ ...row, minutes: 1 })[0]).matchXp);
  assert.equal(training(played).trainingXp, 0);
  assert.equal(played.fitness, 80);
  assert.equal(unused, bench);
  assert.deepEqual(settle(row), settle(row));
  assert.equal(training(settle({ ...row, instanceId: "wrong-team" })[0]), undefined);
});

test("old instances and results load with zero new XP and are preserved on the next match", () => {
  const old = play(advanceGameTime(fixture(), "event"));
  for (const team of [old, ...old.world.clubs])
    for (const contract of team.contracts) delete contract.instance.development;
  const preserved = structuredClone(old);
  const initialized = initializeWorld(parseCampaign(JSON.stringify(old)));
  assert.deepEqual(initialized, preserved);
  assert.ok(initialized.contracts.every(c => !training(c)));
  const next = advanceGameTime(initialized, "event");
  assert.ok(next.contracts.every(c => !training(c)));
  const played = play(next);
  assert.ok(played.contracts.some(c => training(c)?.matchXp > 0));
  assert.deepEqual(played.simulation.results[0], preserved.simulation.results[0]);
  assert.deepEqual(played.transactions, preserved.transactions);
  const bad = structuredClone(played);
  const trained = bad.contracts.find(c => training(c));
  training(trained).progress.potential = 42;
  assert.equal(parseCampaign(JSON.stringify(bad)), null);
});

test("Youth Developer uses documented birth dates and a neutral rule when age is unknown", () => {
  const sample = fixture().world.clubs[0];
  const select = aiTrainingPlan({ ...sample, manager: { ...sample.manager, archetype: "youth" } });
  const unknown = playerCatalog.find(p => p.birthDate === null);
  const documented = playerCatalog.find(p => isDocumentedYouth(p.id));
  const contract = { ...sample.contracts[0], fitness: 99, playerId: unknown.id };
  assert.deepEqual(select(contract), plan("balanced"));
  assert.ok(documented);
  assert.deepEqual(select({ ...contract, playerId: documented.id }), plan("balanced", "high"));
  assert.deepEqual(select({ ...contract, fitness: 70 }), plan("recovery", "low"));
});
