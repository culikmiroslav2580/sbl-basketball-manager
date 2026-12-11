import assert from "node:assert/strict";

export async function checkStorageStressFailures(browser, origin, name, complete, beforeLeague) {
  const context = await browser.newContext();
  try {
    const pages = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all(pages.map(page => page.goto(origin)));
    await Promise.all(pages.map(page => page.evaluate(name => {
      const { IndexedDBCareerRepository, ProductionCareerStorage, CareerManager, assignTraining } = globalThis.sblStorageTest;
      const repo = new IndexedDBCareerRepository(name);
      const production = new ProductionCareerStorage(repo, localStorage);
      const manager = new CareerManager(repo);
      const update = (career, plan) => assignTraining(career, [career.contracts[0].playerId], { plan, intensity: "low" });
      globalThis.stress = { repo, production, manager, update };
    }, name)));
    const [first, second] = pages;
    const initial = await first.evaluate(async complete => {
      const { repo } = globalThis.stress;
      const { copyCareer } = globalThis.sblStorageTest;
      const a = copyCareer(complete, "Stress A", "stress-a");
      const b = copyCareer(complete, "Stress B", "stress-b");
      await repo.createCareer(a);
      await repo.createCareer(b);
      return [a, b];
    }, complete);
    const save = (page, [career, plan]) => page.evaluate(async ([career, plan]) => {
      const { repo, update } = globalThis.stress;
      try {
        await repo.saveCareer(update(career, plan), career.revision);
        return "saved";
      } catch (error) { return error.code; }
    }, [career, plan]);
    assert.deepEqual((await Promise.all([save(first, [initial[0], "recovery"]), save(second, [initial[0], "balanced"])])).sort(),
      ["conflict", "saved"]);
    assert.equal(await save(first, [initial[0], "physical"]), "conflict");
    const aId = initial[0].careerId;
    const bId = initial[1].careerId;
    const a = await first.evaluate(id => globalThis.stress.repo.loadCareer(id), aId);
    assert.deepEqual(await Promise.all([save(first, [a, "physical"]), save(second, [initial[1], "recovery"])]), ["saved", "saved"]);

    // Hold a real production action after it reads the active pointer but before it starts its write.
    const action = first.evaluate(async aId => {
      const { repo, production, update } = globalThis.stress;
      const a = await repo.loadCareer(aId);
      await production.select(a);
      const original = repo.saveProduction.bind(repo);
      repo.saveProduction = async (...args) => {
        await new Promise(resolve => { globalThis.releaseDelayedSave = resolve; });
        return original(...args);
      };
      try {
        await production.mutate(a, career => update(career, "shooting"));
        return "saved";
      } catch (error) { return error.code; }
      finally { repo.saveProduction = original; }
    }, aId);
    await first.waitForFunction(() => !!globalThis.releaseDelayedSave);
    await second.evaluate(async bId => {
      const { repo, production } = globalThis.stress;
      await production.select(await repo.loadCareer(bId));
    }, bId);
    await first.evaluate(() => globalThis.releaseDelayedSave());
    assert.equal(await action, "conflict");

    const checks = await second.evaluate(async ({ aId, bId, beforeLeague, name }) => {
      const { repo, manager, update } = globalThis.stress;
      const { copyCareer, projectCareer } = globalThis.sblStorageTest;
      const a = await repo.loadCareer(aId), b = await repo.loadCareer(bId);
      if (a.revision !== 2 || b.revision !== 1) throw new Error("independent revision counters or delayed action changed");
      const unchanged = async () => {
        if (JSON.stringify(await repo.loadCareer(aId)) !== JSON.stringify(a)
          || JSON.stringify(await repo.loadCareer(bId)) !== JSON.stringify(b)
          || (await repo.listCareers()).length !== 2) throw new Error("partial state after failed write");
      };
      const portable = await manager.export(aId);
      const backup = await manager.backup(a);
      async function quota(method, store, action) {
        const original = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function (...args) {
          if (this.name === store) throw new DOMException("Test quota", "QuotaExceededError");
          return original.apply(this, args);
        };
        try {
          await action();
          throw new Error("quota injection did not stop the write");
        } catch (error) {
          if (error.code !== "quota" || !/dostatok miesta/.test(error.message)) throw error;
        } finally { IDBObjectStore.prototype[method] = original; }
        await unchanged();
      }
      await quota("put", "activeState", () => repo.saveCareer(update(a, "defense"), a.revision));
      await quota("add", "backups", () => manager.backup(a));
      await quota("put", "activeState", () => manager.duplicate(a, "Quota copy"));
      await quota("put", "activeState", () => manager.import(portable, "Quota import"));
      // Test fresh import as well as the conflicting-identity copy.
      const transfer = await globalThis.sblStorageTest.encodeTransfer(globalThis.sblStorageTest.makeSnapshot(copyCareer(a, "Fresh import", "fresh")));
      await quota("put", "activeState", () => manager.import(transfer));
      await quota("put", "activeState", () => manager.restore(a, backup.backupId));

      // Restoring an older snapshot removes no-longer-applicable projection rows.
      const earlier = copyCareer(beforeLeague, "Projection rollback", "timeline");
      await repo.createCareer(earlier);
      const point = await repo.createBackup(earlier.careerId, earlier.revision);
      const later = { ...copyCareer(a, earlier.name, earlier.careerId), revision: 1 };
      await repo.saveCareer(later, 0);
      await repo.restoreBackup(point.backupId, 1);
      const expected = projectCareer(earlier);
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        for (const [store, items] of Object.entries(expected)) {
          const actual = await new Promise((resolve, reject) => {
            const tx = db.transaction(store, "readonly");
            const request = tx.objectStore(store).index("byCareerSeason").getAll([earlier.careerId, earlier.season]);
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error);
          });
          const canonical = rows => rows.map(row => JSON.stringify(row)).sort().join("\n");
          if (canonical(actual) !== canonical(items)) throw new Error("stale or missing projection in " + store);
        }
      } finally { db.close(); }
      return ["same and different career writes in two pages", "stale and delayed write after switch",
        "quota on save, backup, copy, fresh import, conflict import and restore", "exact indexes after restoring earlier season state"];
    }, { aId, bId, beforeLeague, name });
    return checks;
  } finally { await context.close(); }
}
