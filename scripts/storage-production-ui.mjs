import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { load } from "./audit-league-season.mjs";

const { activateEconomyRules } = load("../src/lib/economy-version.ts");
const { initializeTransfers } = load("../src/lib/players/transfers.ts");
const { initializeCommercial } = load("../src/lib/commercial.ts");
const { initializeAccounting } = load("../src/lib/payroll.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const key = "sbl-manager:campaign:v2";
const backup = "sbl-manager:backup:player-system-v1:browser-test";
const fence = "sbl-manager:indexeddb-cutover:v1";

export function readCareer(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open("sbl-manager");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(["production", "activeState"], "readonly");
      const marker = tx.objectStore("production").get("career");
      let payload = null;
      marker.onsuccess = () => {
        if (marker.result?.careerId) {
          const state = tx.objectStore("activeState").get(marker.result.careerId);
          state.onsuccess = () => { payload = state.result ? JSON.parse(state.result.payload) : null; };
        }
      };
      tx.oncomplete = () => { db.close(); resolve({ marker: marker.result, payload }); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  }));
}

export async function checkProductionStorageUI(browser, base, career) {
  const consoleErrors = [];
  for (const width of [1440, 375]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      page.on("pageerror", error => consoleErrors.push(error.message));
      await page.goto(base);
      await page.evaluate(({ key, backup, raw }) => {
        localStorage.setItem(key, raw);
        localStorage.setItem(backup, "verbatim backup");
      }, { key, backup, raw: JSON.stringify(career) });
      if (width === 375) await page.addInitScript(fence => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key === fence && !sessionStorage.getItem("reloaded-at-cutover")) {
            sessionStorage.setItem("reloaded-at-cutover", "1");
            location.reload();
            throw new DOMException("Test reload before cutover", "AbortError");
          }
          return set.call(this, key, value);
        };
      }, fence);
      await page.goto(base + "/hra");
      const migrate = page.getByRole("button", { name: "Migrovať kariéru" });
      await migrate.waitFor();
      assert.equal(await migrate.isDisabled(), true);
      const confirm = page.getByRole("checkbox", { name: /Zatvoril som všetky ostatné karty/ });
      await confirm.check();
      await migrate.click();
      if (width === 375) {
        await page.getByRole("heading", { name: "Pokračovať v migrácii kariéry" }).waitFor();
        const pending = await readCareer(page);
        assert.equal(pending.marker.phase, "copying");
        assert.deepEqual(pending.payload, career);
        await confirm.check();
        await migrate.click();
      }
      await page.getByText("Migrácia kariéry bola úspešne dokončená.").waitFor();
      assert.deepEqual((await readCareer(page)).payload, career);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

      if (width === 1440) {
        await page.evaluate(() => {
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (...args) {
            const request = put.apply(this, args);
            if (this.name === "activeState") request.addEventListener("success", () => {
              this.transaction.abort();
              location.reload();
            }, { once: true });
            return request;
          };
        });
        await Promise.all([
          page.waitForEvent("framenavigated", frame => frame === page.mainFrame()),
          page.getByRole("button", { name: "Pokračovať o deň", exact: true }).click(),
        ]);
        await page.getByRole("button", { name: "Pokračovať o deň", exact: true }).waitFor();
        assert.deepEqual((await readCareer(page)).payload, career);
        console.log("PASS page reload during interrupted game save preserves the complete previous revision");
      }

      const other = await context.newPage();
      await other.goto(base + "/hra");
      const time = other.getByRole("region", { name: "Herný čas" }).locator("time");
      await time.waitFor();
      const prior = await time.getAttribute("datetime");
      const button = page.getByRole("button", { name: "Pokračovať o deň", exact: true });
      await button.click();
      const day = advanceGameTime(initializeTransfers(initializeCommercial(initializeAccounting(activateEconomyRules(career)))), "day");
      await page.waitForFunction(old => {
        const displayed = document.querySelector('[aria-label="Herný čas"] time');
        return displayed && displayed.getAttribute("datetime") !== old;
      }, prior);
      await other.waitForFunction(old => {
        const displayed = document.querySelector('[aria-label="Herný čas"] time');
        return displayed && displayed.getAttribute("datetime") !== old;
      }, prior);
      assert.deepEqual((await readCareer(page)).payload, day);
      await page.reload();
      await button.waitFor();
      assert.deepEqual((await readCareer(page)).payload, day);
      assert.deepEqual(await page.evaluate(([key, backup]) => [localStorage.getItem(key), localStorage.getItem(backup)], [key, backup]),
        [JSON.stringify(career), "verbatim backup"]);

      await other.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw: JSON.stringify(day) });
      await page.getByRole("heading", { name: "Konflikt uloženia" }).waitFor();
      assert.equal(await button.count(), 0);
      const [original] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportovať pôvodné uloženie" }).click()]);
      assert.equal(JSON.parse(await readFile(await original.path(), "utf8")).entries[key], JSON.stringify(day));
      const [dbCopy] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportovať kópiu z IndexedDB" }).click()]);
      assert.deepEqual(JSON.parse(JSON.parse(await readFile(await dbCopy.path(), "utf8")).payload), day);
      console.log(`PASS production UI ${width}px, migration, calendar persistence, cross-tab updates, and legacy conflict exports`);
    } finally { await context.close(); }
  }

  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(base + "/kampan");
    await page.locator('input[name="club"][value="levice"]').check();
    await page.getByRole("button", { name: "PREVZIAŤ KLUB" }).click();
    await page.getByRole("button", { name: "Pokračovať o deň", exact: true }).waitFor();
    assert.equal((await readCareer(page)).payload.budgetEur, 750000);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
  } finally { await context.close(); }

  const failureContext = await browser.newContext();
  try {
    const page = await failureContext.newPage();
    await page.addInitScript(() => Object.defineProperty(globalThis, "indexedDB", { value: undefined }));
    await page.goto(base + "/kampan");
    await page.getByRole("heading", { name: "Chyba úložiska kariéry" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "PREVZIAŤ KLUB" }).isDisabled(), true);
  } finally { await failureContext.close(); }
  const quotaContext = await browser.newContext();
  try {
    const page = await quotaContext.newPage();
    await page.goto(base);
    await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw: JSON.stringify(career) });
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === "activeState") throw new DOMException("Test quota", "QuotaExceededError");
        return put.apply(this, args);
      };
    });
    await page.goto(base + "/hra");
    await page.getByRole("checkbox", { name: /Zatvoril som všetky ostatné karty/ }).check();
    await page.getByRole("button", { name: "Migrovať kariéru" }).click();
    await page.getByRole("alert").filter({ hasText: /dostatok miesta/ }).waitFor();
    const pending = await readCareer(page);
    assert.equal(pending.marker.phase, "copying");
    assert.equal(pending.payload, null);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), JSON.stringify(career));
  } finally { await quotaContext.close(); }

  const blockedContext = await browser.newContext();
  try {
    const held = await blockedContext.newPage();
    await held.goto(base);
    await held.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open("sbl-manager", 2);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { globalThis.testHeldConnection = open.result; resolve(); };
    }));
    const page = await blockedContext.newPage();
    await page.goto(base + "/kampan");
    await page.getByRole("alert").filter({ hasText: /Aktualizácia úložiska čaká/ }).waitFor();
  } finally { await blockedContext.close(); }
  assert.deepEqual(consoleErrors, []);
  console.log("PASS production UI new IndexedDB career and visible unavailable, quota, and blocked storage errors");
}
