import assert from "node:assert/strict";
import { load, repairInjuryLineup } from "./audit-league-season.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { activateEconomyRules } = load("../src/lib/economy-version.ts");
const { initializeTransfers } = load("../src/lib/players/transfers.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch, gameDate } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { coachCatalog } = load("../src/data/coaching-staff.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");

export function payrollFixture(career) {
  const coach = coachCatalog.find(candidate => candidate.role === "head" && candidate.quality === 39);
  let legacy = hireCoach(career, coach.id, career.calendar.day);
  while ((legacy.simulation?.results.length ?? 0) < 2) {
    legacy = advanceGameTime(legacy, "event");
    legacy = playNextMatch(repairInjuryLineup(legacy), nextScheduledMatch(legacy).fixtureId, playerCatalog);
  }
  assert.equal(gameDate(legacy.calendar.day), "2026-09-30");
  return { legacy, expected: advanceGameTime(initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(legacy)))), "day") };
}

export async function checkPayrollStorage(page, name, startingCareer) {
  const { legacy, expected } = payrollFixture(startingCareer);
  await page.evaluate(async ({ name, legacy, expected }) => {
    const { IndexedDBCareerRepository, CareerManager, ProductionCareerStorage, advanceGameTime } = globalThis.sblStorageTest;
    const memory = new Map();
    const repo = new IndexedDBCareerRepository(name);
    const target = new IndexedDBCareerRepository(name + "-portable");
    const storage = new ProductionCareerStorage(repo, { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) });
    const manager = new CareerManager(repo);
    const equal = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("payroll snapshot differs"); };
    try {
      await repo.createCareer(legacy);
      await storage.select(legacy);
      const originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "activeState") throw new DOMException("Test quota", "QuotaExceededError");
        return originalPut.apply(this, args);
      };
      try {
        await storage.mutate(legacy, current => advanceGameTime(current, "day"));
        throw new Error("expected quota failure");
      } catch (error) { if (error.code !== "quota") throw error; }
      finally { IDBObjectStore.prototype.put = originalPut; }
      equal(await repo.loadCareer(legacy.careerId), legacy);
      await storage.mutate(legacy, current => advanceGameTime(current, "day"));
      equal(await repo.loadCareer(expected.careerId), expected);
      const backups = await manager.backups(expected.careerId);
      if (backups.length !== 1 || backups[0].revision !== legacy.revision) throw new Error("checkpoint retry duplicated or lost backup");
      const file = await manager.export(expected.careerId);
      await target.importCareer(file);
      equal(await target.loadCareer(expected.careerId), expected);
      const copy = await manager.duplicate(expected, "Kópia miezd");
      equal((await repo.loadCareer(copy.careerId)).payroll, expected.payroll);
      const old = await manager.restore(expected, backups[0].backupId);
      equal(await repo.loadCareer(old.careerId), { ...legacy, revision: old.revision });
    } finally { await Promise.all([repo.close(), target.close()]); }
  }, { name, legacy, expected });
  console.log("PASS payroll activation checkpoint, quota rollback, retry, export/import, copy and restore");
}

export async function checkPayrollUI(browser, base, career) {
  const { legacy, expected } = payrollFixture(career);
  assert.ok(expected.payroll.payments[0][1] > 0 && expected.payroll.payments[0][2] > 0);
  for (const width of [1440, 375]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.evaluate(value => localStorage.setItem("sbl-manager:campaign:v2", JSON.stringify(value)), legacy);
      await page.goto(base + "/hra");
      await page.getByRole("checkbox", { name: /Zatvoril som všetky ostatné karty/ }).check();
      await page.getByRole("button", { name: "Migrovať kariéru" }).click();
      await page.getByText("Migrácia kariéry bola úspešne dokončená.").waitFor();
      await page.getByRole("button", { name: "Pokračovať o deň", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[aria-label="Herný čas"] time')?.dateTime === "2026-10-01");
      assert.deepEqual((await readCareer(page)).payload, expected);
      await page.goto(base + "/hra/financie");
      await page.getByRole("heading", { name: "Mesačný výsledok a vývoj hotovosti" }).waitFor();
      await page.getByLabel("Mesiac", { exact: true }).selectOption("2026-10");
      const category = page.getByLabel("Kategória", { exact: true });
      await category.selectOption("staffWages");
      await page.getByText("Počet záznamov · 1", { exact: true }).waitFor();
      await category.selectOption("playerWages");
      await page.getByText("Počet záznamov · 1", { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      console.log(`PASS finance UI ${width}px, migrated opening cash, October payout and date/category filters`);
    } finally { await context.close(); }
  }
}
