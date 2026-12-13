import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";

const { executeGameCommand, prepareCareerForCommands } = load(
  "../src/lib/domain/game-commands.ts",
);
const {
  projectPublicLeague,
  projectOwnRoster,
  projectOwnFinances,
  projectScoutingEstimate,
} = load("../src/lib/domain/game-projections.ts");
const { createBaseCampaign, parseCampaign } = load(
  "../src/lib/career-state.ts",
);
const { purchaseUpgrade } = load("../src/lib/club-development.ts");
const { academyRoster, academyReadiness } = load("../src/lib/youth-academy.ts");
const { graduatePlayer } = load("../src/lib/academy-graduation.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { initializeTransfers, transactContract, runTransferDay, currentOffer } =
  load("../src/lib/players/transfers.ts");
const { processGameDay, advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { careerCatalog, newGeneration } = load(
  "../src/lib/players/generation.ts",
);
const { marketCatalog } = load("../src/lib/players/market-rounds.ts");
const { signPlayer, confirmMatchday, repairMatchday } = load(
  "../src/lib/players/campaign-actions.ts",
);
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { saveTactics } = load("../src/lib/tactics.ts");
const { scouts } = load("../src/data/scouts.ts");
const { GRADUATION } = load("../src/data/youth-academy.ts");
const { hireScout, orderReport, evaluate } = load("../src/lib/scouting.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");

const authority = (state, role = "local") => ({
  careerId: state.careerId,
  clubId: state.clubId,
  actorId: "test",
  role,
});
const envelope = (state, command) => ({
  version: 1,
  requestId: "phase-82",
  expectedRevision: state.revision,
  command,
});
const exec = (state, command, role) =>
  executeGameCommand(state, envelope(state, command), authority(state, role));
function applied(state, command, direct) {
  const match = exec(state, command);
  assert.equal(match.ok, true, match.message);
  assert.deepEqual(match.state, direct(prepareCareerForCommands(state)));
  assert.equal(match.revision, state.revision + 1);
  assert.equal(match.requestId, "phase-82");
  return match;
}
const base = (seed) =>
  createBaseCampaign("levice", seed, "2026-09-24T00:00:00.000Z");

test("commands preserve signing, tactics, training, calendar, replay, XP and financial outputs", () => {
  const draft = base("domain-signing");
  const player = careerCatalog(draft)[0];
  const signed = applied(
    draft,
    { type: "signPlayer", playerId: player.id },
    (state) => signPlayer(state, marketCatalog(state, [player])[0]),
  );
  assert.ok(signed.events.some((row) => row.type === "clubCashChanged"));
  let state = preparedCareer("levice", "domain-fixture");
  const playerIds = state.confirmedMatchday;
  const tactics = state.tactics;
  state = applied(
    state,
    { type: "submitLineup", playerIds, tactics },
    (current) => {
      const nominated = confirmMatchday(
        current,
        playerIds,
        careerCatalog(current),
      );
      return {
        ...saveTactics(nominated, tactics, careerCatalog(current)),
        revision: nominated.revision,
      };
    },
  ).state;
  const assignment = { plan: "shooting", intensity: "medium" };
  state = applied(
    state,
    { type: "setTrainingPlan", playerIds, assignment },
    (current) => assignTraining(current, playerIds, assignment),
  ).state;
  const advanced = applied(
    state,
    { type: "advanceGameDay", mode: "event" },
    (current) => advanceGameTime(current, "event"),
  );
  assert.ok(advanced.events.some((row) => row.type === "calendarAdvanced"));
  const fixtureId = nextScheduledMatch(advanced.state).fixtureId;
  const command = { type: "playFixture", fixtureId };
  const played = applied(advanced.state, command, (current) =>
    playNextMatch(current, fixtureId, careerCatalog(current)),
  );
  assert.deepEqual(exec(advanced.state, command), played);
  assert.ok(
    played.events.some(
      (row) =>
        row.type === "fixturesResolved" && row.fixtureIds.includes(fixtureId),
    ),
  );
  assert.deepEqual(parseCampaign(JSON.stringify(played.state)), played.state);
  const match = played.state.simulation.results[0];
  const visible = projectPublicLeague(played.state).results.find(
    (row) =>
      row.homeClubId ===
        (match.home ? played.state.clubId : match.opponentClubId) &&
      row.awayClubId ===
        (match.home ? match.opponentClubId : played.state.clubId),
  );
  assert.equal(
    visible.homeScore,
    match.home ? match.ownScore : match.opponentScore,
  );
  assert.equal(
    visible.awayScore,
    match.home ? match.opponentScore : match.ownScore,
  );
});

test("bad scope, payload, revision, or second operation expose no partial state", () => {
  const state = preparedCareer("levice", "domain-invalid");
  const original = structuredClone(state);
  const playerIds = state.confirmedMatchday;
  const clubAction = { type: "setTrainingPlan", playerIds, assignment: null };
  const request = envelope(state, clubAction);
  assert.equal(
    executeGameCommand(state, request, { ...authority(state), clubId: "inter" })
      .code,
    "forbidden",
  );
  assert.equal(exec(state, clubAction, "scheduler").code, "forbidden");
  assert.equal(
    exec(state, { type: "advanceGameDay", mode: "day" }, "manager").code,
    "forbidden",
  );
  assert.ok(exec(state, clubAction, "manager").ok);
  assert.equal(
    executeGameCommand(
      state,
      { ...request, expectedRevision: state.revision - 1 },
      authority(state),
    ).code,
    "conflict",
  );
  assert.equal(
    exec(state, { ...clubAction, cashEUR: 999999 }).code,
    "invalid-command",
  );
  assert.equal(exec(state, { type: "giveXP" }).code, "invalid-command");
  assert.equal(
    exec(state, {
      ...clubAction,
      assignment: { plan: "shooting", intensity: "medium", xp: 999 },
    }).code,
    "invalid-command",
  );
  assert.equal(
    exec(state, { type: "playFixture", fixtureId: "made-up" }).code,
    "rule-rejected",
  );
  const rejected = exec(state, {
    type: "submitLineup",
    playerIds: [...playerIds].reverse(),
    tactics: {
      ...state.tactics,
      starters: { ...state.tactics.starters, PG: state.tactics.starters.SG },
    },
  });
  assert.equal(rejected.code, "rule-rejected");
  assert.equal(Object.hasOwn(rejected, "state"), false);
  assert.deepEqual(state, original);
  assert.equal(
    executeGameCommand(exec(state, clubAction).state, request, authority(state))
      .code,
    "conflict",
  );
});

test("scouting, academy promotion and transfer acceptance match the original operations", () => {
  let career, talent;
  for (let i = 0; i < 200 && !talent; i++) {
    const built = purchaseUpgrade(
      initializeTransfers(initializeAccounting(base(`graduate-${i}`))),
      "academy",
      0,
    );
    career = processGameDay(built, built.calendar.day + 1);
    talent = academyRoster(career).find((p) =>
      academyReadiness(p.profile, p.instance, career.calendar.day),
    );
  }
  assert.ok(talent);
  const scoutId = scouts[0].id;
  const playerId = talent.profile.id;
  career = applied(career, { type: "hireScout", staffId: scoutId }, (state) =>
    hireScout(state, scoutId, state.calendar.day),
  ).state;
  career = applied(
    career,
    { type: "startScouting", playerId, scoutId, level: 0 },
    (state) => orderReport(state, playerId, scoutId, 0, state.calendar.day),
  ).state;
  career = applied(
    career,
    { type: "promoteAcademyPlayer", playerId },
    (state) => graduatePlayer(state, playerId, state.calendar.day),
  ).state;
  const instanceId = talent.instance.id;
  assert.equal(career.contracts[0].instance.id, instanceId);
  for (const p of careerCatalog(career)
    .filter((p) => gameForeignStatus(p) === "domestic")
    .sort((a, b) => a.marketValueEUR - b.marketValueEUR)
    .slice(0, 6))
    career = signPlayer(career, p);
  career = repairMatchday(career, careerCatalog(career));
  const listingDay = career.calendar.day + GRADUATION.holdingDays;
  let listed = transactContract(
    { ...career, calendar: { ...career.calendar, day: listingDay } },
    instanceId,
    "list",
  );
  let offer;
  for (let day = listingDay + 1; day < listingDay + 150 && !offer; day++) {
    listed = {
      ...runTransferDay(listed, day),
      calendar: { ...listed.calendar, day },
    };
    offer = currentOffer(listed.contracts[0], day);
  }
  assert.ok(offer);
  const command = {
    type: "acceptTransferOffer",
    instanceId,
    offerId: offer.id,
  };
  const sold = applied(listed, command, (state) =>
    transactContract(state, instanceId, "accept", offer.id),
  ).state;
  assert.equal(exec(sold, command).code, "rule-rejected");
});

test("legacy snapshot remains compatible and read projections have explicit scope and fields", () => {
  const state = parseCampaign(JSON.stringify(base("domain-legacy")));
  assert.ok(state);
  const saved = applied(
    state,
    { type: "advanceGameDay", mode: "day" },
    (current) => advanceGameTime(current, "day"),
  ).state;
  assert.ok(parseCampaign(JSON.stringify(saved)));
  const signed = exec(saved, {
    type: "signPlayer",
    playerId: careerCatalog(saved)[0].id,
  }).state;
  const roster = projectOwnRoster(
    signed,
    authority(signed),
    () => "public-roster-1",
  );
  assert.equal(roster.players[0].reference, "public-roster-1");
  const wrong = { ...authority(signed), clubId: "inter" };
  assert.equal(
    projectOwnRoster(signed, wrong, () => assert.fail()),
    null,
  );
  const finances = projectOwnFinances(signed, authority(signed));
  assert.equal(finances.cashEUR, signed.budgetEur);
  assert.equal(projectOwnFinances(signed, wrong), null);
  const generated = {
    ...signed,
    season: "2027/28",
    generation: newGeneration(signed.careerId, 2027),
  };
  const player = careerCatalog(generated).find((p) => p.generated);
  assert.ok(player);
  const estimate = projectScoutingEstimate(
    generated,
    authority(generated),
    player.id,
    () => "public-player-1",
  );
  assert.deepEqual(
    estimate.potentialEstimate,
    (({ low, high }) => ({ lower: low, upper: high }))(
      evaluate(player, signed.clubId, signed.calendar.day),
    ),
  );
  assert.equal(
    projectScoutingEstimate(generated, wrong, player.id, () => assert.fail()),
    null,
  );
  const json = JSON.stringify([
    projectPublicLeague(signed),
    roster,
    finances,
    estimate,
  ]);
  for (const secret of [
    "careerId",
    "world",
    "contracts",
    "seed",
    "ceiling",
    "potentialBand",
    player.id,
    signed.contracts[0].instance.id,
  ]) {
    assert.ok(!json.includes(secret), secret);
  }
});
