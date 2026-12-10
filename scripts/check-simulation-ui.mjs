// Browser QA uses isolated localStorage and an injectable wall clock.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(
  readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }
).outputText, filename);

const { createBaseCampaign: createCampaign, CAMPAIGN_STORAGE_KEY: key } = load("../src/lib/career-state.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { signPlayer, confirmMatchday } = load("../src/lib/players/campaign-actions.ts");
const { emptyTactics, automaticRotation, recommendStarters, saveTactics } = load("../src/lib/tactics.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { chromium } = await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE ?? "/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const browser = await chromium.launch({ headless: true });
const errors = [];

let prepared = createCampaign("levice");
const ids = playerCatalog.slice(0, 7).map(player => {
  prepared = signPlayer(prepared, player);
  return player.id;
});
prepared = confirmMatchday(prepared, ids, playerCatalog);
const plan = emptyTactics();
plan.starters = recommendStarters(ids, playerCatalog, {});
plan.rotation = automaticRotation(plan.starters, ids);
prepared = saveTactics(prepared, plan, playerCatalog);

async function open(context, route, raw) {
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  if (raw) {
    await page.goto(base);
    await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw });
  }
  await page.goto(base + route);
  return page;
}

const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const advance = page => page.getByRole("button", { name: "Pokračovať o deň", exact: true });
const jump = page => page.getByRole("button", { name: "Do najbližšieho zápasu", exact: true });
const play = page => page.getByRole("button", { name: "ODOHRAŤ ZÁPAS", exact: true });
const date = page => page.getByRole("region", { name: "Herný čas", exact: true }).locator("time");
async function waitDate(page, value) {
  await page.locator(`[aria-label="Herný čas"] time[datetime="${value}"]`).waitFor();
}

try {
  const newContext = await browser.newContext();
  const chooser = await open(newContext, "/kampan");
  await chooser.locator('[data-club-marker="levice"]').click();
  await chooser.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await chooser.waitForURL("**/hra");
  await waitDate(chooser, "2026-09-24");
  const fresh = await read(chooser);
  assert.equal(fresh.budgetEur, 750000);
  assert.equal(fresh.world.clubs.length, 10);
  await chooser.goto(base + "/hra/klub");
  const select = chooser.getByLabel("Zobraziť klub");
  await select.selectOption(fresh.world.clubs[0].clubId);
  const world = chooser.getByRole("region", { name: "Kluby v kariére" });
  await world.getByText("História nákupov", { exact: true }).click();
  assert.ok(await world.getByText(/Tolerancia rizika/).isVisible());
  for (const width of [375, 1440]) {
    await chooser.setViewportSize({ width, height: 900 });
    assert.ok(await chooser.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await newContext.close();

  const context = await browser.newContext();
  const page = await open(context, "/hra", JSON.stringify(prepared));
  await waitDate(page, "2026-09-24");
  await page.getByRole("heading", { name: "Najbližších sedem dní" }).waitFor();
  await advance(page).click();
  await waitDate(page, "2026-09-25");
  const once = await read(page);
  assert.equal(once.calendar.teamEnergy, 99);
  await page.clock.install({ time: new Date("2040-01-01") });
  await page.clock.fastForward(7 * 86400000);
  await page.reload();
  await waitDate(page, "2026-09-25");
  assert.deepEqual(await read(page), once);
  await page.clock.setSystemTime(new Date("2000-01-01"));
  await jump(page).click();
  await waitDate(page, "2026-09-26");
  assert.equal(await advance(page).isDisabled(), true);
  await page.goto(base + "/hra/kalendar");
  await page.getByRole("heading", { name: "Herný kalendár", exact: true }).waitFor();
  assert.equal(await page.locator('td[aria-current="date"] time').getAttribute("datetime"), "2026-09-26");
  await page.getByRole("button", { name: "Nasledujúci mesiac" }).click();
  await page.getByRole("heading", { name: "október 2026" }).waitFor();
  await page.getByRole("button", { name: "Aktuálny mesiac" }).click();
  await page.getByRole("heading", { name: "september 2026" }).waitFor();

  const tab = await open(context, "/hra/zapasy");
  await page.goto(base + "/hra/zapasy");
  // Both handlers start with the same revision. Hold the lock until both requests are queued.
  await page.evaluate(() => {
    void navigator.locks.request("sbl-manager:campaign-write", () => new Promise(resolve => {
      Object.assign(window, { releaseTestLock: resolve });
    }));
  });
  await page.waitForFunction(() => typeof window.releaseTestLock === "function");
  await Promise.all([play(page).click(), play(tab).click()]);
  await page.evaluate(() => window.releaseTestLock());
  await page.getByRole("heading", { name: "História prípravnej série" }).waitFor();
  await page.getByRole("button", { name: "Zobraziť zápis 1. zápasu" }).waitFor();
  await tab.getByRole("button", { name: "Zobraziť zápis 1. zápasu" }).waitFor();
  const first = await read(page);
  assert.equal(first.simulation.results.length, 1);
  assert.ok(first.simulation.results[0].opponentPlayers.length >= 5);
  assert.ok(first.world.games.length > 0);
  assert.equal(first.economy.settlements.length, 1);
  assert.equal(await play(tab).isDisabled(), true);
  await jump(page).click();
  await waitDate(tab, "2026-09-30");
  await play(tab).click();
  await page.getByRole("button", { name: "Zobraziť zápis 2. zápasu" }).waitFor();
  assert.equal((await read(page)).simulation.results.length, 2);
  await page.goto(base + "/hra/kalendar");
  await waitDate(page, "2026-09-30");
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (width === 375 || width === 1440) await page.screenshot({ path: `/tmp/sbl35-calendar-${width}.png`, fullPage: true });
  }
  await page.getByRole("table").getByText(/Odohrané/).first().waitFor();
  assert.equal(await date(page).getAttribute("datetime"), "2026-09-30");

  const old = playNextMatch(advanceGameTime(prepared, "event"), nextScheduledMatch(prepared).fixtureId, playerCatalog);
  delete old.calendar;
  old.contracts.forEach(contract => delete contract.instance);
  old.simulation.results[0].players.forEach(line => delete line.instanceId);
  old.simulation.results[0].events.forEach(event => delete event.instanceId);
  const raw = JSON.stringify(old);
  const oldContext = await browser.newContext();
  const legacy = await open(oldContext, "/hra/kalendar", raw);
  await waitDate(legacy, "2026-09-26");
  assert.equal(await legacy.evaluate(key => localStorage.getItem(key), key), raw);
  await legacy.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("sbl-manager:backup:game-world")) throw new DOMException("Quota", "QuotaExceededError");
      return write.call(this, key, value);
    };
  });
  await advance(legacy).click();
  await legacy.getByRole("alert").filter({ hasText: /Zálohu kariéry sa nepodarilo/ }).waitFor();
  assert.equal(await legacy.evaluate(key => localStorage.getItem(key), key), raw);
  await legacy.reload();
  await advance(legacy).click();
  await waitDate(legacy, "2026-09-27");
  const backupKey = `sbl-manager:backup:game-world-v1:${old.careerId}`;
  assert.equal(await legacy.evaluate(key => localStorage.getItem(key), backupKey), raw);
  const migrated = await read(legacy);
  assert.equal(migrated.world.startsAfterRound, 1);
  assert.equal(migrated.world.clubs.length, 10);
  assert.ok(migrated.contracts.every(contract => contract.instance));
  assert.deepEqual(migrated.simulation, old.simulation);
  assert.deepEqual(migrated.economy, old.economy);
  assert.deepEqual(migrated.playerMarket, old.playerMarket);
  assert.deepEqual(errors, []);
  console.log("PASS new career, dashboard, calendar, mobile/desktop widths, wall clock/reload, mandatory fixtures, two tabs, legacy backup and quota failure.");
} finally {
  await browser.close();
}
