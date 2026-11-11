import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { verifiedSeed } = load("../src/data/players/verified-seed.ts");
const playerCatalog = verifiedSeed.players;
const { reviewWorkingRows, inspectPlayerImport } = load("../src/lib/players/working-import.ts");
const { parseCSV, importPlayerText } = load("../src/lib/players/import.ts");
const csv = readFileSync(new URL("../src/data/players/imports/working-roster.csv", import.meta.url), "utf8");
const artifact = load("../src/data/players/imports/working-roster.json");
const rows = parseCSV(csv);
const review = () => reviewWorkingRows(structuredClone(rows), playerCatalog, artifact.sourceFile);
test("working artifact preserves original CSV, 146 rows and all eleven clubs", () => {
  assert.equal(createHash("sha256").update(csv).digest("hex"), artifact.sourceSha256);
  assert.deepEqual(rows, artifact.rows);
  const result = review();
  assert.equal(result.summary.total, 146);
  assert.equal(result.summary.clubs.length, 11);
  assert.equal(result.summary.linked, 6);
  assert.equal(result.summary.unlinked, 140);
  assert.deepEqual(result.summary.clubs.map(c => c.count).sort((a,b) => a-b), [11,13,13,13,13,13,13,14,14,14,15]);
  assert.equal(result.summary.captainsListed, 6);
  assert.equal(result.summary.captainsGameAssigned, 5);
});
test("working claims cannot overwrite sourced facts, ratings or economic values", () => {
  const before = JSON.stringify(playerCatalog);
  for (const candidate of review().candidates) {
    assert.equal(candidate.nationality, null);
    assert.equal(candidate.foreignPlayerStatus, "unknown");
    assert.equal(candidate.birthDate, null);
    assert.equal(candidate.heightCm, null);
    assert.deepEqual(candidate.positions, []);
    assert.ok(Object.values(candidate.stats).every(value => value === null));
    assert.equal(candidate.captainMetadata.applied, false);
  }
  assert.equal(JSON.stringify(playerCatalog), before);
  assert.deepEqual(review().candidates.filter(c => c.linkedPlayerId).map(c => c.linkedPlayerId).sort(), playerCatalog.map(p => p.id).sort());
});
test("bad IDs, clubs, verification claims and captain metadata are rejected", () => {
  for (const patch of [{player_id: rows[1].player_id}, {club:"Neznámy klub"}, {stats_verified:"true"}, {stats_verified:"yes"}, {captain_in_game:"yes"}, {captain_wage_multiplier:"NaN"}, {name:rows[1].name}]) {
    const edited = structuredClone(rows); Object.assign(edited[0], patch);
    assert.throws(() => reviewWorkingRows(edited, playerCatalog, "test.csv"));
  }
});
test("working imports stay separate and never fuzzy-match identities", () => {
  assert.equal(inspectPlayerImport(csv,"csv",playerCatalog,"test.csv").kind,"working-roster");
  assert.throws(() => importPlayerText(csv,"csv"), /pracovný CSV/);
  const edited = structuredClone(rows);
  const bolek = edited.find(row => row.name === "Lukáš Bolek");
  bolek.name = "Lukáš Bolek iný";
  assert.equal(reviewWorkingRows(edited,playerCatalog,"test.csv").summary.linked,5);
});
