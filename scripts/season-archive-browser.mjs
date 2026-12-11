import assert from "node:assert/strict";
import { readCareer } from "./storage-production-ui.mjs";

export async function checkSeasonArchives({ id, complete, fixtures }) {
  const { IndexedDBCareerRepository, CareerManager, decodeTransfer, encodeTransfer } = globalThis.sblStorageTest;
  const repo = new IndexedDBCareerRepository(id);
  const concurrent = new IndexedDBCareerRepository(id);
  const portable = new IndexedDBCareerRepository(id + "-portable");
  const manager = new CareerManager(repo);
  function ensure(value, label) { if (!value) throw new Error(label); }
  const equal = (actual, expected, label) => ensure(JSON.stringify(actual) === JSON.stringify(expected), label);
  async function rejects(action, code) {
    try { await action; } catch (error) { ensure(error.code === code, `expected ${code}, got ${error.code}`); return; }
    throw new Error(`expected ${code}`);
  }
  async function raw(store, mode, action) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve,reject) => {
        const tx = db.transaction(store, mode);
        const request = action(tx.objectStore(store));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }

  try {
    for (const { name, expected } of fixtures) {
      const draft = new IndexedDBCareerRepository(id + "-" + name);
      try {
        await draft.createCareer(expected);
        equal(await draft.loadCareer(expected.careerId), expected, name + " load");
        if (name !== "completed-season") await rejects(draft.archiveSeason(expected.careerId, expected.revision), "invalid-data");
        equal(await draft.listSeasons(expected.careerId), [], name + " has no phantom archives");
      } finally { await draft.close(); }
    }
    const payload = JSON.stringify(complete, null, 2);
    await repo.importCareer(await encodeTransfer({ career: complete, payload }));
    const add = IDBObjectStore.prototype.add;
    for (const failure of ["quota", "aborted"]) {
      IDBObjectStore.prototype.add = function (...args) {
        if (this.name === "seasonFrames" && failure === "quota") throw new DOMException("archive quota", "QuotaExceededError");
        const request = add.apply(this, args);
        if (this.name === "sealedSeasons" && failure === "aborted") {
          request.addEventListener("success", () => this.transaction.abort(), { once: true });
        }
        return request;
      };
      try { await rejects(repo.archiveSeason(complete.careerId, complete.revision), failure); }
      finally { IDBObjectStore.prototype.add = add; }
      equal(await repo.loadCareer(complete.careerId), complete, "active rolled back");
      equal(await repo.listSeasons(complete.careerId), [], "manifest rolled back");
      equal(await repo.listBackups(complete.careerId), [], "checkpoint rolled back");
      for (const store of ["sealedSeasons","seasonFrames","seasonDirectories"]) equal(await raw(store,"readonly",rows => rows.count()),0,store + " rolled back");
    }
    await rejects(repo.archiveSeason(complete.careerId, complete.revision - 1), "conflict");
    const races = await Promise.allSettled([repo.archiveSeason(complete.careerId,complete.revision),
      concurrent.archiveSeason(complete.careerId,complete.revision)]);
    ensure(races.filter(row => row.status === "fulfilled").length >= 1
      && races.every(row => row.status === "fulfilled" || row.reason.code === "conflict"), "archive race");
    const archive = await repo.archiveSeason(complete.careerId,complete.revision);
    const { careerId, season } = complete;
    equal((await repo.listSeasons(careerId)).map(row => row.digest),[archive.digest],"single archive");
    equal((await repo.listBackups(careerId)).map(row => row.revision),[complete.revision],"protected migration backup");
    equal(await repo.loadCareer(careerId),{ ...complete, revision:complete.revision + 1 },"active source retained");
    equal(await repo.loadSeason(careerId,season),complete,"all season fields restored");
    const overview = await repo.loadSeasonOverview(careerId,season);
    ensure(overview.matches.length === archive.summary.matches && overview.placements.length === 11,"complete table and matches");
    equal(await repo.loadSeasonFinances(careerId,season),overview.finances,"separate finance query");
    equal(await repo.loadSeasonPlayerStatistics(careerId,season),overview.statistics,"separate stats query");
    const first = complete.simulation.results[0];
    const game = await repo.loadHistoricalMatch(careerId,season,first.fixtureId);
    equal(game.result,first,"oldest replay");
    const leagueReplay = overview.matches.find(row => row.phase === "league" && row.hasReplay);
    const league = await repo.loadHistoricalMatch(careerId,season,leagueReplay.id);
    ensure(league.report.events.length && league.report.players.some(row => row.instanceId),"compact replay state restored");
    equal(await repo.loadHistoricalMatch(careerId,season,"missing"), null,"missing fixture");

    const key = [careerId, season, archive.digest];
    const blob = await raw("seasonFrames","readonly",store => store.get(key));
    await raw("seasonFrames","readwrite",store => store.put(new Blob([blob.slice(0,blob.size - 1),"!"]),key));
    await rejects(repo.loadSeason(careerId,season),"invalid-data");
    await raw("seasonFrames","readwrite",store => store.put(blob,key));
    const backup = await repo.createBackup(careerId,complete.revision+1);
    const old = await repo.loadCareer(careerId);
    await repo.saveCareer({ ...old, name:"Pracovná zmena", revision:old.revision+1 },old.revision);
    const restored = await manager.restore({careerId, revision:old.revision+1},backup.backupId);
    equal((await repo.listSeasons(careerId)).map(row => row.digest),[archive.digest],"restore preserves archive refs");
    equal(await repo.loadSeason(careerId,season),complete,"restore preserved full source");
    await rejects(repo.archiveSeason(careerId,complete.revision),"conflict");
    const document = await repo.exportCareer(careerId);
    const decoded = await decodeTransfer(document);
    ensure(JSON.parse(document).version === 2 && decoded.archives.length === 1,"portable v2");
    const bad = JSON.parse(document);
    bad.archives[0].matches[0] += " ";
    await rejects(portable.importCareer(JSON.stringify(bad)),"invalid-data");
    ensure(!(await portable.hasCareerIdentity(careerId)),"bad file did not create slot");
    await portable.importCareer(document);
    equal(await portable.loadSeason(careerId,season),complete,"clean DB restores archive");
    const copy = await manager.duplicate(restored,"Kópia archívu");
    const copied = await repo.loadSeason(copy.careerId,season);
    const ids = copied.simulation.results.flatMap(row => row.players.map(item => item.instanceId).filter(Boolean));
    ensure(ids.length && ids.every(id => JSON.parse(id)[0] === copy.careerId),"historical instances rebound");
    ensure(copied.simulation.results[0].ownScore === first.ownScore,"copy preserved result");
    await repo.deleteCareer(careerId,restored.revision);
    equal(await repo.listSeasons(careerId),[],"deleted slot hidden");
    await repo.restoreBackup(backup.backupId,null);
    equal(await repo.loadSeason(careerId,season),complete,"backup restores deleted slot and immutable archive");
    return { phases:fixtures.map(row=>row.name), matches:overview.matches.length, bytes:archive.bytes, fileBytes:new Blob([document]).size,
      scenarios:["abort","quota","stale rev","two native connections","manifest idempotency","corruption","portable import","copy","delete and restore"] };
  } finally { await Promise.all([repo.close(),concurrent.close(),portable.close()]); }
}

export async function checkSeasonArchiveUI(browser, base, complete, before) {
  for (const width of [1440,320,375,430]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.evaluate(value => localStorage.setItem("sbl-manager:campaign:v2",JSON.stringify(value)),width === 320 ? before : complete);
      await page.goto(base + "/hra/historia");
      await page.getByRole("checkbox",{ name:/Zatvoril som všetky ostatné karty/ }).check();
      await page.getByRole("button",{ name:"Migrovať kariéru" }).click();
      await page.getByRole("heading",{ name:"História klubu" }).waitFor();
      if (width === 320) {
        await page.getByText("Zatiaľ nemáš archivovanú dokončenú sezónu.").waitFor();
        assert.equal(await page.getByRole("button",{ name:/Archivovať sezónu/ }).count(),0);
      } else {
        await page.getByRole("button",{ name:/Archivovať sezónu/ }).click();
        await page.getByRole("button",{ name:/Otvoriť sezónu/ }).click();
        await page.getByRole("heading",{ name:"Konečná ligová tabuľka" }).waitFor();
        await page.getByRole("combobox",{ name:"Zápas",exact:true }).selectOption({ index:1 });
        await page.getByRole("region",{ name:"Historický zápas" }).waitFor();
        const active = (await readCareer(page)).payload;
        assert.deepEqual(active,{...complete,revision:complete.revision+1});
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
      console.log(`PASS season history UI ${width}px`);
    } finally { await context.close(); }
  }
}
