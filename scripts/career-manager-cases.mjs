export async function checkCareerManager({ id, complete }) {
  const { IndexedDBCareerRepository, ProductionCareerStorage, CareerManager, copyCareer } = globalThis.sblStorageTest;
  const repo = new IndexedDBCareerRepository(id + "-manager");
  const manager = new CareerManager(repo);
  const production = new ProductionCareerStorage(repo, localStorage);
  localStorage.removeItem("sbl-manager:indexeddb-cutover:v1");
  localStorage.removeItem("sbl-manager:campaign:v2");
  localStorage.removeItem("sbl-manager:demo-club:v1");

  function ensure(value, label) { if (!value) throw new Error(label); }
  function same(a, b, label) { ensure(JSON.stringify(a) === JSON.stringify(b), label); }
  async function rejects(action, code) {
    try { await action; } catch (error) { ensure(error.code === code, `Expected ${code}, got ${error.code}`); return; }
    throw new Error(`Expected ${code}`);
  }
  await repo.createCareer(complete);
  const original = await manager.export(complete.careerId);
  let current = complete;
  for (let n = 1; n <= 4; n++) current = (await production.create("levice", n === 1 ? null : current, "Slot " + n)).career;
  const slots = await manager.list();
  ensure(slots.length === 5 && new Set(slots.map(slot => slot.careerId)).size === 5, "five independent slots");
  const previous = current;
  await production.select(complete);
  await rejects(production.mutate(previous, state => ({ ...state, revision: state.revision + 1 })), "conflict");
  const duplicated = await manager.duplicate(complete, "Complete clone");
  const clone = await repo.loadCareer(duplicated.careerId);
  ensure(clone.contracts.every((contract, n) => contract.instance.id !== complete.contracts[n].instance.id), "new player identities");
  const reversed = copyCareer(clone, "Remove this name", complete.careerId);
  delete reversed.name;
  delete reversed.standingsSeed;
  same({ ...reversed, revision: complete.revision }, complete, "all non-identity season data preserved");
  ensure((await manager.inspect(original)).conflict, "matching identity detected");
  await rejects(manager.import(original), "conflict");
  await rejects(manager.import(original.slice(0, -4)), "invalid-data");
  const imported = await manager.import(original, "Imported copy");
  ensure(imported.careerId !== complete.careerId, "identity conflict imported as independent slot");

  await manager.backup(clone);
  const backup = (await manager.backups(clone.careerId))[0];
  ensure(backup.virtualDay === clone.calendar.day && backup.revision === clone.revision, "backup metadata");
  await manager.rename(clone, "Changed");
  await rejects(manager.rename(clone, "Stale"), "conflict");
  const renamed = await repo.loadCareer(clone.careerId);
  const add = IDBObjectStore.prototype.add;
  try {
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "backups") throw new DOMException("Test quota", "QuotaExceededError");
      return add.apply(this, args);
    };
    await rejects(manager.restore(renamed, backup.backupId), "quota");
  } finally { IDBObjectStore.prototype.add = add; }
  same(await repo.loadCareer(clone.careerId), renamed, "failed safety backup prevents restoration");
  const restored = await manager.restore(renamed, backup.backupId);
  same(await repo.loadCareer(clone.careerId), { ...clone, revision: restored.revision }, "restore exact clone");
  ensure((await manager.backups(clone.careerId)).length === 2, "pre-restore safety backup");
  await rejects(manager.delete(renamed), "conflict");
  await manager.delete(complete);
  ensure((await production.load()).phase === "empty", "deleted active pointer cleared atomically");
  await production.select(restored);
  ensure((await production.load()).career.careerId === clone.careerId, "another slot can be selected after delete");
  ensure((await manager.backups(clone.careerId)).length === 2, "other backups survive deletion");
  ensure((await manager.inspect(original)).conflict, "tombstones cannot be silently imported");
  await rejects(manager.import(original), "conflict");
  await repo.close();
  return { slots: 5, fullSeasonClone: clone.league.games.length + clone.postseason.games.length + clone.world.games.length + clone.simulation.results.length, original };
}
