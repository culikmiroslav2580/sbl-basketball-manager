import { checkGraduationUI } from "./academy-graduation-browser.mjs";
import assert from "node:assert/strict";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import ts from "typescript";
import { load, playLeague, preparedCareer, preseason, repairInjuryLineup } from "./audit-league-season.mjs";
import { measureLongTermStorage } from "./long-term-storage.mjs";
import { measureSeasonArchives } from "./season-archive-stress.mjs";
import { checkRetirementStorage, checkRolloverStorage, checkRolloverUI } from "./rollover-browser.mjs";
import { checkSeasonArchives, checkSeasonArchiveUI } from "./season-archive-browser.mjs";
import { checkTransferStorage, checkTransferUI } from "./transfer-browser.mjs";
import { checkCommercialStorage, checkCommercialUI } from "./commercial-browser.mjs";
import { checkPayrollStorage, checkPayrollUI } from "./payroll-browser.mjs";
import { checkStorageStressFailures } from "./storage-stress-failures.mjs";
import { measureStorageScenario } from "./storage-stress.mjs";
import { checkCareerManager } from "./career-manager-cases.mjs";
import { checkCareerManagerUI } from "./career-manager-ui.mjs";
import { checkMigrationCases } from "./storage-migration-cases.mjs";
import { checkProductionStorageUI } from "./storage-production-ui.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const require = createRequire(import.meta.url);
const { createBaseCampaign, legacyCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { seasonHistory } = load("../src/lib/competition/season-history.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { playerWellbeing } = load("../src/lib/players/wellbeing-state.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");

function careerFixtures() {
  const cases = [];
  let career = preparedCareer("levice", "sbl-storage-5.3.1");
  career = assignTraining(career, career.contracts.map(c => c.playerId), { plan: "shooting", intensity: "medium" });
  const capture = (name, state) => {
    const raw = JSON.stringify(state);
    const expected = parseCampaign(raw);
    assert.deepEqual(expected, JSON.parse(raw));
    cases.push({ name, raw, expected });
  };
  capture("before-first-match", career);
  career = advanceGameTime(career, "event");
  career = playNextMatch(repairInjuryLineup(career), nextScheduledMatch(career).fixtureId, playerCatalog);
  capture("preparation", career);
  career = preseason(career);
  career = hireCoach(career, coachCatalog.find(c => c.role === "shooting" && c.quality === 39).id, career.calendar.day);
  career = enterLeague(career);
  for (let round = 0; round < totalRounds; round++) {
    career = playLeague(career);
    if (round === 9) capture("regular-season", career);
  }
  career = enterPostseason(career);
  career = playoffDay(career);
  capture("during-playoffs", career);
  while (!postseasonView(career).champion) career = playoffDay(career);
  assert.ok(career.staff.hires.length && career.postseason.games.length);
  assert.ok(career.contracts.some(c => c.instance.development?.training?.trainingXp > 0));
  capture("completed-season", career);
  return cases;
}

// Use the existing TypeScript compiler to load the actual adapter in the browser.
// The test graph contains only local TypeScript and JSON modules.
function browserBundle(entries) {
  const modules = new Map();
  function visit(path) {
    if (modules.has(path)) return modules.get(path).id;
    const id = modules.size;
    const entry = { id, source: "" };
    modules.set(path, entry);
    const raw = readFileSync(path, "utf8");
    if (extname(path) === ".json") entry.source = `module.exports = ${raw};`;
    else {
      const compiled = ts.transpileModule(raw, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
      }).outputText;
      const moduleRequire = createRequire(path);
      entry.source = compiled.replace(/require\("([^"]+)"\)/g, (_, specifier) => {
        assert.ok(specifier.startsWith("."), `Unexpected external browser dependency: ${specifier}`);
        return `load(${visit(moduleRequire.resolve(specifier))})`;
      });
      if (process.env.SBL_STORAGE_STRESS) {
        const timings = path.endsWith("/career-transfer.ts") ? { makeSnapshot: "validationSerialization", readSnapshot: "validationSerialization" }
          : path.endsWith("/career-state.ts") ? { parseCampaign: "validationSerialization" }
            : path.endsWith("/indexeddb-schema.ts") ? { projectCareer: "projection" } : {};
        entry.source += `
for (const [name, metric] of Object.entries(${JSON.stringify(timings)})) {
          const fn = exports[name];
          exports[name] = (...args) => {
            const sample = globalThis.sblTiming;
            if (!sample || sample.measuring) return fn(...args);
            sample.measuring = true;
            const start = performance.now();
            try { return fn(...args); }
            finally { sample[metric] += performance.now() - start; sample.measuring = false; }
          };
        }`;
      }
    }
    return id;
  }
  const ids = entries.map(visit);
  const factories = Array.from(modules.values(), ({ source }) => `function(module, exports, load) {\n${source}\n}`);
  return `(() => {
    const modules = [${factories.join(",\n")}];
    const cache = [];
    function load(id) {
      if (cache[id]) return cache[id].exports;
      const module = cache[id] = { exports: {} };
      modules[id](module, module.exports, load);
      return module.exports;
    }
    globalThis.sblStorageTest = Object.assign({}, ...${JSON.stringify(ids)}.map(load));
  })();`;
}

const root = fileURLToPath(new URL("../src/lib/storage/", import.meta.url));
const bundle = browserBundle(["indexeddb-career-repository.ts", "browser-storage.ts", "production-career.ts", "career-manager.ts", "career-copy.ts", "career-transfer.ts", "indexeddb-schema.ts", "../players/training.ts", "../payroll.ts", "../daily-events.ts", "../commercial.ts", "../players/transfers.ts", "../economy-version.ts", "season-archive.ts", "../competition/season-rollover.ts"].map(name => resolve(root, name)));
const fixtures = careerFixtures();
const complete = fixtures.at(-1).expected;
const injuryEntries = [complete, ...complete.world.clubs].flatMap(team => team.contracts)
  .reduce((sum, contract) => sum + playerWellbeing(contract)[7].length, 0);
assert.ok(injuryEntries > 0, "representative fixture includes injury history");
const startedAt = "2026-09-24T00:00:00.000Z";
const small = createBaseCampaign("levice", "sbl-storage-small", startedAt);
const v2Source = JSON.stringify({ version: 2, mode: "campaign", clubId: "inter", season: small.season, budgetEur: 612345, startedAt });
const { calendar: discarded, ...withoutCalendar } = small;
assert.ok(discarded);
const v3LegacySource = JSON.stringify(withoutCalendar);
fixtures.push(
  { name: "v3-without-calendar", raw: v3LegacySource, expected: parseCampaign(v3LegacySource) },
  { name: "v2", raw: v2Source, expected: parseCampaign(v2Source) },
  { name: "demo-club-v1", raw: null, legacy: "levice", expected: legacyCampaign("levice") },
);
const growth = Object.fromEntries(["simulation", "world", "league", "postseason", "contracts", "playerMarket", "staff", "economy", "transactions", "calendar"].map(key =>
  [key, Buffer.byteLength(JSON.stringify(complete[key] ?? null))]));
const bytes = Buffer.byteLength(JSON.stringify(complete));
console.log(JSON.stringify({ completeSeason: { bytes, growth, injuryEntries, fixtures: 20 + complete.world.games.length + complete.league.games.length + complete.postseason.games.length } }));

const server = createServer((request, response) => {
  if (request.url === "/adapter.js") response.writeHead(200, { "Content-Type": "text/javascript" }).end(bundle);
  else if (process.env.SBL_LONG_STORAGE && /^\/long-term\/(1|5|10|20)\.sblsave$/.test(request.url)) {
    const file=resolve(process.env.SBL_LONG_STORAGE,`career-${request.url.split("/").at(-1)}`);
    if (existsSync(file)) createReadStream(file).pipe(response);
    else response.writeHead(404).end();
  }
  else response.writeHead(200, { "Content-Type": "text/html" }).end('<!doctype html><meta charset="utf-8"><script src="/adapter.js"></script>');
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});

let browser;
try {
  const playwright = require(process.env.SBL_PLAYWRIGHT_MODULE ?? "playwright");
  const browserName = process.env.SBL_STORAGE_BROWSER ?? "chromium";
  const executablePath = process.env.SBL_STORAGE_BROWSER_PATH;
  browser = await playwright[browserName].launch({ executablePath });
  const page = await browser.newPage();
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin);
  const id = `sbl-manager-test-${randomUUID()}`;
  if (process.env.SBL_LONG_STORAGE) {
    const years=(process.env.SBL_LONG_STORAGE_YEARS??"1,5,10,20").split(",").map(Number);
    assert.ok(years.every(year=>[1,5,10,20].includes(year)));
    for (const year of years) {
      const context=await browser.newContext();
      try {
        const tab=await context.newPage();
        await tab.goto(origin);
        const result=await tab.evaluate(measureLongTermStorage,{ url:`/long-term/${year}.sblsave`, name:id+"-"+year,year,repeats:10 });
        console.log(JSON.stringify({browser:browser.version(),...result}));
      } finally { await context.close(); }
    }
  } else if (process.env.SBL_ARCHIVE_STRESS) {
    const counts = (process.env.SBL_ARCHIVE_COUNTS ?? "1,5,10,20,50").split(",").map(Number);
    const repeats = Number(process.env.SBL_ARCHIVE_REPEATS ?? 20);
    assert.ok(counts.every(count => Number.isInteger(count) && count > 0) && Number.isInteger(repeats) && repeats > 0);
    for (const count of counts) {
      const context = await browser.newContext();
      try {
        const target = await context.newPage();
        await target.goto(origin);
        const result = await target.evaluate(measureSeasonArchives, { name: id + "-synthetic", complete, count, repeats });
        console.log(JSON.stringify({ browser: browser.version(), ...result }));
      } finally { await context.close(); }
    }
  } else if (process.env.SBL_STORAGE_STRESS) {
    const counts = (process.env.SBL_STORAGE_STRESS_COUNTS ?? "1,5,10,20,50").split(",").map(Number);
    const repeats = Number(process.env.SBL_STORAGE_STRESS_REPEATS ?? 20);
    assert.ok(counts.every(count => Number.isInteger(count) && count > 0) && Number.isInteger(repeats) && repeats > 0);
    for (const count of counts) {
      const context = await browser.newContext();
      try {
        const target = await context.newPage();
        await target.goto(origin);
        const cdp = browserName === "chromium" ? await context.newCDPSession(target) : null;
        async function heap() {
          if (!cdp) return null;
          await cdp.send("HeapProfiler.collectGarbage");
          const { usedSize } = await cdp.send("Runtime.getHeapUsage");
          return usedSize;
        }
        const before = await heap();
        const result = await target.evaluate(measureStorageScenario, { name: id + "-stress", complete, count, repeats });
        console.log(JSON.stringify({ browser: browser.version(), ...result, heapAfterGC: { before, after: await heap() } }));
      } finally { await context.close(); }
    }
  } else {
  const result = await page.evaluate(async ({ id, small, complete }) => {
    const { IndexedDBCareerRepository, estimateCareerStorage, requestCareerPersistence } = globalThis.sblStorageTest;
    const repo = new IndexedDBCareerRepository(id);
    const independent = new IndexedDBCareerRepository(id);
    const imported = new IndexedDBCareerRepository(id + "-import");
    const checks = [];
    const ensure = (condition, label) => { if (!condition) throw new Error(label); };
    const equal = (a, b, label) => ensure(JSON.stringify(a) === JSON.stringify(b), label);
    async function rejects(action, code) {
      try { await action; } catch (error) {
        ensure(error.code === code, `Expected ${code}, received ${error.code}: ${error.message}`);
        return;
      }
      throw new Error(`Expected rejection ${code}`);
    }
    function open(name, version, upgrade) {
      return new Promise((accept, reject) => {
        const request = indexedDB.open(name, version);
        request.onerror = () => reject(request.error);
        request.onupgradeneeded = () => upgrade?.(request.result);
        request.onsuccess = () => accept(request.result);
      });
    }
    async function raw(name, stores, mode, action) {
      const db = await open(name);
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(stores, mode);
          const request = action(tx);
          tx.oncomplete = () => resolve(request.result);
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    }
    const next = ({ ...small, revision: 1 });
    const factory = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    try {
      Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
      await rejects(new IndexedDBCareerRepository(id + "-unavailable").checkAvailability(), "unavailable");
    } finally {
      if (factory) Object.defineProperty(globalThis, "indexedDB", factory);
      else delete globalThis.indexedDB;
    }
    localStorage.setItem("sbl-manager:campaign:v2", "untouched test sentinel");
    await repo.checkAvailability();
    await repo.createCareer(small);
    await repo.createCareer(complete);
    equal(await repo.loadCareer(small.careerId), small, "base career round trip");
    const loaded = await independent.loadCareer(complete.careerId);
    equal(loaded, complete, "completed season domain snapshot");
    ensure((await repo.listCareers()).length === 2, "independent careers");
    await rejects(repo.createCareer(small), "conflict");
    const allMatches = await raw(id, ["matchArchives"], "readonly", tx =>
      tx.objectStore("matchArchives").index("byCareerSeason").getAll([complete.careerId, complete.season]));
    equal(allMatches.length, 20 + complete.world.games.length + complete.league.games.length + complete.postseason.games.length, "all fixture references");
    const pick = complete.postseason.games[0].id;
    const playoff = await raw(id, ["matchArchives"], "readonly", tx => tx.objectStore("matchArchives").index("byFixture").get(pick));
    ensure(playoff.fixtureId === pick && playoff.careerId === complete.careerId, "fixture index");
    const seasonRow = await raw(id, ["seasonArchives"], "readonly", tx => tx.objectStore("seasonArchives").get([complete.careerId, complete.season]));
    ensure(seasonRow.completed && seasonRow.champion, "completed season index");
    const projections = { matches: allMatches.length, seasons: 1 };
    for (const [label, store] of [["players", "playerInstances"], ["finance", "financialRecords"]]) {
      const rows = await raw(id, [store], "readonly", tx => tx.objectStore(store).index("byCareer").getAll(complete.careerId));
      ensure(rows.length > 0, store);
      projections[label] = rows.length;
    }
    checks.push("CRUD, independent careers, full season, and all projection indexes");

    const original = await repo.exportCareer(complete.careerId);
    await imported.importCareer(original);
    equal(await imported.loadCareer(complete.careerId), complete, "after export and import");
    await rejects(imported.importCareer(original), "conflict");
    await rejects(imported.importCareer("{"), "invalid-data");
    const envelope = JSON.parse(original);
    await rejects(imported.importCareer(JSON.stringify({ ...envelope, version: 999 })), "incompatible");
    await rejects(imported.importCareer(JSON.stringify({ ...envelope, payload: envelope.payload + " " })), "invalid-data");
    const badPayload = JSON.stringify({ ...complete, budgetEur: complete.budgetEur + 1 });
    const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(badPayload));
    const hash = Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, "0")).join("");
    await rejects(imported.importCareer(JSON.stringify({ ...envelope, payload: badPayload, checksum: hash })), "invalid-data");
    equal(await imported.loadCareer(complete.careerId), complete, "invalid import preserved data");
    checks.push("export/import integrity, incompatible version, domain validator, and create-only import");

    const backup = await repo.createBackup(small.careerId, small.revision);
    const outcomes = await Promise.allSettled([repo.saveCareer(next, small.revision), independent.saveCareer(next, small.revision)]);
    ensure(outcomes.filter(item => item.status === "fulfilled").length === 1, "one concurrent winner");
    ensure(outcomes.find(item => item.status === "rejected")?.reason.code === "conflict", "concurrent loser is stale");
    equal(await repo.loadCareer(small.careerId), next, "saved revision");
    await rejects(repo.saveCareer(next, 0), "conflict");
    await rejects(repo.createBackup(small.careerId, 0), "conflict");
    await rejects(repo.restoreBackup(backup.backupId, 0), "conflict");
    await rejects(repo.deleteCareer(small.careerId, 0), "conflict");
    checks.push("transactional revision CAS across two connections and stale writes");

    const storedBackup = await raw(id, ["backups"], "readonly", tx => tx.objectStore("backups").get(backup.backupId));
    await raw(id, ["backups"], "readwrite", tx => tx.objectStore("backups").put({ ...storedBackup, document: "{}" }));
    await rejects(repo.restoreBackup(backup.backupId, 1), "invalid-data");
    equal(await repo.loadCareer(small.careerId), next, "invalid restore preserved data");
    await raw(id, ["backups"], "readwrite", tx => tx.objectStore("backups").put(storedBackup));
    const restored = await repo.restoreBackup(backup.backupId, 1);
    equal(await repo.loadCareer(small.careerId), { ...small, revision: restored.revision }, "restore data");
    equal(restored.revision, 2, "restore revision");
    await repo.deleteCareer(small.careerId, restored.revision);
    ensure(await repo.loadCareer(small.careerId) === null, "tombstone hidden");
    ensure((await repo.listCareers()).length === 1, "deleted career omitted");
    const resurrected = await repo.restoreBackup(backup.backupId, null);
    equal(resurrected.revision, 3, "backup survives delete");
    await repo.deleteCareer(small.careerId, 3);
    const oldExport = await imported.createCareer(small).then(() => imported.exportCareer(small.careerId));
    equal((await repo.importCareer(oldExport)).revision, 4, "import resurrection prevents ABA");
    await rejects(repo.saveCareer(next, 0), "conflict");
    checks.push("backup integrity, restore, deletion, and monotonic identity across resurrection");

    const attempted = { ...complete, revision: complete.revision + 1 };
    const completeBackup = await repo.createBackup(complete.careerId, complete.revision);
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = put.apply(this, args);
      if (this.name === "activeState") {
        request.addEventListener("success", () => this.transaction.abort(), { once: true });
      }
      return request;
    };
    try {
      await rejects(repo.saveCareer(attempted, complete.revision), "aborted");
    } finally { IDBObjectStore.prototype.put = put; }
    equal(await repo.loadCareer(complete.careerId), complete, "explicit abort rolled back snapshot");
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "activeState") throw new DOMException("Test quota failure during state write", "QuotaExceededError");
      return put.apply(this, args);
    };
    try {
      await rejects(repo.saveCareer(attempted, complete.revision), "quota");
    } finally { IDBObjectStore.prototype.put = put; }
    equal(await repo.loadCareer(complete.careerId), complete, "quota rolled back snapshot");
    const protectedMatches = await raw(id, ["matchArchives"], "readonly", tx =>
      tx.objectStore("matchArchives").index("byCareerSeason").getAll([complete.careerId, complete.season]));
    equal(protectedMatches, allMatches, "both errors preserved projection rows");
    checks.push("native transaction abort and injected quota error after writes were queued");
    await repo.saveCareer(attempted, complete.revision);
    const fullRestore = await repo.restoreBackup(completeBackup.backupId, attempted.revision);
    equal(await repo.loadCareer(complete.careerId), { ...complete, revision: fullRestore.revision }, "complete backup preserves every field");
    checks.push("complete season save and backup restore");

    const state = await raw(id, ["activeState"], "readonly", tx => tx.objectStore("activeState").get(small.careerId));
    await raw(id, ["activeState"], "readwrite", tx => tx.objectStore("activeState").put({ ...state, payload: "{}" }));
    await rejects(repo.loadCareer(small.careerId), "invalid-data");
    await raw(id, ["activeState"], "readwrite", tx => tx.objectStore("activeState").put(state));
    checks.push("malformed active snapshot rejected without fallback");

    const legacy = id + "-v1";
    const v1 = await open(legacy, 1, db => {
      db.createObjectStore("careers", { keyPath: "careerId" }).createIndex("byUpdatedAt", "updatedAt");
      db.createObjectStore("activeState", { keyPath: "careerId" });
      const backups = db.createObjectStore("backups", { keyPath: "backupId" });
      backups.createIndex("byCareer", "careerId");
      backups.createIndex("byCareerRevision", ["careerId", "revision"]);
    });
    await raw(legacy, ["careers", "activeState"], "readwrite", tx => {
      tx.objectStore("careers").add({ ...small, seasonId: small.season, updatedAt: small.startedAt });
      return tx.objectStore("activeState").add({ careerId: small.careerId, revision: 0, payload: JSON.stringify(small) });
    });
    const upgraded = new IndexedDBCareerRepository(legacy);
    await rejects(upgraded.checkAvailability(), "blocked");
    v1.close();
    equal(await upgraded.loadCareer(small.careerId), small, "v1 snapshot preserved");
    await upgraded.saveCareer(next, 0);
    const v4 = await open(legacy);
    ensure(v4.version === 4 && v4.objectStoreNames.length === 11, "schema upgraded");
    v4.close();
    const newer = await open(legacy, 5);
    newer.close();
    await rejects(upgraded.checkAvailability(), "incompatible");
    checks.push("schema upgrade, blocked upgrade recovery, versionchange close, and downgrade refusal");

    await Promise.all([repo.close(), independent.close(), imported.close(), upgraded.close()]);
    ensure(localStorage.getItem("sbl-manager:campaign:v2") === "untouched test sentinel", "production localStorage remains isolated");
    checks.push("explicit unavailability and isolation from localStorage");
    return { loaded, checks, projections, exportBytes: new TextEncoder().encode(original).length,
      storageEstimateAvailable: (await estimateCareerStorage()) !== null, persistence: await requestCareerPersistence() };
  }, { id, small, complete });
  assert.deepEqual(result.loaded, complete);
  assert.deepEqual(seasonHistory(result.loaded), seasonHistory(complete));
  delete result.loaded;
  const migration = await page.evaluate(checkMigrationCases, { id, fixtures });
  console.log(JSON.stringify({ browser: browser.version(), ...result, migration }, null, 2));
  const { original, ...manager } = await page.evaluate(checkCareerManager, { id, complete });
  console.log(JSON.stringify({ manager }));
  console.log(JSON.stringify({ stressFailures: await checkStorageStressFailures(browser, origin, id + "-faults", complete, fixtures[0].expected) }));
  console.log(JSON.stringify({ archives: await page.evaluate(checkSeasonArchives, { id: id + "-archives", complete, fixtures: fixtures.slice(0,5) }) }));
  await checkRolloverStorage(page, id + "-rollover", complete);
  if (process.env.SBL_AGING_FIXTURE) await checkRetirementStorage(page, id + "-aging", readFileSync(process.env.SBL_AGING_FIXTURE, "utf8"));
  await checkPayrollStorage(page, id + "-payroll", fixtures[0].expected);
  await checkCommercialStorage(page, id + "-commercial", fixtures[1].expected);
  await checkTransferStorage(page, id + "-transfers", fixtures[0].expected);
  if (process.env.SBL_PREVIEW_URL) {
    await checkRolloverUI(browser, process.env.SBL_PREVIEW_URL, complete);
    await checkGraduationUI(browser, process.env.SBL_PREVIEW_URL);
    await checkSeasonArchiveUI(browser, process.env.SBL_PREVIEW_URL, complete, fixtures[0].expected);
    await checkTransferUI(browser, process.env.SBL_PREVIEW_URL);
    await checkCommercialUI(browser, process.env.SBL_PREVIEW_URL, fixtures[0].expected);
    await checkPayrollUI(browser, process.env.SBL_PREVIEW_URL, fixtures[0].expected);
    await checkProductionStorageUI(browser, process.env.SBL_PREVIEW_URL, fixtures[0].expected);
    await checkCareerManagerUI(browser, process.env.SBL_PREVIEW_URL, original);
  }
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
