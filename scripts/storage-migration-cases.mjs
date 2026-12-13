export async function checkMigrationCases({ id, fixtures }) {
  const { IndexedDBCareerRepository, ProductionCareerStorage } = globalThis.sblStorageTest;
  const key = "sbl-manager:campaign:v2";
  const old = "sbl-manager:demo-club:v1";
  const backupKey = "sbl-manager:backup:league-v1:fixture";
  const fence = "sbl-manager:indexeddb-cutover:v1";
  function ensure(condition, message) { if (!condition) throw new Error(message); }
  function same(actual, expected, message) { ensure(JSON.stringify(actual) === JSON.stringify(expected), message); }
  async function rejects(action, code) {
    try { await action; } catch (error) {
      ensure((error.code ?? error.message) === code, `Expected ${code}, got ${error.code ?? error.message}`);
      return;
    }
    throw new Error(`Expected ${code}`);
  }
  function seed(raw, legacy) {
    localStorage.removeItem(fence);
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
    if (legacy) localStorage.setItem(old, legacy);
    else localStorage.removeItem(old);
    localStorage.setItem(backupKey, "exact backup bytes");
  }
  function manager(name, source = localStorage) {
    const repo = new IndexedDBCareerRepository(id + "-migration-" + name);
    return { repo, storage: new ProductionCareerStorage(repo, source) };
  }

  for (const { name, raw, legacy, expected } of fixtures) {
    seed(raw, legacy);
    const { repo, storage } = manager(name);
    same(await storage.load(), { phase: "migration-required", resuming: false }, name);
    same((await storage.migrate()).career, expected, name + " migration equality");
    same(await repo.loadCareer(expected.careerId), expected, name + " persisted equality");
    same((await storage.migrate()).career, expected, name + " idempotent");
    ensure((await repo.listCareers()).length === 1, name + " duplicated");
    same(localStorage.getItem(key), raw, name + " original");
    same(localStorage.getItem(old), legacy ?? null, name + " demo original");
    same(localStorage.getItem(backupKey), "exact backup bytes", name + " backup");
    await repo.close();
  }

  const { raw, expected } = fixtures[0];
  for (let step = 1; step <= 9; step++) {
    seed(raw);
    const label = "stop-" + step;
    const first = manager(label);
    await rejects(first.storage.migrate(current => {
      if (current === step) throw new Error("interrupt");
    }), "interrupt");
    await first.repo.close();
    const restarted = manager(label);
    const pending = await restarted.repo.readProduction();
    same(pending?.phase, step >= 9 ? "active" : step >= 4 ? "copying" : undefined, label + " marker");
    same((await restarted.storage.migrate()).career, expected, label + " recovered exact revision");
    ensure((await restarted.repo.listCareers()).length === 1, label + " duplicates");
    await restarted.repo.close();
  }

  seed(raw);
  const a = manager("race"), b = manager("race");
  const outcomes = await Promise.allSettled([a.storage.migrate(), b.storage.migrate()]);
  ensure(outcomes.some(result => result.status === "fulfilled"), "migration race has a winner");
  ensure(outcomes.every(result => result.status === "fulfilled" || result.reason.code === "conflict"), "migration race explicit conflict");
  const current = (await b.storage.load()).career;
  const transform = career => ({ ...career, revision: career.revision + 1 });
  const request = (requestId, command) => ({ version: 1, requestId, expectedRevision: current.revision, command });
  await rejects(a.storage.command(current, request("invalid", { type:"advanceGameDay", mode:"day", xp:100 })), "Neplatný herný príkaz.");
  same(await b.repo.loadCareer(current.careerId), current, "invalid typed command has no durable effects");
  const writes = await Promise.allSettled([
    a.storage.command(current, request("writer-a", { type:"markScoutingRead" })),
    b.storage.command(current, request("writer-b", { type:"markScoutingRead" })),
  ]);
  ensure(writes.filter(result => result.status === "fulfilled").length === 1, "one live writer");
  ensure(writes.some(result => result.status === "rejected" && result.reason.code === "conflict"), "one stale writer");
  await rejects(a.storage.create("inter", current), "conflict");
  const fresh = (await b.storage.load()).career;
  const newCareer = (await a.storage.create("inter", fresh)).career;
  await rejects(b.storage.mutate(fresh, transform), "conflict");
  same((await b.storage.load()).career, newCareer, "selection synchronized");
  ensure((await a.repo.listCareers()).length === 2, "replacement preserves previous career");
  same(localStorage.getItem(key), raw, "live writes preserve source");
  localStorage.setItem(key, JSON.stringify(transform(expected)));
  await rejects(a.storage.load(), "legacy-conflict");
  await rejects(b.storage.mutate(newCareer, transform), "legacy-conflict");
  same(await a.repo.loadCareer(newCareer.careerId), newCareer, "late legacy write never updates IndexedDB");
  same(JSON.parse(a.storage.exportLegacy()).entries[key], localStorage.getItem(key), "independent original export");
  ensure(JSON.parse(await b.storage.exportIndexedDB()).format === "sbl-manager-career", "independent IDB export");
  await Promise.all([a.repo.close(), b.repo.close()]);

  seed(raw);
  const res = manager("changed-mid-copy");
  await rejects(res.storage.migrate(step => {
    if (step === 7) localStorage.setItem(key, JSON.stringify(transform(expected)));
  }), "legacy-conflict");
  same((await res.repo.readProduction()).phase, "copying", "never activate divergent legacy");
  same(await res.repo.loadCareer(expected.careerId), expected, "staged copy preserved");
  await rejects(res.storage.load(), "legacy-conflict");
  await res.repo.close();

  seed("{broken json");
  const bad = manager("bad-source");
  await rejects(bad.storage.migrate(), "invalid-data");
  ensure((await bad.repo.listCareers()).length === 0, "no career from corrupt source");
  same(JSON.parse(bad.storage.exportLegacy()).entries[key], "{broken json", "export raw invalid source");
  await bad.repo.close();

  seed(raw);
  const failed = manager("quota-fence", {
    getItem: name => localStorage.getItem(name),
    setItem() { throw new DOMException("Test quota", "QuotaExceededError"); },
  });
  await rejects(failed.storage.migrate(), "quota");
  same((await failed.repo.readProduction()).phase, "copying", "quota does not activate");
  const recovered = manager("quota-fence");
  same((await recovered.storage.migrate()).career, expected, "retry after original fence quota");
  const lost = manager("database-missing");
  await rejects(lost.storage.load(), "legacy-conflict");
  await Promise.all([failed.repo.close(), recovered.repo.close(), lost.repo.close()]);

  seed(raw);
  const aborted = manager("activation-abort");
  const put = IDBObjectStore.prototype.put;
  try {
    IDBObjectStore.prototype.put = function (row, key) {
      const request = put.call(this, row, key);
      if (this.name === "production" && row.phase === "active") {
        request.addEventListener("success", () => this.transaction.abort(), { once: true });
      }
      return request;
    };
    await rejects(aborted.storage.migrate(), "aborted");
  } finally { IDBObjectStore.prototype.put = put; }
  same((await aborted.repo.readProduction()).phase, "copying", "aborted activation rolled back");
  same((await aborted.storage.migrate()).career, expected, "recovered after aborted activation");
  await aborted.repo.close();

  seed(null);
  const empty = manager("new");
  same(await empty.storage.load(), { phase: "empty" }, "empty initial database");
  const created = (await empty.storage.create("levice", null)).career;
  same(created.budgetEur, 750000, "new career budget");
  same((await empty.storage.load()).career, created, "new career persisted");
  same(localStorage.getItem(key), null, "new career never written to localStorage");
  await empty.repo.close();
  return { fixtures: fixtures.map(x => x.name), interruptedSteps: 9, additional:
    ["racing connections", "stale writes and replacements", "late and mid-copy legacy writes", "damaged source",
      "raw export", "quota failure", "missing IndexedDB with cutover fence", "native activation abort", "new career"] };
}
