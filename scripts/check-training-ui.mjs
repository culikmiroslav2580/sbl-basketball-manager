import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { load, playLeague, preparedCareer, preseason } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const moduleUrl = process.env.SBL_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright";
const { chromium } = await import(moduleUrl);
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const output = process.env.SBL_QA_OUTPUT ?? "/tmp/sbl-training-qa";
const { CAMPAIGN_STORAGE_KEY: key } = load("../src/lib/career-state.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { assignTraining } = load("../src/lib/players/training.ts");

const firstSave = preparedCareer("levice", "sbl-phase-5-ui");
const first = firstSave.contracts[0];
const preseasonSave = preseason(assignTraining(firstSave, firstSave.contracts.map(c => c.playerId), { plan: "balanced", intensity: "medium" }));
const errors = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
const playerTraining = career => career.contracts[0].instance.development.training;

async function noOverflow(page) {
  const size = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
  assert.ok(size.content <= size.viewport, `horizontal overflow: ${JSON.stringify(size)}`);
}

async function newPage(viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  page.on("pageerror", error => errors.push(error.message));
  return page;
}

try {
  for (const width of [1440, 375, 320]) {
    const page = await newPage({ width, height: width === 1440 ? 1000 : 812 });
    await page.goto(base);
    await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, JSON.stringify(preseasonSave)]);
    await page.goto(`${base}/hra`);
    if (width < 1024) await page.locator("aside summary").click();
    await page.getByRole("link", { name: "Tréning", exact: true }).click();
    await page.getByRole("heading", { name: "Individuálny tréning", exact: true }).waitFor();
    await noOverflow(page);
    const bulk = page.getByRole("form", { name: "Hromadný tréning" });
    await bulk.getByLabel("Plán").selectOption("recovery");
    await bulk.getByRole("button", { name: "Nastaviť všetkým" }).click();
    await page.getByText("Plán bol uložený pre všetkých vybraných hráčov.", { exact: true }).waitFor();
    assert.ok((await read(page)).contracts.every(c => c.instance.development.training.assignment.plan === "recovery"));

    const own = page.getByRole("form", { name: `Tréning: ${first.fullName}`, exact: true });
    await own.getByLabel("Plán").selectOption("shooting");
    await own.getByLabel("Intenzita").selectOption("high");
    await own.getByRole("button", { name: "Uložiť plán" }).click();
    await page.getByText("Tréningový plán bol uložený.", { exact: true }).waitFor();
    const before = await read(page);
    assert.deepEqual(playerTraining(before).assignment, { plan: "shooting", intensity: "high" });
    assert.equal(before.budgetEur, preseasonSave.budgetEur);
    assert.deepEqual(before.transactions, preseasonSave.transactions);

    await page.getByRole("link", { name: "Otvoriť herný kalendár", exact: true }).click();
    const expected = before.calendar.day + 1;
    await page.getByRole("button", { name: "Pokračovať o deň", exact: true }).click();
    await page.waitForFunction(([key, expected]) => JSON.parse(localStorage.getItem(key)).calendar.day === expected, [key, expected]);
    const after = await read(page);
    assert.ok(playerTraining(after).trainingXp > playerTraining(before).trainingXp);
    assert.ok(after.contracts[0].fitness < after.contracts[1].fitness);
    assert.equal(after.contracts[1].instance.development.training.trainingXp, before.contracts[1].instance.development.training.trainingXp);

    await page.goto(`${base}/hra/trening`);
    await own.waitFor();
    assert.equal(await own.getByLabel("Plán").inputValue(), "shooting");
    assert.deepEqual(await read(page), after);
    await page.locator("article").filter({ has: own }).getByText("Atribútové zmeny a história rozvoja", { exact: true }).click();
    await noOverflow(page);
    await page.screenshot({ path: `${output}/training-${width}.png`, fullPage: true });

    await page.getByRole("link", { name: first.fullName, exact: true }).click();
    await page.getByText("Rozvoj atribútov a vývoj OVR", { exact: true }).click();
    for (const label of ["Pri podpise", "Teraz", "Rozdiel"]) await page.getByRole("columnheader", { name: label }).waitFor();
    assert.ok(await page.locator("details[open] time").count() > 0);
    await noOverflow(page);

    if (width === 1440) {
      await page.goto(`${base}/hra/trening`);
      await own.waitFor();
      await page.evaluate(key => {
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function (storageKey, value) {
          if (storageKey === key) throw new DOMException("Test quota", "QuotaExceededError");
          return original.call(this, storageKey, value);
        };
      }, key);
      await own.getByLabel("Plán").selectOption("balanced");
      await own.getByRole("button", { name: "Uložiť plán" }).click();
      await page.getByRole("alert").filter({ hasText: "Pôvodná kariéra zostala zachovaná" }).waitFor();
      assert.deepEqual(await read(page), after);
    }
    await page.context().close();
    console.log(`PASS ${width}px: plans, virtual training, reload, history and profile`);
  }

  let state = enterLeague(preseasonSave);
  for (let round = 0; round < totalRounds; round++) state = playLeague(state);
  const regular = state;
  state = enterPostseason(regular);
  while (!postseasonView(state).champion) state = playoffDay(state);

  const storage = [
    [`sbl-manager:backup:player-system-v1:${state.careerId}`, JSON.stringify(firstSave)],
    [`sbl-manager:backup:league-v1:${state.careerId}`, JSON.stringify(preseasonSave)],
    [`sbl-manager:backup:postseason-v1:${state.careerId}`, JSON.stringify(regular)],
    [key, JSON.stringify(state)],
  ];
  const probe = await newPage({ width: 1440, height: 1000 });
  await probe.goto(base);
  const units = await probe.evaluate(entries => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
    return entries.reduce((sum, [key]) => sum + key.length + localStorage.getItem(key).length, 0);
  }, storage);
  assert.equal(units, storage.reduce((sum, [key, value]) => sum + key.length + value.length, 0));
  await probe.goto(`${base}/hra/trening`);
  await probe.getByRole("heading", { name: "Individuálny tréning", exact: true }).waitFor();
  await probe.context().close();
  assert.deepEqual(errors, []);
  console.log(`PASS completed career and three backups in Chromium: ${units} UTF-16 code units`);
} finally { await browser.close(); }
