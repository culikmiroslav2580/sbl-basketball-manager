import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const { createBaseCampaign, parseCampaign } = load(
  "../src/lib/career-state.ts",
);
const { scouts } = load("../src/data/scouts.ts");
const { newGeneration, careerCatalog } = load(
  "../src/lib/players/generation.ts",
);
const { searchPlayers, EMPTY_FILTERS } = load("../src/lib/players/search.ts");
const { financialLedgers } = load("../src/lib/financial-ledger.ts");
const { signPlayer } = load("../src/lib/players/campaign-actions.ts");
const { coachContractEnd } = load("../src/lib/coaching-staff-state.ts");
const { expireStaff } = load("../src/lib/coaching-staff.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const {
  hireScout,
  orderReport,
  completeReports,
  visiblePlayer,
  watch,
  validScouting,
  unread,
  acknowledge,
} = load("../src/lib/scouting.ts");
const base = createBaseCampaign("levice", "scout-test");
const day = base.calendar.day;
const s = scouts[0];
const hired = hireScout(base, s.id, day);
const player = careerCatalog(base)[0];
const future = {
  ...hired,
  season: "2027/28",
  generation: newGeneration("scout-test", 2027),
  calendar: { ...base.calendar, day: day + 365 },
};
const prospects = careerCatalog(future).filter((p) => p.generated);

test("scouts share staff payroll and block overspending, duplicate and overlapping tasks", () => {
  assert.equal(new Set(scouts.map((row) => row.id)).size, 24);
  assert.equal(
    financialSummary(hired).staffCommittedWagesEUR,
    12 * s.monthlyWageEUR,
  );
  assert.throws(() => hireScout(hired, s.id, day));
  const two = hireScout(hired, scouts[1].id, day);
  assert.throws(() => hireScout(two, scouts[2].id, day));
  assert.throws(() => hireScout({ ...base, budgetEur: 120000 }, s.id, day));
  assert.throws(() =>
    orderReport({ ...two, budgetEur: 120000 }, player.id, s.id, 0, day),
  );
  const job = orderReport(two, player.id, s.id, 0, day);
  assert.throws(() => orderReport(job, player.id, scouts[1].id, 1, day));
  assert.throws(() =>
    orderReport(job, careerCatalog(base)[1].id, s.id, 0, day),
  );
  const expiry = coachContractEnd(hired.staff.hires[0]);
  assert.throws(() => orderReport(hired, player.id, s.id, 2, expiry - 1));
  assert.equal(expireStaff(hired, expiry).staff.hires.length, 0);
  assert.equal(
    financialLedgers(job)
      .get(job.clubId)
      .entries.filter((e) => e.category === "scouting").length,
    1,
  );
  assert.ok(parseCampaign(JSON.stringify(job)));
});

test("reports are delayed, immutable, scoped, deterministic and preserved after expiry", () => {
  const job = orderReport(
    watch(hired, player.id, "poznámka", 2),
    player.id,
    s.id,
    1,
    day,
  );
  const due = job.scouting.tasks[0].due;
  const early = structuredClone(job);
  early.scouting.tasks[0].due--;
  assert.equal(validScouting(early, day), false);
  assert.equal(completeReports(job, due - 1), job);
  const done = completeReports(job, due);
  assert.deepEqual(done, completeReports(JSON.parse(JSON.stringify(job)), due));
  assert.equal(completeReports(done, due), done);
  assert.equal(unread(done), 1);
  assert.equal(
    unread(acknowledge({ ...done, calendar: { ...done.calendar, day: due } })),
    0,
  );
  const next = completeReports(
    orderReport(done, player.id, s.id, 1, due),
    due + 20,
  );
  assert.deepEqual(next.scouting.tasks[0], done.scouting.tasks[0]);
  assert.ok(validScouting(expireStaff(next, day + 400), day + 400));
  assert.equal(validScouting({ ...done, clubId: "prievidza" }, due), false);
  const broken = structuredClone(done);
  broken.scouting.tasks[0].report.high++;
  assert.equal(validScouting(broken, due), false);
  assert.ok(!base.scouting);
});

test("generated projections drive filters and signing always restores true profile", () => {
  const views = prospects.map((p) => visiblePlayer(future, p));
  assert.ok(
    views.some((v, i) => v.overallRating !== prospects[i].overallRating),
  );
  const threshold = views[0].scoutRange[2];
  const sorted = searchPlayers(
    views,
    [],
    {
      ...EMPTY_FILTERS,
      minPotential: String(threshold),
      sort: "potential:desc",
    },
    future,
  );
  assert.deepEqual(
    sorted.map((p) => p.scoutRange[2]),
    views
      .map((v) => v.scoutRange[2])
      .filter((x) => x >= threshold)
      .sort((a, b) => b - a),
  );
  const signed = signPlayer(future, views[0]);
  assert.deepEqual(
    signed.contracts,
    signPlayer(future, prospects[0]).contracts,
  );
  assert.equal(
    visiblePlayer(signed, prospects[0]).overallRating,
    prospects[0].overallRating,
  );
  assert.ok(visiblePlayer(signed, prospects[0]).scoutRange);
  assert.deepEqual(views[0], visiblePlayer(future, prospects[0]));
  assert.throws(() => orderReport(hired, prospects[0].id, s.id, 1, day));
});
