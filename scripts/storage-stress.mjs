export async function measureStorageScenario({ name, complete, count, repeats }) {
  const { IndexedDBCareerRepository, ProductionCareerStorage, CareerManager, copyCareer, assignTraining, makeSnapshot, encodeTransfer, checksum, initializeAccounting, initializeCommercial, initializeTransfers, activateEconomyRules } =
    globalThis.sblStorageTest;
  const repo = new IndexedDBCareerRepository(name);
  const production = new ProductionCareerStorage(repo, localStorage);
  const manager = new CareerManager(repo);
  const encoder = new TextEncoder();
  const bytes = text => encoder.encode(text).byteLength;
  const careerId = index => `stress-${String(index).padStart(3, "0")}`;
  function assert(value, label) { if (!value) throw new Error(label); }
  const population = new Map();
  let payloadBytes = 0;
  let target;
  for (let index = 0; index < count; index++) {
    const career = initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(copyCareer(complete, `Stress ${index}`, careerId(index))))));
    const payload = JSON.stringify(career);
    payloadBytes += bytes(payload);
    population.set(career.careerId, await checksum(payload));
    await repo.createCareer(career);
    if (index === 0) target = career;
  }
  await production.select(target);
  const estimate = await navigator.storage?.estimate?.();
  const original = JSON.stringify(target);
  const portfolio = {};
  const rawOpen = IDBFactory.prototype.open;
  const rawTransaction = IDBDatabase.prototype.transaction;
  const writes = Object.fromEntries(["put", "add", "delete"].map(method => [method, IDBObjectStore.prototype[method]]));
  const projectionNames = new Set(["matchArchives", "financialRecords", "playerInstances", "seasonArchives"]);
  IDBFactory.prototype.open = function (...args) {
    const start = performance.now();
    const request = rawOpen.apply(this, args);
    request.addEventListener("success", () => { if (globalThis.sblTiming) globalThis.sblTiming.db += performance.now() - start; });
    return request;
  };
  IDBDatabase.prototype.transaction = function (...args) {
    const start = performance.now();
    const tx = rawTransaction.apply(this, args);
    tx.addEventListener("complete", () => { if (globalThis.sblTiming) globalThis.sblTiming.db += performance.now() - start; });
    return tx;
  };
  for (const [method, originalMethod] of Object.entries(writes)) {
    IDBObjectStore.prototype[method] = function (...args) {
      if (globalThis.sblTiming && projectionNames.has(this.name)) globalThis.sblTiming.indexWrites++;
      return originalMethod.apply(this, args);
    };
  }
  async function measure(label, record, task) {
    const sample = { db: 0, validationSerialization: 0, projection: 0, indexWrites: 0 };
    globalThis.sblTiming = sample;
    const start = performance.now();
    try {
      const result = await task();
      if (record) (portfolio[label] ??= []).push({ ...sample, total: performance.now() - start });
      return result;
    } finally { globalThis.sblTiming = null; }
  }
  async function clearAuditBackups() {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction("backups", "readwrite");
        tx.objectStore("backups").clear();
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  try {
    for (let index = -2; index < repeats; index++) {
      const record = index >= 0;
      await repo.close();
      await measure("open", record, () => repo.checkAvailability());
      const live = await measure("load", record, () => repo.loadCareer(target.careerId));
      assert(JSON.stringify(live) === JSON.stringify({ ...target, revision: live.revision }), "full snapshot after reload");
      const backup = await measure("backup", record, () => manager.backup(live));
      const transform = career => assignTraining(career, [career.contracts[0].playerId], { plan: "recovery", intensity: "low" });
      const expected = transform(live);
      await measure("save", record, () => production.mutate(live, transform));
      const saved = await repo.loadCareer(target.careerId);
      assert(JSON.stringify(saved) === JSON.stringify(expected), "saved training action round-trip");
      await measure("restore", record, () => manager.restore(saved, backup.backupId));
      const restored = await repo.loadCareer(target.careerId);
      assert(JSON.stringify(restored) === JSON.stringify({ ...target, revision: restored.revision }), "full restored snapshot");
      const next = count === 1 ? restored : await repo.loadCareer(careerId(1));
      await measure("switch", record, () => production.select(next));
      await production.select(restored);
      const exported = await measure("export", record, () => manager.export(restored.careerId));
      assert(JSON.parse(exported).payload === JSON.stringify(restored), "exact export");
      const incoming = copyCareer(target, "Stress import", `incoming-${index}`);
      const file = await encodeTransfer(makeSnapshot(incoming));
      await measure("import", record, () => manager.import(file));
      assert(JSON.stringify(await repo.loadCareer(incoming.careerId)) === JSON.stringify(incoming), "exact import");
      await repo.deleteCareer(incoming.careerId, incoming.revision);
      await clearAuditBackups();
    }
    const final = await repo.loadCareer(target.careerId);
    population.set(target.careerId, await checksum(JSON.stringify({ ...target, revision: final.revision })));
    assert((await repo.listCareers()).length === count, "correct population");
    for (const [id, digest] of population) {
      assert(await checksum(JSON.stringify(await repo.loadCareer(id))) === digest, `full end-of-test equality ${id}`);
    }
  } finally {
    IDBFactory.prototype.open = rawOpen;
    IDBDatabase.prototype.transaction = rawTransaction;
    Object.assign(IDBObjectStore.prototype, writes);
    await repo.close();
  }
  function stats(series) {
    const sorted = series.slice().sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return { median: (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2,
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1], max: sorted.at(-1) };
  }
  const timings = Object.fromEntries(Object.entries(portfolio).map(([label, samples]) =>
    [label, Object.fromEntries(Object.keys(samples[0]).filter(key => key !== "measuring").map(key => [key, stats(samples.map(sample => sample[key]))]))]));
  return { count, repeats, payloadBytes, singleExportBytes: bytes(await encodeTransfer(makeSnapshot(JSON.parse(original)))),
    originEstimate: estimate ?? null, verifiedSnapshots: population.size, timings };
}
