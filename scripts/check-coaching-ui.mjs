import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { load, playLeague, preparedCareer, preseason } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const moduleUrl = process.env.SBL_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright";
const { chromium } = await import(moduleUrl);
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const output = process.env.SBL_QA_OUTPUT ?? "/tmp/sbl-coaching-qa";
const { CAMPAIGN_STORAGE_KEY: key } = load("../src/lib/career-state.ts");
const { coachCatalog, COACHING_POSITIONS } = load("../src/data/coaching-staff.ts");
const { hireCoach } = load("../src/lib/coaching-staff.ts");
const { financialSummary } = load("../src/lib/players/economy.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { totalRounds } = load("../src/lib/competition/league-rules.ts");
const start = preparedCareer("levice", "sbl-phase-5.2-ui");
const first = start.contracts[0];
const trained = assignTraining(start, [first.playerId], { plan: "shooting", intensity: "medium" });
const candidate = coachCatalog.find(coach => coach.role === "shooting" && coach.quality === 34);
const errors = [];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const read = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
async function noOverflow(page) {
  const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(size[0] <= size[1], `horizontal overflow: ${size}`);
}
async function setCareer(page, career) {
  await page.goto(base);
  await page.evaluate(([key, raw]) => localStorage.setItem(key, raw), [key, JSON.stringify(career)]);
}

try {
  for (const width of [1440, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 1000 : 812 }, reducedMotion: "reduce" });
    page.on("pageerror", error => errors.push(error.message));
    await setCareer(page, trained);
    await page.goto(`${base}/hra`);
    if (width < 1024) await page.locator("aside summary").click();
    await page.getByRole("link", { name: "Personál", exact: true }).click();
    await page.getByRole("heading", { name: "Trénerský personál" }).waitFor();
    assert.equal(await page.getByText("Voľná pozícia", { exact: true }).count(), 6);
    await page.getByLabel("Pozícia", { exact: true }).selectOption("shooting");
    await page.getByLabel("Minimálna kvalita").selectOption("85");
    await page.getByText("Zobrazených trénerov: 2").waitFor();
    await page.getByLabel("Maximálny poplatok").selectOption("1000");
    await page.getByText("Zobrazených trénerov: 0").waitFor();
    await page.getByLabel("Minimálna kvalita").selectOption("0");
    const card = page.getByRole("article", { name: candidate.name, exact: true });
    await card.getByRole("button", { name: "Zobraziť zmluvu" }).click();
    const modal = page.getByRole("dialog");
    await modal.getByText("Mzdová rezerva zmluvy", { exact: true }).waitFor();
    await noOverflow(page);
    await modal.getByRole("button", { name: "Zrušiť" }).click();
    assert.deepEqual(await read(page), trained);
    await card.getByRole("button", { name: "Zobraziť zmluvu" }).click();
    await modal.getByRole("button", { name: "Potvrdiť podpis" }).click();
    await page.getByText(`${candidate.name} · zmluva uložená.`, { exact: true }).waitFor();
    const signed = await read(page);
    assert.deepEqual(signed, hireCoach(trained, candidate.id, trained.calendar.day));
    assert.ok(await card.getByRole("button", { name: "Zobraziť zmluvu" }).isDisabled());
    await noOverflow(page);
    await page.screenshot({ path: `${output}/staff-${width}.png`, fullPage: false });

    await page.goto(`${base}/hra/trening`);
    await page.getByRole("region", { name: "Účinky personálu" }).getByText("Strelecká časť", { exact: true }).waitFor();
    await page.getByRole("link", { name: "Otvoriť herný kalendár", exact: true }).click();
    await page.getByRole("button", { name: "Pokračovať o deň", exact: true }).click();
    await page.waitForFunction(([key, day]) => JSON.parse(localStorage.getItem(key)).calendar.day > day, [key, trained.calendar.day]);
    const current = await read(page);
    assert.ok(current.contracts[0].instance.development.training.trainingXp > 4500);
    assert.equal(current.budgetEur, signed.budgetEur);
    assert.equal(financialSummary(current).staffCommittedWagesEUR, candidate.monthlyWageEUR * candidate.contractMonths);

    await page.goto(`${base}/hra/hraci/${first.playerId}`);
    await page.getByText(/Herný potenciál inštancie/).waitFor();
    await noOverflow(page);
    await page.goto(`${base}/hra/klub`);
    const squad = page.getByRole("region", { name: "Tvoje mužstvo" });
    await squad.getByText("Progres od podpisu", { exact: true }).waitFor();
    await page.getByRole("region", { name: "Katalógový klub" }).getByText("Star Player", { exact: true }).waitFor();
    await noOverflow(page);
    await page.goto(`${base}/hra/financie`);
    await page.getByRole("region", { name: "Záväzky personálu" }).waitFor();
    await page.context().close();
    console.log(`PASS ${width}px: filters, hire, reservation, training, potential, and club cards`);
  }

  const quota = await browser.newPage();
  await setCareer(quota, trained);
  await quota.goto(`${base}/hra/personal`);
  await quota.evaluate(activeKey => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (storageKey === activeKey) throw new DOMException("Test quota", "QuotaExceededError");
      return original.call(this, storageKey, value);
    };
  }, key);
  await quota.getByLabel("Pozícia", { exact: true }).selectOption("shooting");
  await quota.getByRole("article", { name: candidate.name, exact: true }).getByRole("button", { name: "Zobraziť zmluvu" }).click();
  await quota.getByRole("dialog").getByRole("button", { name: "Potvrdiť podpis" }).click();
  await quota.getByRole("alert").filter({ hasText: "Pôvodná kariéra zostala zachovaná" }).waitFor();
  assert.deepEqual(await read(quota), trained);
  await quota.context().close();

  const prepared = preseason(trained);
  const premium = COACHING_POSITIONS.reduce((career, role) => hireCoach(career, coachCatalog.find(c => c.role === role && c.quality === 94).id, career.calendar.day), prepared);
  let state = enterLeague(premium);
  for (let round = 0; round < totalRounds; round++) state = playLeague(state);
  const regular = state;
  state = enterPostseason(regular);
  while (!postseasonView(state).champion) state = playoffDay(state);
  const storage = [
    [`sbl-manager:backup:player-system-v1:${state.careerId}`, JSON.stringify(start)],
    [`sbl-manager:backup:league-v1:${state.careerId}`, JSON.stringify(premium)],
    [`sbl-manager:backup:postseason-v1:${state.careerId}`, JSON.stringify(regular)],
    [key, JSON.stringify(state)],
  ];
  const probe = await browser.newPage();
  await probe.goto(base);
  const units = await probe.evaluate(entries => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
    return entries.reduce((sum, [key]) => sum + key.length + localStorage.getItem(key).length, 0);
  }, storage);
  assert.equal(units, storage.reduce((sum, [key, value]) => sum + key.length + value.length, 0));
  await probe.goto(`${base}/hra/personal`);
  await probe.getByRole("region", { name: "Obsadenie pozícií" }).waitFor();
  assert.equal(await probe.getByText("Voľná pozícia", { exact: true }).count(), 0);
  await probe.context().close();
  assert.deepEqual(errors, []);
  console.log(`PASS quota failure and completed save with three backups: ${units} UTF-16 code units`);
} finally { await browser.close(); }
