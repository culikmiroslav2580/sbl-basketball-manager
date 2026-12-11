import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
import { offerFixture } from "./transfer-fixture.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { activateEconomyRules } = load("../src/lib/economy-version.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { transactContract } = load("../src/lib/players/transfers.ts");

export async function checkTransferStorage(page, name, startingCareer) {
  const legacy = initializeCommercial(initializeAccounting(startingCareer));
  const { career, candidate, offer, extended } = offerFixture();
  const sold = transactContract(activateEconomyRules(career), candidate.instance.id, "accept", offer.id);
  const loaded = await page.evaluate(async ({ name, legacy, career, sold, extended, playerId, instanceId, offerId }) => {
    const { IndexedDBCareerRepository, CareerManager, ProductionCareerStorage, activateEconomyRules, initializeTransfers, advanceGameTime, transactContract } = globalThis.sblStorageTest;
    const repo = new IndexedDBCareerRepository(name);
    const portable = new IndexedDBCareerRepository(name + "-portable");
    const memory = new Map();
    const storage = new ProductionCareerStorage(repo, { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) });
    const manager = new CareerManager(repo);
    const equal = (actual, expected) => {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Transfer snapshot differs");
    };
    try {
      await repo.createCareer(legacy);
      await storage.select(legacy);
      await storage.mutate(legacy, current => advanceGameTime(current, "day"));
      equal(await repo.loadCareer(legacy.careerId), advanceGameTime(initializeTransfers(activateEconomyRules(legacy)), "day"));
      const checkpoints = await manager.backups(legacy.careerId);
      if (checkpoints.length !== 1 || JSON.parse(checkpoints[0].backupId)[2] !== "transfers") throw new Error("Transfer checkpoint absent");
      await repo.createCareer(career);
      await storage.select(career);
      const backup = await repo.createBackup(career.careerId, career.revision);
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "activeState") throw new DOMException("Test quota", "QuotaExceededError");
        return put.apply(this, args);
      };
      const sell = current => transactContract(current, instanceId, "accept", offerId);
      try {
        await storage.mutate(career, sell);
        throw new Error("Missing quota failure");
      } catch (error) { if (error.code !== "quota") throw error; }
      finally { IDBObjectStore.prototype.put = put; }
      equal(await repo.loadCareer(career.careerId), career);
      await storage.mutate(career, sell);
      equal(await repo.loadCareer(sold.careerId), sold);
      const oldRules = await manager.backups(sold.careerId);
      if (!oldRules.some(record => record.backupId.startsWith("[") && JSON.parse(record.backupId)[2] === "economy")) {
        throw new Error("Missing economy checkpoint");
      }
      equal(sold.departed.at(-1).contract.market.offer, career.contracts.find(row => row.instance.id === instanceId).market.offer);
      try {
        await storage.mutate(career, sell);
        throw new Error("Duplicate sale accepted");
      } catch (error) { if (error.code !== "conflict") throw error; }
      const exported = await manager.export(sold.careerId);
      await portable.importCareer(exported);
      const roundTrip = await portable.loadCareer(sold.careerId);
      equal(roundTrip, sold);
      const copy = await manager.duplicate(sold, "Prestupová kópia");
      const copyStored = await repo.loadCareer(copy.careerId);
      const departed = copyStored.departed.find(row => row.contract.playerId === playerId);
      equal(JSON.parse(departed.contract.instance.id), [copy.careerId, sold.clubId, playerId]);
      equal(copyStored.contracts.find(row => row.playerId === extended.playerId).extensions, extended.extensions);
      const restored = await manager.restore(sold, backup.backupId);
      equal(await repo.loadCareer(sold.careerId), { ...career, revision: restored.revision });
      return roundTrip;
    } finally { await Promise.all([repo.close(), portable.close()]); }
  }, { name, legacy, career, sold, extended, playerId: candidate.playerId, instanceId: candidate.instance.id, offerId: offer.id });
  assert.deepEqual(loaded, sold);
  console.log("PASS transfers checkpoint, quota rollback, stale sale, portable round-trip, isolated copy and restore");
}

export async function checkTransferUI(browser, base) {
  const { career, candidate, offer } = offerFixture();
  const sold = transactContract(activateEconomyRules(career), candidate.instance.id, "accept", offer.id);
  for (const width of [1440, 320, 375, 430]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.evaluate(value => localStorage.setItem("sbl-manager:campaign:v2", JSON.stringify(value)), career);
      await page.goto(base + "/hra/prestupy");
      await page.getByRole("checkbox", { name: /Zatvoril som všetky ostatné karty/ }).check();
      await page.getByRole("button", { name: "Migrovať kariéru" }).click();
      await page.getByRole("heading", { name: "Prestupy a kontrakty" }).waitFor();
      const contract = page.getByRole("article").filter({ has: page.getByRole("heading", { name: candidate.fullName, exact: true }) });
      await contract.getByRole("button", { name: "Prijať ponuku" }).click();
      await page.getByText(/čistý príjem/).waitFor();
      await page.getByRole("button", { name: "Potvrdiť zmenu" }).click();
      await page.getByRole("heading", { name: "Odchody a prijaté ponuky" }).waitFor();
      assert.deepEqual((await readCareer(page)).payload, sold);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByRole("link", { name: candidate.fullName, exact: true }).click();
      await page.getByRole("heading", { name: "Trhová hodnota a kontrakt" }).waitFor();
      await page.getByText("Archív", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.goto(base + "/hra/financie");
      await page.getByText("Prestupová bilancia", { exact: true }).waitFor();
      console.log(`PASS transfers UI ${width}px, sale confirmation, archive, profile and finance`);
    } finally { await context.close(); }
  }
}
