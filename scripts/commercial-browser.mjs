import assert from "node:assert/strict";
import { load, repairInjuryLineup } from "./audit-league-season.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { initializeAccounting } = load("../src/lib/payroll.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");

export async function checkCommercialStorage(page, name, startingCareer) {
  await page.evaluate(async ({ name, legacy }) => {
    const { IndexedDBCareerRepository, CareerManager, ProductionCareerStorage, signSponsor, sponsorshipOffers, buyPromotion } = globalThis.sblStorageTest;
    const repo = new IndexedDBCareerRepository(name);
    const target = new IndexedDBCareerRepository(name + "-import");
    const memory = new Map();
    const storage = new ProductionCareerStorage(repo, { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) });
    const manager = new CareerManager(repo);
    const equal = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error("commercial snapshot differs"); };
    try {
      await repo.createCareer(legacy);
      await storage.select(legacy);
      const old = await storage.mutate(legacy, current => signSponsor(current, sponsorshipOffers(current, current.calendar.day)[0].id));
      const signed = old.career;
      if (signed.budgetEur !== legacy.budgetEur || signed.commercial.sponsors.length !== 1 || signed.commercial.gates.length) {
        throw new Error("commercial migration must preserve cash, future contracts and historical matches");
      }
      const checkpoint = (await manager.backups(signed.careerId))[0];
      if (!checkpoint || JSON.parse(checkpoint.backupId).at(-1) !== "commercial") throw new Error("missing migration checkpoint");
      const portable = await manager.export(signed.careerId);
      await target.importCareer(portable);
      equal(await target.loadCareer(signed.careerId), signed);
      const clone = await manager.duplicate(signed, "Kópia komercie");
      equal((await repo.loadCareer(clone.careerId)).commercial, signed.commercial);
      const recovery = await manager.backup(signed);
      const promoted = (await storage.mutate(signed, buyPromotion)).career;
      if (promoted.budgetEur >= signed.budgetEur) throw new Error("promotion must cost money");
      const restored = await manager.restore(promoted, recovery.backupId);
      equal(await repo.loadCareer(restored.careerId), { ...signed, revision: restored.revision });
      const backToLegacy = await manager.restore(restored, checkpoint.backupId);
      equal(await repo.loadCareer(legacy.careerId), { ...legacy, revision: backToLegacy.revision });
    } finally { await Promise.all([repo.close(), target.close()]); }
  }, { name, legacy: initializeAccounting(startingCareer) });
  console.log("PASS commercial checkpoint, no retroactive income, sponsor export/import, duplication and restore");
}

export async function checkCommercialUI(browser, base, startingCareer) {
  let legacy = initializeAccounting(startingCareer);
  while (!nextScheduledMatch(legacy).home) {
    legacy = advanceGameTime(legacy, "event");
    legacy = playNextMatch(repairInjuryLineup(legacy), nextScheduledMatch(legacy).fixtureId, playerCatalog);
  }
  for (const width of [1440, 375]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      await page.goto(base);
      await page.evaluate(state => localStorage.setItem("sbl-manager:campaign:v2", JSON.stringify(state)), legacy);
      await page.goto(base + "/hra/komercia");
      await page.getByRole("checkbox", { name: /Zatvoril som všetky ostatné karty/ }).check();
      await page.getByRole("button", { name: "Migrovať kariéru" }).click();
      await page.getByRole("heading", { name: "Komerčný manažment" }).waitFor();
      const attendance = page.getByText(/Očakávaná návštevnosť/);
      const before = Number((await attendance.innerText()).match(/návštevnosť (\d+)/)[1]);
      await page.getByLabel("Cena vstupenky (€)").fill("11");
      await page.getByRole("button", { name: "Uložiť cenu" }).click();
      await page.getByText("Cena vstupenky je uložená.").waitFor();
      assert.ok(Number((await attendance.innerText()).match(/návštevnosť (\d+)/)[1]) < before);
      await page.getByRole("button", { name: "Podpísať zmluvu" }).first().click();
      await page.getByText(/Zmluva s .* je podpísaná/).waitFor();
      await page.getByRole("button", { name: "Spustiť kampaň" }).click();
      await page.getByText("Marketingová kampaň je uložená.").waitFor();
      const { payload } = await readCareer(page);
      assert.equal(payload.commercial.price, 11);
      assert.equal(payload.commercial.sponsors.length, 1);
      assert.equal(payload.commercial.promotions.length, 1);
      await page.goto(base + "/hra");
      await page.getByRole("button", { name: "Do najbližšieho zápasu", exact: true }).click();
      await page.getByRole("link", { name: "Otvoriť zápasové centrum", exact: true }).click();
      await page.getByRole("button", { name: "ODOHRAŤ ZÁPAS", exact: true }).click();
      await page.getByText("Výsledok bol uložený.").waitFor();
      await page.goto(base + "/hra/komercia");
      await page.getByRole("list", { name: "Skutočná návštevnosť" }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      console.log(`PASS commercial UI ${width}px, price sensitivity, sponsorship, promotion and home attendance`);
    } finally { await context.close(); }
  }
}
