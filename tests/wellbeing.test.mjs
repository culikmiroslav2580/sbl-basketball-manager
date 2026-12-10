import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer, preseason, playLeague } from "../scripts/audit-league-season.mjs";
import { playoffDay } from "../scripts/audit-postseason.mjs";

const { playerCatalog } = load("../src/data/players/catalog.ts");
const { WELLBEING, INJURY_LEVELS } = load("../src/data/player-wellbeing.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonDayId, postseasonView } = load("../src/lib/competition/postseason.ts");
const { prepareAI } = load("../src/lib/ai-manager.ts");
const { nextScheduledMatch, GAME_START_DAY } = load("../src/lib/game-calendar.ts");
const { playNextMatch, matchReadiness } = load("../src/lib/simulation/campaign.ts");
const { currentProfile, instanceId } = load("../src/lib/players/instances.ts");
const { afterTraining, afterMatch, recoverPlayers, effectiveMatchProfile, playerRoles } = load("../src/lib/players/wellbeing.ts");
const { playerWellbeing, unavailable, validWellbeing } = load("../src/lib/players/wellbeing-state.ts");
const { assignTraining, trainContracts } = load("../src/lib/players/training.ts");
const { repairMatchday } = load("../src/lib/players/campaign-actions.ts");
const { validateTactics } = load("../src/lib/tactics.ts");

const firstDay = GAME_START_DAY + 1;
const prepared = () => preparedCareer("levice", "sbl-phase-5.1-regression");
const status = c => [...playerWellbeing(c)];
const injury = (c, day, severity = 1) => {
  const values = status(c);
  const duration = INJURY_LEVELS[severity].days[0];
  values[7] = [[day, day + duration, severity, 0, 0]];
  return { ...c, injuryStatus: "injured", instance: { ...c.instance, wellbeing: values } };
};

test("ratings reflect position, efficiency and minutes, and remain a rolling history", () => {
  const start = prepared();
  const c = start.contracts.find(contract => playerRoles(start.contracts).get(contract.playerId) === 0);
  const row = { playerId: c.playerId, instanceId: c.instance.id, minutes: 24, points: 6, twoAttempted: 4, threeAttempted: 1,
    freeAttempted: 2, rebounds: 3, assists: 9, turnovers: 1, steals: 3, blocks: 0 };
  const make = position => [c].map(contract => afterMatch({ ...start, contracts: [contract],
    tactics: { ...start.tactics, rotation: [{ playerId: c.playerId, minutes: { PG: 0, SG: 0, SF: 0, PF: 0, C: 0, [position]: 24 } }] } },
  [row], firstDay, "assist-game", false, false)[0]);
  assert.ok(playerWellbeing(make("PG")[0])[1] > playerWellbeing(make("C")[0])[1]);
  const positive = { ...row, points: 18, rebounds: 7, minutes: 32 };
  let team = start;
  for (let index = 0; index < 8; index++)
    team = { ...team, contracts: afterMatch(team, [positive], firstDay + index, `form-${index}`, true, false) };
  const played = team.contracts.find(contract => contract.playerId === c.playerId);
  const [, form, morale, , , , ratings] = playerWellbeing(played);
  assert.equal(ratings.length, 5);
  assert.equal(ratings[0][0], firstDay + 3);
  assert.ok(form > 50);
  assert.ok(morale > 50);
  const profile = currentProfile(playerCatalog.find(p => p.id === c.playerId), c.instance);
  const effective = effectiveMatchProfile(profile, played);
  assert.equal(effective.overallRating, profile.overallRating);
  assert.equal(effective.attributes.stamina, profile.attributes.stamina);
  assert.ok(effective.attributes.passing.value - profile.attributes.passing.value <= WELLBEING.performance.cap);
  assert.deepEqual(c.instance.wellbeing, undefined);
  for (let day = firstDay + 8; day < firstDay + 40; day++) team = { ...team, contracts: recoverPlayers(team, day, 12) };
  assert.deepEqual(playerWellbeing(team.contracts.find(contract => contract.playerId === c.playerId)).slice(1, 3), [50, 50]);
});

test("persistent omission lowers morale within bounds and leaves the other club's instance independent", () => {
  const start = prepared();
  const [user] = start.contracts;
  const catalogCopy = start.world.clubs[0].contracts.find(c => c.playerId === user.playerId);
  assert.ok(catalogCopy);
  assert.notEqual(catalogCopy.instance.id, user.instance.id);
  let team = { ...start, confirmedMatchday: start.confirmedMatchday.filter(id => id !== user.playerId) };
  for (let index = 0; index < 15; index++) team = { ...team, contracts: afterMatch(team, [], firstDay + index, "omission", false, false) };
  assert.ok(playerWellbeing(team.contracts[0])[2] < 50);
  assert.ok(playerWellbeing(team.contracts[0])[2] >= WELLBEING.morale.minTarget);
  assert.equal(playerWellbeing(team.contracts[0])[5], 5);
  assert.equal(playerWellbeing(catalogCopy)[2], 50);
  assert.deepEqual(parseCampaign(JSON.stringify(team)), team);
});

test("paired deterministic training exposures show a protective effect and bounded recovery", () => {
  const [base] = prepared().contracts;
  const facility = { version: 1, purchases: [{ upgradeId: "recovery", level: 5 }] };
  let without = 0, withCare = 0;
  let observed;
  for (let seed = 0; seed < 40000; seed++) {
    const contract = { ...base, fitness: 65, instance: { ...base.instance, id: instanceId(`paired-${seed}`, "levice", base.playerId) } };
    const exposed = afterTraining(contract, "high", firstDay);
    const protectedPlayer = afterTraining(contract, "high", firstDay, facility);
    if (unavailable(exposed)) {
      without++;
      observed ??= exposed;
      assert.deepEqual(afterTraining(contract, "high", firstDay), exposed);
    }
    if (unavailable(protectedPlayer)) {
      withCare++;
      assert.ok(unavailable(exposed));
      assert.ok(playerWellbeing(protectedPlayer)[7][0][1] <= playerWellbeing(exposed)[7][0][1]);
    }
  }
  assert.ok(withCare < without && without > 0);
  assert.ok(validWellbeing(playerWellbeing(observed)));
  const [day, ready] = playerWellbeing(observed)[7][0];
  assert.ok(unavailable(recoverPlayers({ contracts: [observed] }, ready - 1, 12)[0]));
  const recovered = recoverPlayers({ contracts: [observed] }, ready, 12)[0];
  assert.ok(!unavailable(recovered));
  const friday = trainContracts({ contracts: [injury(base, day)] }, firstDay, false, () => ({ plan: "balanced", intensity: "high" }));
  assert.equal(friday[0].instance.development?.training, undefined);
  const returningContract = { ...recovered, fitness: 90 };
  const trained = trainContracts({ contracts: [returningContract] }, ready, false, () => ({ plan: "balanced", intensity: "high" }))[0];
  assert.ok(90 - trained.fitness <= 4);
});

test("injured roster can be repaired and a genuine shortage cannot block the preseason calendar", () => {
  let start = prepared();
  const next = advanceGameTime(start, "event");
  const oneOut = { ...next, contracts: next.contracts.map((c, i) => i ? c : injury(c, next.calendar.day)) };
  assert.equal(matchReadiness(oneOut, playerCatalog).valid, false);
  const repaired = repairMatchday(oneOut, playerCatalog);
  assert.equal(repaired.revision, oneOut.revision + 1);
  assert.ok(validateTactics(repaired.tactics, repaired, playerCatalog).valid);
  assert.ok(!repaired.confirmedMatchday.includes(oneOut.contracts[0].playerId));
  start = { ...next, contracts: next.contracts.map(c => injury(c, next.calendar.day)),
    world: { ...next.world, clubs: next.world.clubs.map(team => prepareAI({ ...team,
      contracts: team.contracts.map(c => injury(c, next.calendar.day)) }, next.calendar.day)) } };
  const fixture = nextScheduledMatch(start);
  assert.ok(matchReadiness(start, playerCatalog).injuryDefault);
  const played = playNextMatch(start, fixture.fixtureId, playerCatalog);
  assert.deepEqual(playNextMatch(start, fixture.fixtureId, playerCatalog), played);
  assert.throws(() => playNextMatch(played, fixture.fixtureId, playerCatalog), /odohraný/);
  const result = played.simulation.results[0];
  assert.equal(result.administrative, "both");
  assert.equal(result.duration, 0);
  assert.deepEqual(result.players, []);
  assert.ok(played.world.games.every(r => r.administrative === "both"));
  assert.equal(played.calendar.teamEnergy, start.calendar.teamEnergy);
  assert.deepEqual(parseCampaign(JSON.stringify(played)), played);
  const forged = structuredClone(played);
  forged.simulation.results[0].duration = 40;
  assert.equal(parseCampaign(JSON.stringify(forged)), null);
  const advanced = advanceGameTime(played, "day");
  assert.equal(advanced.calendar.day, played.calendar.day + 1);
  assert.equal(processGameDay(advanced, advanced.calendar.day), advanced);
});

test("league and postseason accept a recorded forfeit with no invented player rows and progress", () => {
  let state = enterLeague(preseason(prepared()));
  while (!nextScheduledMatch(state)) state = playLeague(state);
  const completed = state.league.games.length;
  let date = advanceGameTime(state, "event");
  date = { ...date, contracts: date.contracts.map(c => injury(c, date.calendar.day)),
    world: { ...date.world, clubs: date.world.clubs.map(team => prepareAI({ ...team,
      contracts: team.contracts.map(c => injury(c, date.calendar.day)) }, date.calendar.day)) } };
  const fixture = nextScheduledMatch(date);
  assert.ok(fixture);
  state = playNextMatch(date, fixture.fixtureId, playerCatalog);
  assert.equal(state.league.games.length, completed + 5);
  assert.ok(state.league.games.slice(completed).every(r => r.administrative === "both"));
  assert.deepEqual(parseCampaign(JSON.stringify(state)), state);
  while (state.league.nextRound <= 33) state = playLeague(state);
  state = enterPostseason(state);
  const schedule = postseasonView(state).pending;
  const pending = schedule.find(f => f.homeId === state.clubId || f.awayId === state.clubId);
  let post = advanceGameTime(state, "event");
  post = { ...post, ...(pending ? { contracts: post.contracts.map(c => injury(c, post.calendar.day)) } : {}),
    world: { ...post.world, clubs: post.world.clubs.map(team => prepareAI({ ...team,
      contracts: team.contracts.map(c => injury(c, post.calendar.day)) }, post.calendar.day)) } };
  post = playNextMatch(post, pending?.id ?? postseasonDayId(schedule[0]), playerCatalog);
  assert.ok(post.postseason.games.every(r => r.administrative));
  assert.deepEqual(parseCampaign(JSON.stringify(post)), post);
  while (!postseasonView(post).champion) post = playoffDay(post);
  assert.ok(postseasonView(post).champion);
});

test("previous training and preseason saves open at neutral values without rewriting historical results", () => {
  let career = assignTraining(prepared(), [prepared().contracts[0].playerId], { plan: "balanced", intensity: "medium" });
  career = advanceGameTime(career, "event");
  career = playNextMatch(career, nextScheduledMatch(career).fixtureId, playerCatalog);
  delete career.simulation.results[0].wellbeingVersion;
  for (const result of career.world.games) delete result.wellbeingVersion;
  for (const team of [career, ...career.world.clubs]) for (const contract of team.contracts) {
    delete contract.instance.wellbeing;
    contract.injuryStatus = "healthy";
  }
  const reloaded = parseCampaign(JSON.stringify(career));
  assert.ok(reloaded);
  assert.ok(reloaded.contracts.every(contract => playerWellbeing(contract)[1] === 50 && playerWellbeing(contract)[2] === 50));
  const next = advanceGameTime(reloaded, "event");
  assert.deepEqual(next.simulation.results, career.simulation.results);
  assert.deepEqual(reloaded.transactions, career.transactions);
  const played = playNextMatch(repairMatchday(next, playerCatalog), nextScheduledMatch(next).fixtureId, playerCatalog);
  assert.equal(played.simulation.results[1].wellbeingVersion, WELLBEING.version);
  assert.deepEqual(played.simulation.results[0], career.simulation.results[0]);
});
