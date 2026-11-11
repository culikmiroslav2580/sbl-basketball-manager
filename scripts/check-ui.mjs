// Browser smoke checks. Install Playwright separately; see README for invocation.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import ts from "typescript";

const moduleUrl = process.env.SBL_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright";
const { chromium } = await import(moduleUrl);
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const output = process.env.SBL_QA_OUTPUT ?? "/tmp/sbl-ui-qa";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, filename);
const { clubs } = load("../src/data/clubs.ts");
const { CAMPAIGN_STORAGE_KEY: key, LEGACY_STORAGE_KEY: legacyKey } = load("../src/lib/career-state.ts");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];

async function newPage(viewport = { width: 1440, height: 1000 }) {
  const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}
async function noOverflow(page, label) {
  const sizes = await page.evaluate(() => ({ width: innerWidth, content: document.documentElement.scrollWidth }));
  assert.ok(sizes.content <= sizes.width, `${label}: horizontal overflow ${JSON.stringify(sizes)}`);
}
async function renderedLogo(frame, size) {
  await frame.scrollIntoViewIfNeeded();
  const image = frame.locator("img");
  await image.waitFor();
  const details = await image.evaluate(async (img) => {
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, fit: getComputedStyle(img).objectFit };
  });
  assert.ok(details.width > 0 && details.height > 0, "Crest decoded");
  assert.equal(details.fit, "contain");
  const box = await frame.boundingBox();
  assert.equal(box.width, size);
  assert.equal(box.height, size);
}

async function selected(page, club) {
  await page.locator(`#club-detail-title`).filter({ hasText: club.name }).waitFor();
  assert.equal(await page.locator(`[data-club-marker="${club.id}"]`).getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator(`input[value="${club.id}"]`).isChecked(), true);
  await renderedLogo(page.locator(`#detail-klubu [data-club-logo-frame="${club.id}"]`), 128);
}
try {
  const desktop = await newPage();
  await desktop.goto(base);
  await desktop.evaluate(() => document.fonts.ready);
  await noOverflow(desktop, "landing desktop");
  assert.equal(await desktop.locator("[data-league-club]").count(), 11);
  for (const club of clubs) await renderedLogo(desktop.locator(`[data-league-club="${club.id}"] [data-club-logo-frame]`), 104);
  const cardHeights = await desktop.locator("[data-league-club]").evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().height));
  assert.equal(new Set(cardHeights).size, 1);
  console.log("PASS all 11 crests including Inter: decoded, 104px frames, contain fit, equal card heights");
  await desktop.screenshot({ path: `${output}/landing-desktop.png`, fullPage: true });
  await desktop.getByRole("link", { name: "ZAČAŤ KARIÉRU", exact: true }).first().click();
  await desktop.waitForURL("**/kampan");
  assert.equal(await desktop.locator("[data-club-marker]").count(), 11);
  assert.equal(await desktop.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).isDisabled(), true);
  await desktop.locator('[data-club-marker="levice"]').focus();
  await desktop.keyboard.press("Enter");
  await selected(desktop, clubs[0]);
  assert.equal(await desktop.evaluate((key) => localStorage.getItem(key), key), null);
  await desktop.screenshot({ path: `${output}/campaign-desktop.png`, fullPage: true });
  await desktop.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await desktop.waitForURL("**/hra");
  await desktop.getByRole("heading", { level: 1, name: clubs[0].name }).waitFor();
  const saved = await desktop.evaluate((key) => localStorage.getItem(key), key);
  assert.equal(JSON.parse(saved).budgetEur, 750000);
  await desktop.reload();
  await desktop.getByRole("heading", { level: 1, name: clubs[0].name }).waitFor();
  await desktop.screenshot({ path: `${output}/dashboard-desktop.png`, fullPage: true });
  console.log("PASS landing → keyboard map selection → confirmation → dashboard → reload");

  for (const club of clubs) {
    const page = await newPage();
    await page.goto(`${base}/kampan`);
    await page.locator(`[data-club-marker="${club.id}"]`).click();
    await selected(page, club);
    await page.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
    await page.waitForURL("**/hra");
    await page.getByRole("heading", { level: 1, name: club.name }).waitFor();
    const data = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
    assert.equal(data.clubId, club.id);
    assert.equal(data.budgetEur, 750000);
    await page.context().close();
  }
  console.log("PASS all 11 markers, detail panels and equal-budget new campaigns");

  const legacy = await newPage();
  await legacy.goto(base);
  await legacy.evaluate((legacyKey) => localStorage.setItem(legacyKey, "handlova"), legacyKey);
  await legacy.goto(`${base}/hra`);
  await legacy.getByRole("heading", { level: 1, name: "MBK Baník Handlová" }).waitFor();
  assert.ok((await legacy.locator("main").innerText()).replaceAll(/\s/g, "").includes("480000€"));
  assert.equal(await legacy.evaluate((key) => localStorage.getItem(key), key), null);
  await legacy.goto(`${base}/kampan`);
  await legacy.locator('[data-club-marker="inter"]').click();
  await legacy.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await legacy.getByRole("dialog").waitFor();
  await legacy.getByRole("button", { name: "PONECHAŤ ULOŽENÚ KARIÉRU" }).click();
  assert.equal(await legacy.evaluate((key) => localStorage.getItem(key), key), null);
  await legacy.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await legacy.getByRole("button", { name: "POTVRDIŤ NOVÚ KARIÉRU" }).click();
  await legacy.waitForURL("**/hra");
  const replacement = await legacy.evaluate(({ key, legacyKey }) => ({ current: JSON.parse(localStorage.getItem(key)), legacy: localStorage.getItem(legacyKey) }), { key, legacyKey });
  assert.equal(replacement.legacy, "handlova");
  assert.equal(replacement.current.budgetEur, 750000);
  console.log("PASS legacy balance preserved; replacement requires confirmation; legacy key untouched");

  // Existing v2 balance survives browsing and canceling a new selection.
  await desktop.goto(`${base}/kampan`);
  await desktop.locator('[data-club-marker="slovan"]').click();
  assert.equal(await desktop.evaluate((key) => localStorage.getItem(key), key), saved);
  await desktop.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await desktop.keyboard.press("Escape");
  assert.equal(await desktop.evaluate((key) => localStorage.getItem(key), key), saved);
  console.log("PASS existing campaign unchanged on selection and dialog dismissal");

  const corrupt = await newPage();
  await corrupt.goto(base);
  await corrupt.evaluate((key) => localStorage.setItem(key, "{invalid"), key);
  await corrupt.goto(`${base}/kampan`);
  await corrupt.locator('[data-club-marker="levice"]').click();
  await corrupt.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await corrupt.getByRole("dialog").waitFor();
  await corrupt.keyboard.press("Escape");
  assert.equal(await corrupt.evaluate((key) => localStorage.getItem(key), key), "{invalid");
  console.log("PASS malformed save is preserved and requires explicit replacement");

  for (const width of [320, 375, 390, 768, 1024]) {
    const page = await newPage({ width, height: 900 });
    await page.goto(base);
    await noOverflow(page, `landing ${width}`);
    for (const club of clubs) await renderedLogo(page.locator(`[data-league-club="${club.id}"] [data-club-logo-frame]`), 104);
    if (width < 768) {
      await page.getByText("NAVIGÁCIA", { exact: true }).click();
      await page.getByRole("navigation", { name: "Mobilná navigácia", exact: true }).getByRole("link", { name: "O HRE", exact: true }).click();
      assert.equal(new URL(page.url()).hash, "#o-hre");
      assert.equal(await page.locator("header details").getAttribute("open"), null);
      await noOverflow(page, `mobile navigation ${width}`);
    }
    if (width === 390) await page.screenshot({ path: `${output}/landing-mobile.png`, fullPage: true });
    await page.goto(`${base}/kampan`);
    await noOverflow(page, `campaign ${width}`);
    // Click every marker at every viewport; no force-click or hidden control bypass.
    for (const club of clubs) {
      await page.locator(`[data-club-marker="${club.id}"]`).click();
      await selected(page, club);
    }
    await page.locator('input[value="slovan"]').check();
    await selected(page, clubs.find((club) => club.id === "slovan"));
    if (width === 390) await page.screenshot({ path: `${output}/campaign-mobile.png`, fullPage: true });
    await page.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
    await page.waitForURL("**/hra");
    await page.getByRole("heading", { level: 1, name: "BC Slovan Bratislava" }).waitFor();
    await noOverflow(page, `dashboard ${width}`);
    if (width < 1024) {
      await page.getByText("Herná navigácia", { exact: true }).click();
      await page.getByRole("link", { name: "Prehľad", exact: true }).waitFor();
      await noOverflow(page, `expanded dashboard navigation ${width}`);
      await page.getByText("Herná navigácia", { exact: true }).click();
    }
    if (width === 390) await page.screenshot({ path: `${output}/dashboard-mobile.png`, fullPage: true });
    await page.context().close();
  }
  console.log("PASS 320/375/390/768/1024px: no page overflow, all markers clickable, list selection and dashboard");

  const blocked = await newPage();
  await blocked.addInitScript(() => { Storage.prototype.setItem = function () { throw new DOMException("Blocked", "QuotaExceededError"); }; });
  await blocked.goto(`${base}/kampan`);
  await blocked.locator('[data-club-marker="levice"]').click();
  await blocked.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await blocked.getByRole("alert").filter({ hasText: "Kariéru sa nepodarilo uložiť" }).waitFor();
  assert.ok(blocked.url().endsWith("/kampan"));
  console.log("PASS storage failure shown without navigation or false save");
  const missing = await newPage();
  await missing.route("**/_next/image?**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("url") === "/clubs/inter-basket-bratislava.png") await route.fulfill({ status: 404, body: "" });
    else await route.continue();
  });
  await missing.goto(base);
  const fallback = missing.locator('[data-league-club="inter"] [data-club-logo-frame]');
  await fallback.scrollIntoViewIfNeeded();
  await fallback.getByText("Logo nie je dostupné", { exact: true }).waitFor();
  assert.equal(await fallback.locator("img").count(), 0);
  console.log("PASS unavailable logo uses a clear text fallback instead of a broken image");
  assert.deepEqual(errors, [], "Browser runtime errors");
  console.log(`Screenshots: ${output}`);
} finally {
  await browser.close();
}
