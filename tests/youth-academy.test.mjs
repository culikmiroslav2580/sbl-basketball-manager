import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../scripts/audit-league-season.mjs";
const { createBaseCampaign, parseCampaign } = load(
  "../src/lib/career-state.ts",
);
const { ACADEMY } = load("../src/data/youth-academy.ts");
const { purchaseUpgrade } = load("../src/lib/club-development.ts");
const { processGameDay } = load("../src/lib/daily-events.ts");
const {
  academyDay,
  academyRoster,
  academyCosts,
  assignAcademyTraining,
  validAcademy,
} = load("../src/lib/youth-academy.ts");
const { playerAge } = load("../src/lib/players/lifecycle-age.ts");
const { createInstance, instanceOverall } = load(
  "../src/lib/players/instances.ts",
);
const { careerCatalog, youthProfile } = load(
  "../src/lib/players/generation.ts",
);
const { signingAssessment } = load("../src/lib/players/economy.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { activeScouts, completeReports, hireScout, orderReport, latest } = load(
  "../src/lib/scouting.ts",
);
const { scouts } = load("../src/data/scouts.ts");
const { copyCareer } = load("../src/lib/storage/career-copy.ts");
const base = createBaseCampaign("levice", "youth-test", "2026-09-24T00:00:00Z");
const day = base.calendar.day;
const built = purchaseUpgrade(base, "academy", 0);

test("intake uses club identities and existing archetypes while staying out of the market", () => {
  const roster = academyRoster(processGameDay(built, day + 1));
  assert.equal(roster.length, 4);
  assert.deepEqual(roster, academyRoster(processGameDay(built, day + 1)));
  assert.equal(new Set(roster.map((row) => row.profile.id)).size, 4);
  assert.ok(
    roster.every(
      ({ profile }) =>
        playerAge(profile, day + 1).age >= 15 &&
        playerAge(profile, day + 1).age <= 18 &&
        profile.positions.length,
    ),
  );
  assert.ok(
    roster.every(
      ({ profile }) =>
        !careerCatalog(built).some((p) => p.id === profile.id) &&
        !signingAssessment(built, profile).allowed,
    ),
  );
  assert.notEqual(
    youthProfile("seed", "levice", 2026, "2026-09-25", 0, 1).id,
    youthProfile("seed", "komarno", 2026, "2026-09-25", 0, 1).id,
  );
  const levels = ACADEMY.capacities.map((capacity, i) =>
    Array.from({ length: 300 }, (_, j) =>
      youthProfile(
        String(j),
        "levice",
        2026,
        "2026-09-25",
        j % capacity,
        i + 1,
      ),
    ),
  );
  const quality = (rows) => rows.filter((p) => p.overallRating >= 58).length;
  assert.ok(quality(levels[4]) > quality(levels[0]));
  assert.ok(levels[4].filter((p) => p.nationality === "SVK").length > 210);
});

test("construction, operations, report and plans preserve accounting and transaction identity", () => {
  let state = processGameDay(hireScout(built, scouts[23].id, day), day + 1);
  const { profile, instance } = academyRoster(state)[0];
  state = assignAcademyTraining(state, profile.id, {
    plan: "shooting",
    intensity: "high",
  });
  state = orderReport(state, profile.id, activeScouts(state)[0][0], 0, day + 1);
  const due = state.scouting.tasks[0].due;
  assert.ok(latest(completeReports(state, due), profile.id));
  assert.equal(academyCosts(state), 350);
  assert.equal(
    financialLedgers(state)
      .get("levice")
      .entries.filter((r) => r.category === "academyOperations").length,
    1,
  );
  assert.equal(academyDay(state, day + 1), state);
  const copied = copyCareer(state, "Kópia", "copy-youth");
  assert.notEqual(academyRoster(copied)[0].instance.id, instance.id);
  assert.equal(academyRoster(copied)[0].profile.id, profile.id);
  assert.deepEqual(copied.scouting, state.scouting);
  assert.ok(parseCampaign(JSON.stringify(state)));
  assert.equal(
    parseCampaign(
      JSON.stringify({ ...state, budgetEur: state.budgetEur + 350 }),
    ),
    null,
  );
  const broken = structuredClone(state);
  broken.academy.intakes[0].players[0].instance.id = "tampered";
  assert.equal(validAcademy(broken, day + 1), false);
});

test("funded athletes develop, the reserve pauses operations, and aging ends enrollment", () => {
  const start = academyDay(built, day + 1);
  const [first] = academyRoster(start);
  assert.equal(
    first.instance.baseOVR,
    createInstance(start.careerId, start.clubId, first.profile).baseOVR,
  );
  let live = start;
  for (let on = day + 2; on <= day + 150; on++) live = academyDay(live, on);
  assert.ok(
    academyRoster(live).some(
      (row) => instanceOverall(row.instance) > row.instance.baseOVR,
    ),
  );
  assert.equal(academyCosts(live), 6 * 350);
  let paused = { ...live, budgetEur: 120000 };
  for (let on = day + 151; on <= day + 190; on++)
    paused = academyDay(paused, on);
  const xp = academyRoster(paused)[0].instance.development.training.trainingXp;
  paused = academyDay(paused, day + 191);
  assert.equal(
    academyRoster(paused)[0].instance.development.training.trainingXp,
    xp,
  );
  assert.equal(academyCosts(paused), academyCosts(live));
  for (let on = day + 192; on <= day + 1900; on++)
    paused = academyDay(paused, on);
  assert.equal(academyRoster(paused).length, 0);
  assert.equal(academyRoster(paused, true).length, 4);
  assert.ok(validAcademy(paused, day + 1900));
});
