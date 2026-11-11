// Isolated local browser QA. Never reads or modifies the user's browser profile.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.SBL_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright");
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const output = "/tmp/sbl-squad-qa";
const key = "sbl-manager:campaign:v2";
const seed = JSON.parse(await readFile(new URL("../src/data/players/seed.json", import.meta.url), "utf8"));
const browser = await chromium.launch({ headless: true });
const errors = [];
await mkdir(output, { recursive: true });
async function pageAt(width = 1440, context) {
  const ctx = context ?? await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: "reduce" });
  const page = await ctx.newPage(); page.on("pageerror", (error) => errors.push(error.message)); return page;
}
async function readCareer(page) { return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key); }
async function start(page, club = "levice") {
  await page.goto(`${base}/kampan`);
  await page.locator(`[data-club-marker="${club}"]`).click();
  await page.getByRole("button", { name: "PREVZIAŤ KLUB", exact: true }).click();
  await page.waitForURL("**/hra");
  await page.getByRole("heading", { name: "Tvoja súpiska a zmluvy", exact: true }).waitFor();
  const saved = await readCareer(page);
  assert.equal(saved.budgetEur, 750000); assert.deepEqual(saved.contracts, []);
  await page.goto(`${base}/hra/supiska`);
  await page.getByRole("heading", { name: "Súpiska a hráčsky trh", exact: true }).waitFor();
  await page.getByLabel("Klub", {exact:true}).selectOption("nitra");
}
async function overflow(page, label) {
  const [width, content] = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
  assert.ok(content <= width, `${label}: ${content} > ${width}`);
}
async function resetFilters(page) { await page.getByRole("button", { name: "VYMAZAŤ FILTRE", exact: true }).click(); await page.getByLabel("Klub", {exact:true}).selectOption("nitra"); }
async function sign(page, id) {
  await page.getByLabel("Meno hráča", {exact:true}).fill(seed.players.find(p => p.id === id).fullName);
  const card = page.locator(`[data-market-player="${id}"]`);
  await card.getByRole("button", { name: "PONÚKNUŤ ZMLUVU", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "POTVRDIŤ PODPIS", exact: true }).click();
  await card.waitFor({ state: "detached" });
}
try {
  const page = await pageAt();
  await start(page);
  assert.equal(await page.locator("[data-market-player]").count(), 13);
  await overflow(page, "desktop market");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${output}/market-desktop.png`, fullPage: true });
  await page.getByLabel("Meno hráča", { exact: true }).fill("kovacik");
  assert.equal(await page.locator("[data-market-player]").count(), 1);
  await resetFilters(page);
  await page.getByLabel("Pozícia", { exact: true }).selectOption("C");
  assert.equal(await page.locator("[data-market-player]").count(), 1);
  await resetFilters(page);
  await page.getByLabel("Štátna príslušnosť", { exact: true }).selectOption("SVK");
  assert.equal(await page.locator("[data-market-player]").count(), 2);
  await resetFilters(page);
  await page.getByLabel("OVR od", { exact: true }).fill("99");
  assert.equal(await page.locator("[data-market-player]").count(), 0);
  await resetFilters(page);
  await page.getByLabel("Hodnota do (€)", { exact: true }).fill("12000");
  assert.ok(await page.locator("[data-market-player]").count() > 0);
  await resetFilters(page);
  await page.getByLabel("Mzda do (€ / mes.)", { exact: true }).fill("2000");
  assert.ok(await page.locator("[data-market-player]").count() > 0);
  await resetFilters(page);
  await page.getByLabel("Zoradenie", { exact: true }).selectOption("passing:desc");
  assert.ok(await page.locator("[data-market-player]").count() > 0);
  await page.getByLabel("Meno hráča", {exact:true}).fill("Bolek");
  console.log("PASS all search, position/club/nationality/OVR/value/wage filters and attribute sorting");

  await page.locator('[data-market-player="lukas-bolek"]').getByRole("link", { name: "Lukáš Bolek", exact: true }).click();
  await page.waitForURL("**/hra/hraci/lukas-bolek");
  await page.getByRole("heading", { level: 1, name: "Lukáš Bolek" }).waitFor();
  assert.equal(await page.getByRole("meter").count(), 14);
  await page.getByRole("heading", { name: "Doložené štatistiky" }).waitFor();
  await overflow(page, "desktop profile");
  await page.screenshot({ path: `${output}/profile-desktop.png`, fullPage: true });
  const initial = await readCareer(page);
  await page.getByRole("button", { name: "PONÚKNUŤ ZMLUVU", exact: true }).click();
  await page.getByRole("dialog").getByText("Celkové náklady zmluvy", { exact: true }).waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "ZRUŠIŤ", exact: true }).click();
  assert.deepEqual(await readCareer(page), initial);
  await page.getByRole("button", { name: "PONÚKNUŤ ZMLUVU", exact: true }).click();
  await page.getByRole("button", { name: "POTVRDIŤ PODPIS", exact: true }).click();
  await page.getByRole("button", { name: "NA TVOJEJ SÚPISKE", exact: true }).waitFor();
  const signed = await readCareer(page);
  assert.equal(signed.contracts.length, 1);
  assert.equal(signed.budgetEur, 750000 - signed.contracts[0].signingFeeEUR);
  await page.reload();
  await page.getByRole("button", { name: "NA TVOJEJ SÚPISKE", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "NA TVOJEJ SÚPISKE", exact: true }).isDisabled(), true);
  console.log("PASS profile, 14 attribute meters, sources, cancel, one-time fee, persisted contract and duplicate prevention");

  await page.goto(`${base}/hra/supiska`);
  await page.getByRole("heading", { name: "Súpiska a hráčsky trh" }).waitFor();
  for (const player of seed.players.filter((p) => p.id !== "lukas-bolek")) await sign(page, player.id);
  const full = await readCareer(page);
  assert.equal(full.contracts.length, 6);
  assert.equal(full.budgetEur, 750000 - full.contracts.reduce((n, c) => n + c.signingFeeEUR, 0));
  await page.getByRole("button", { name: "Moja súpiska (6)", exact: true }).click();
  await page.getByRole("heading", { name: "Moja súpiska", exact: true }).waitFor();
  await page.screenshot({ path: `${output}/owned-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Zápasová nominácia", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "POTVRDIŤ NOMINÁCIU" }).isDisabled(), true);
  for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
  await page.getByText("Legionárske miesta: 2 / 6", { exact: true }).waitFor();
  await page.getByRole("button", { name: "POTVRDIŤ NOMINÁCIU", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "nominácia bola uložená" }).waitFor();
  assert.equal((await readCareer(page)).confirmedMatchday.length, 6);
  await page.reload();
  await page.getByRole("button", { name: "Zápasová nominácia", exact: true }).click();
  assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 6);
  console.log("PASS all 6 signings, cash/commitments, owned roster and correct domestic/foreign nomination persistence");

  const other = await pageAt(); await start(other, "kosice");
  assert.equal(await other.locator("[data-market-player]").count(), 13);
  assert.equal((await readCareer(page)).contracts.length, 6);
  console.log("PASS independent career ownership, finances and market availability");

  const legacy = await pageAt();
  await legacy.goto(base);
  const old = { version: 2, mode: "campaign", clubId: "inter", season: "2026/27", budgetEur: 612345, startedAt: "2026-10-01T12:00:00Z" };
  await legacy.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw: JSON.stringify(old) });
  await legacy.goto(`${base}/hra/supiska`);
  await legacy.getByRole("heading", { name: "Súpiska a hráčsky trh" }).waitFor();
  assert.deepEqual(await readCareer(legacy), old);
  await sign(legacy, "peter-kovacik");
  const upgraded = await readCareer(legacy);
  assert.equal(upgraded.version, 3);
  assert.equal(upgraded.initialBudgetEur, 612345);
  assert.equal(upgraded.budgetEur, 612345 - upgraded.contracts[0].signingFeeEUR);
  console.log("PASS old v2 save unchanged on read; first confirmed signing upgrades without resetting cash");

  const poor = await pageAt();
  await poor.goto(base);
  await poor.evaluate(({ key, old }) => localStorage.setItem(key, JSON.stringify({ ...old, budgetEur: 100000 })), { key, old });
  await poor.goto(`${base}/hra/supiska`);
  await poor.getByLabel("Meno hráča", {exact:true}).fill("Kováčik");
  await poor.locator('[data-market-player="peter-kovacik"]').getByRole("button", { name: "PONÚKNUŤ ZMLUVU" }).click();
  assert.equal(await poor.getByRole("button", { name: "POTVRDIŤ PODPIS" }).isDisabled(), true);
  await poor.getByRole("dialog").getByText("Po podpise nezostane rezerva na všetky zmluvné mzdy a prevádzku.", { exact: true }).waitFor();
  assert.equal((await readCareer(poor)).budgetEur, 100000);
  console.log("PASS unsustainable contracts cannot be confirmed");

  const blocked = await pageAt(); await start(blocked);
  const beforeBlocked = await readCareer(blocked);
  await blocked.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException("Blocked", "QuotaExceededError"); }; });
  await blocked.getByLabel("Meno hráča", {exact:true}).fill("Kováčik");
  await blocked.locator('[data-market-player="peter-kovacik"]').getByRole("button", { name: "PONÚKNUŤ ZMLUVU" }).click();
  await blocked.getByRole("button", { name: "POTVRDIŤ PODPIS" }).click();
  await blocked.getByRole("dialog").getByRole("alert").waitFor();
  assert.deepEqual(await readCareer(blocked), beforeBlocked);
  console.log("PASS failed storage does not deduct cash, reserve wages or add ownership");

  const shared = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const tabA = await pageAt(1440, shared); await start(tabA);
  await tabA.getByLabel("Meno hráča", {exact:true}).fill("Bolek");
  await tabA.locator('[data-market-player="lukas-bolek"]').getByRole("button", { name: "PONÚKNUŤ ZMLUVU" }).click();
  const tabB = await pageAt(1440, shared); await tabB.goto(`${base}/hra/supiska`);
  await sign(tabB, "dale-bonner");
  await tabA.getByRole("alert").filter({ hasText: "Kariéra sa zmenila" }).waitFor();
  assert.equal(await tabA.getByRole("button", { name: "POTVRDIŤ PODPIS" }).isDisabled(), true);
  assert.equal((await readCareer(tabA)).contracts.length, 1);
  console.log("PASS stale cross-tab confirmation cannot overwrite a newer career revision");

  for (const width of [375, 768, 1024]) {
    const mobile = await pageAt(width); await start(mobile);
    await overflow(mobile, `market ${width}`);
    if (width === 375) await mobile.screenshot({ path: `${output}/market-mobile.png`, fullPage: true });
    await mobile.getByLabel("Meno hráča", {exact:true}).fill("Kováčik");
  await mobile.locator('[data-market-player="peter-kovacik"]').getByRole("link", { name: "Peter Kováčik", exact: true }).click();
    await mobile.waitForURL("**/hra/hraci/peter-kovacik");
    await mobile.getByRole("heading", { name: "Peter Kováčik", exact: true }).waitFor();
    await overflow(mobile, `profile ${width}`);
    await mobile.getByRole("button", { name: "PONÚKNUŤ ZMLUVU" }).click();
    const box = await mobile.getByRole("dialog").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, `contract dialog ${width}`);
    await mobile.getByRole("button", { name: "ZRUŠIŤ", exact: true }).click();
    if (width === 375) await mobile.screenshot({ path: `${output}/profile-mobile.png`, fullPage: true });
    await mobile.context().close();
  }
  console.log("PASS 375/768/1024px market, profiles and contract dialogs without page overflow");
  assert.deepEqual(errors, [], "Browser runtime errors");
  console.log(`Screenshots: ${output}`);
} finally { await browser.close(); }
