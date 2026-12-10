import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { clubs } = load("../src/data/clubs.ts");
const { createBaseCampaign: createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { signPlayer, confirmMatchday } = load("../src/lib/players/campaign-actions.ts");
const { quotePlayer, signingAssessment, financialSummary } = load("../src/lib/players/economy.ts");
const { ratePlayer, perMinute, per36, positionOverall, ageOn } = load("../src/lib/players/ratings.ts");
const { ATTRIBUTE_KEYS, STAT_KEYS } = load("../src/lib/players/types.ts");
const { validateMatchday, validateForeignSlots } = load("../src/lib/players/roster.ts");
const { validatePlayerCatalog, importPlayerText, parseCSV } = load("../src/lib/players/import.ts");
const { EMPTY_FILTERS, searchPlayers } = load("../src/lib/players/search.ts");
const seed = JSON.parse(readFileSync(new URL("../src/data/players/seed.json", import.meta.url), "utf8"));
const clone = (x) => structuredClone(x);

// Synthetic fixtures are test-only; never added to the real player catalog.
function fixture(index, status = "foreign") {
  return { ...clone(playerCatalog[0]), id: `test-${index}`, fullName: `Testovací hráč ${index}`, nationality: "SVK", foreignPlayerStatus: { status, sourceReferenceId: null }, marketValueEUR: 1000, monthlyWageEUR: 300 };
}

test("all eleven new campaigns have the same empty roster, market and economics", () => {
  const a = createCampaign(clubs[0].id);
  for (const club of clubs) {
    const b = createCampaign(club.id);
    assert.equal(b.budgetEur, 750000);
    assert.equal(b.initialBudgetEur, 750000);
    assert.deepEqual(b.contracts, []);
    assert.deepEqual(b.transactions, []);
    assert.deepEqual(b.confirmedMatchday, []);
    assert.deepEqual(financialSummary(a), financialSummary(b));
    assert.equal(searchPlayers(playerCatalog, [], EMPTY_FILTERS).length, 146);
  }
});

test("old v2 envelope migrates in memory without changing its cash", () => {
  const old = { version: 2, mode: "campaign", clubId: "inter", season: "2026/27", budgetEur: 612345, startedAt: "2026-10-01T12:00:00Z" };
  const migrated = parseCampaign(JSON.stringify(old));
  assert.equal(migrated.budgetEur, old.budgetEur);
  assert.equal(migrated.initialBudgetEur, old.budgetEur);
  assert.deepEqual(migrated.contracts, []);
  const signed = signPlayer(migrated, playerCatalog[0]);
  assert.deepEqual(parseCampaign(JSON.stringify(signed)), signed);
});

test("ratings deterministic, bounded and separate from unmodified raw facts", () => {
  for (const p of seed.players) {
    const before = JSON.stringify(p);
    const first = ratePlayer(p), second = ratePlayer(clone(p));
    assert.deepEqual(first, second);
    assert.equal(JSON.stringify(p), before);
    for (const key of ATTRIBUTE_KEYS) {
      assert.ok(Number.isInteger(first.attributes[key].value));
      assert.ok(first.attributes[key].value >= 1 && first.attributes[key].value <= 99);
    }
    assert.ok(first.potential >= first.overallRating);
  }
});

test("missing statistics stay null and neutral estimates do not masquerade as facts", () => {
  const raw = seed.players.find((p) => p.id === "peter-kovacik");
  assert.ok(STAT_KEYS.every((key) => raw.stats[key] === null));
  const rated = ratePlayer(raw);
  assert.ok(ATTRIBUTE_KEYS.every((key) => rated.attributes[key].basis === "estimate"));
  assert.equal(per36(raw.stats, "points"), null);
  assert.equal(perMinute({ ...raw.stats, minutes: 0, points: 0 }, "points"), null);
});

test("per-minute and per-36 normalize totals; small perfect shooting samples are shrunk", () => {
  const raw = clone(seed.players[0]);
  raw.stats = { ...raw.stats, minutes: 72, points: 36 };
  assert.equal(perMinute(raw.stats, "points"), .5);
  assert.equal(per36(raw.stats, "points"), 18);
  const small = clone(raw), large = clone(raw);
  small.stats = { ...raw.stats, minutes: 10, threePointMade: 2, threePointAttempted: 2 };
  large.stats = { ...raw.stats, minutes: 1000, threePointMade: 200, threePointAttempted: 200 };
  assert.ok(ratePlayer(small).attributes.threePointShooting.value < ratePlayer(large).attributes.threePointShooting.value);
  assert.ok(ratePlayer(small).attributes.threePointShooting.value < 70);
  assert.equal(ratePlayer(raw).attributes.ballHandling.basis, "estimate");
  assert.equal(ratePlayer(raw).attributes.perimeterDefense.basis, "estimate");
});

test("OVR uses distinct positional weights and age arithmetic uses a stable date", () => {
  const attrs = clone(playerCatalog[0].attributes);
  for (const key of ATTRIBUTE_KEYS) attrs[key].value = 50;
  attrs.passing.value = 99;
  assert.ok(positionOverall(attrs, "PG") > positionOverall(attrs, "C"));
  assert.equal(ageOn("2000-11-02", "2026-11-01"), 25);
  assert.equal(ageOn(null), null);
});

test("fictional star values and wages are meaningfully above weak players", () => {
  const input = { birthDate: "2000-01-01", positions: ["PG"] };
  const weak = quotePlayer({ ...input, overallRating: 40, potential: 45 });
  const star = quotePlayer({ ...input, overallRating: 90, potential: 95 });
  assert.ok(star.marketValueEUR > weak.marketValueEUR * 10);
  assert.ok(star.monthlyWageEUR > weak.monthlyWageEUR * 10);
  assert.deepEqual(star, quotePlayer({ ...input, overallRating: 90, potential: 95 }));
});

test("one signing debits only its fee, reserves full wages, and rejects duplicates", () => {
  const original = createCampaign("levice");
  const p = playerCatalog[0];
  const signed = signPlayer(original, p, "2026-11-01T12:00:00Z");
  assert.equal(original.budgetEur, 750000);
  assert.equal(original.contracts.length, 0);
  assert.equal(signed.budgetEur, 750000 - p.marketValueEUR);
  assert.equal(financialSummary(signed).committedWagesEUR, p.monthlyWageEUR * p.contractMonths);
  assert.equal(signed.transactions.length, 1);
  assert.throws(() => signPlayer(signed, p));
  assert.deepEqual(parseCampaign(JSON.stringify(signed)), signed);
});

test("cash, full-term wage reserve and monthly wage cap are independently enforced", () => {
  const career = createCampaign("levice");
  const p = playerCatalog[0];
  assert.equal(signingAssessment({ ...career, budgetEur: p.marketValueEUR - 1 }, p).allowed, false);
  assert.equal(signingAssessment({ ...career, budgetEur: 120000 + p.marketValueEUR }, p).allowed, false);
  const highWage = { ...p, monthlyWageEUR: 21000 };
  assert.ok(signingAssessment(career, highWage).reasons.some((r) => r.includes("mzdový strop")));
});

test("ownership and market availability are independent between campaigns", () => {
  const a = createCampaign("levice"), b = createCampaign("kosice");
  const signed = signPlayer(a, playerCatalog[0]);
  assert.equal(searchPlayers(playerCatalog, signed.contracts.map((c) => c.playerId), EMPTY_FILTERS).length, 145);
  assert.equal(searchPlayers(playerCatalog, b.contracts.map((c) => c.playerId), EMPTY_FILTERS).length, 146);
  assert.equal(b.budgetEur, 750000);
});

test("foreign cap counts eligibility, not nationality; unknown reserves a foreign slot", () => {
  assert.equal(validateForeignSlots(Array(6).fill("foreign")).valid, true);
  assert.equal(validateForeignSlots(Array(7).fill("foreign")).valid, false);
  assert.equal(validateForeignSlots(Array(6).fill("unknown")).valid, true);
  assert.equal(validateForeignSlots(Array(7).fill("unknown")).valid, false);
  assert.equal(validateForeignSlots(["foreign", "unknown", "domestic"]).used, 2);
});

test("owning seven foreigners is allowed but nominating seven is not", () => {
  const players = Array.from({ length: 7 }, (_, i) => fixture(i));
  let career = createCampaign("komarno");
  for (const player of players) career = signPlayer(career, player);
  assert.equal(career.contracts.length, 7);
  assert.equal(validateMatchday(players.map((p) => p.id), career.contracts, players).valid, false);
  const ids = players.slice(0, 6).map((p) => p.id);
  assert.equal(validateMatchday(ids, career.contracts, players).valid, true);
  const nominated = confirmMatchday(career, ids, players);
  assert.deepEqual(nominated.confirmedMatchday, ids);
  assert.equal(nominated.budgetEur, career.budgetEur);
});

test("matchday rejects duplicates, non-owned, too few, too many, missing and injured players", () => {
  const players = Array.from({ length: 13 }, (_, i) => fixture(i, "domestic"));
  let career = createCampaign("komarno");
  for (const player of players) career = signPlayer(career, player);
  const ids = players.map((p) => p.id);
  assert.equal(validateMatchday(ids.slice(0, 4), career.contracts, players).valid, false);
  assert.equal(validateMatchday(ids, career.contracts, players).valid, false);
  assert.equal(validateMatchday([...ids.slice(0, 5), ids[0]], career.contracts, players).valid, false);
  assert.equal(validateMatchday(ids.slice(0, 5), [], players).valid, false);
  assert.equal(validateMatchday(ids.slice(0, 5), career.contracts, []).valid, false);
  const contracts = clone(career.contracts); contracts[0].injuryStatus = "injured";
  assert.equal(validateMatchday(ids.slice(0, 5), contracts, players).valid, false);
});

test("manual import validates provenance, shot totals, dates and source URLs", () => {
  assert.equal(validatePlayerCatalog(seed).players.length, 6);
  for (const mutate of [
    (s) => s.players.push(clone(s.players[0])),
    (s) => s.players[0].stats.twoPointMade = 999,
    (s) => s.players[0].birthDate = "2026-02-31",
    (s) => s.players[0].birthDate = "2099-01-01",
    (s) => s.players[0].sourceReferences[0].url = "javascript:alert(1)",
    (s) => s.players[0].sourceReferences = [],
    (s) => s.players[0].foreignPlayerStatus = { status: "domestic", sourceReferenceId: null },
    (s) => s.players[0].stats.points = -1,
    (s) => s.players[0].statsContext = null,
    (s) => { for (const ref of s.players[0].sourceReferences) ref.fields = ref.fields.filter((field) => field !== "birthDate"); },
    (s) => s.players[0].positions = ["invented"],
  ]) {
    const invalid = clone(seed); mutate(invalid); assert.throws(() => validatePlayerCatalog(invalid));
  }
});

test("JSON and quoted CSV imports preserve null and real verified zero distinctly", () => {
  assert.equal(importPlayerText(JSON.stringify(seed), "json").players[0].stats.freeThrowMade, 0);
  const csv = readFileSync(new URL("../docs/player-import.csv", import.meta.url), "utf8");
  const result = importPlayerText(csv, "csv");
  assert.equal(result.players[0].id, "peter-kovacik");
  assert.ok(STAT_KEYS.every((key) => result.players[0].stats[key] === null));
  assert.deepEqual(parseCSV('id,note\na,"line one\nline ""two"""'), [{ id: "a", note: 'line one\nline "two"' }]);
  assert.throws(() => parseCSV('id,name\na,"unterminated'));
});

test("search excludes only local owned IDs and handles accents, unknown ages and filters", () => {
  assert.equal(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, search: "BOLEK" })[0].id, "lukas-bolek");
  assert.equal(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, search: "kovacik" })[0].id, "peter-kovacik");
  assert.ok(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, minAge: "18" }).every((p) => p.birthDate !== null));
  assert.ok(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, nationality: "unknown" }).every((p) => p.nationality === null));
  assert.equal(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, maxWage: "1" }).length, 0);
  assert.equal(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, minOverall: "99" }).length, 0);
  assert.ok(searchPlayers(playerCatalog, [], { ...EMPTY_FILTERS, position: "C" }).every((p) => p.positions.includes("C")));
});

test("save parser rejects duplicate contracts, mismatched ledger and tampered finances", () => {
  const signed = signPlayer(createCampaign("levice"), playerCatalog[0]);
  const duplicate = clone(signed); duplicate.contracts.push(clone(duplicate.contracts[0]));
  assert.equal(parseCampaign(JSON.stringify(duplicate)), null);
  const altered = clone(signed); altered.budgetEur = 750000;
  assert.equal(parseCampaign(JSON.stringify(altered)), null);
  const ledger = clone(signed); ledger.transactions = [];
  assert.equal(parseCampaign(JSON.stringify(ledger)), null);
});

test("versioned rating and price snapshot prevents unintended model drift", () => {
  const first = playerCatalog.find(p => p.id === "lukas-bolek");
  assert.deepEqual([first.overallRating, first.potential, first.marketValueEUR, first.monthlyWageEUR], [76, null, 22900, 2340]);
  assert.ok(playerCatalog.every(p => p.modelVersion === "sbl-percentiles-1.0"));
});
