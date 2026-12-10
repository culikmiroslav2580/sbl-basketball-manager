import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { load, preparedCareer, preseason, playLeague } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";

const moduleUrl = process.env.SBL_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright";
const { chromium } = await import(moduleUrl);
const base = process.env.SBL_PREVIEW_URL ?? "http://localhost:3100";
const output = process.env.SBL_QA_OUTPUT ?? "/tmp/sbl-wellbeing-qa";
const { CAMPAIGN_STORAGE_KEY: key } = load("../src/lib/career-state.ts");
const { assignTraining } = load("../src/lib/players/training.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterPostseason, postseasonView } = load("../src/lib/competition/postseason.ts");
const { nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { playerWellbeing } = load("../src/lib/players/wellbeing-state.ts");

const firstSave = preparedCareer("levice", "sbl-phase-5.1-ui");
const firstMatch = advanceGameTime(firstSave, "event");
const played = playNextMatch(firstMatch, nextScheduledMatch(firstMatch).fixtureId, playerCatalog);
const nextMatch = advanceGameTime(played, "event");
const affected = nextMatch.contracts.find(c => playerWellbeing(c)[6].length && c.injuryStatus === "healthy");
assert.ok(affected);
const hurt = contract => {
  const values = [...playerWellbeing(contract)];
  const day = nextMatch.calendar.day;
  values[7] = [[day, day + 7, 1, 0, 0]];
  return { ...contract, injuryStatus: "injured", instance: { ...contract.instance, wellbeing: values } };
};
const oneInjured = { ...nextMatch, contracts: nextMatch.contracts.map(c => c.playerId === affected.playerId ? hurt(c) : c) };
const allInjured = { ...nextMatch, contracts: nextMatch.contracts.map(hurt) };

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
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
    await setCareer(page, oneInjured);
    await page.goto(`${base}/hra`);
    if (width < 1024) await page.locator("aside summary").click();
    await page.getByRole("link", { name: "Zdravie", exact: true }).click();
    await page.getByRole("heading", { name: "Zdravotný prehľad" }).waitFor();
    await noOverflow(page);
    const availability = page.getByRole("region", { name: "Dostupnosť hráčov" });
    await availability.getByText("1 nedostupných", { exact: false }).waitFor();
    await availability.getByRole("link", { name: affected.fullName, exact: true }).click();
    const profile = page.getByText("Spokojnosť s minutážou", { exact: true });
    await profile.waitFor();
    await page.getByText("Posledných päť hodnotení", { exact: true }).click();
    const ratings = page.locator("details[open] time");
    assert.ok(await ratings.count() >= 1);
    await noOverflow(page);
    await page.screenshot({ path: `${output}/profile-${width}.png`, fullPage: true });

    await page.goto(`${base}/hra/supiska`);
    await page.getByRole("button", { name: /Moja súpiska/ }).click();
    await page.getByText("Spokojnosť s minutážou", { exact: true }).first().waitFor();
    await noOverflow(page);

    await page.goto(`${base}/hra/zapasy`);
    await page.getByRole("button", { name: "NOMINOVAŤ SPÔSOBILÝCH" }).click();
    await page.getByText("Nominácia a rotácia boli zostavené zo spôsobilých hráčov.").waitFor();
    assert.ok(!(await read(page)).confirmedMatchday.includes(affected.playerId));
    await page.getByRole("button", { name: "ODOHRAŤ ZÁPAS" }).click();
    await page.getByText("Výsledok bol uložený.").waitFor();
    assert.ok(!(await read(page)).simulation.results.at(-1).players.some(p => p.playerId === affected.playerId));
    await page.context().close();
    console.log(`PASS ${width}px: health, profile, squad, lineup repair and completed match`);
  }

  const quota = await browser.newPage();
  await setCareer(quota, oneInjured);
  await quota.goto(`${base}/hra/zapasy`);
  await quota.evaluate(activeKey => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (storageKey === activeKey) throw new DOMException("Test quota", "QuotaExceededError");
      return original.call(this, storageKey, value);
    };
  }, key);
  await quota.getByRole("button", { name: "NOMINOVAŤ SPÔSOBILÝCH" }).click();
  await quota.getByRole("alert").filter({ hasText: "Pôvodná kariéra zostala zachovaná" }).waitFor();
  assert.deepEqual(await read(quota), oneInjured);
  await quota.context().close();

  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("pageerror", error => errors.push(error.message));
  await setCareer(page, allInjured);
  await page.goto(`${base}/hra/zapasy`);
  await page.getByRole("button", { name: "UZAVRIEŤ TERMÍN KONTUMÁCIOU" }).click();
  await page.getByRole("heading", { name: "Kontumácia", exact: true }).waitFor();
  await page.getByRole("button", { name: "Pokračovať o deň" }).click();
  await page.waitForFunction(([key, day]) => JSON.parse(localStorage.getItem(key)).calendar.day > day, [key, nextMatch.calendar.day]);
  assert.equal((await read(page)).simulation.results.at(-1).duration, 0);
  await page.context().close();

  const active = assignTraining(firstSave, firstSave.contracts.map(c => c.playerId), { plan: "balanced", intensity: "medium" });
  const preseasonSave = preseason(active);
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
  const probe = await browser.newPage();
  await probe.goto(base);
  const units = await probe.evaluate(entries => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
    return entries.reduce((sum, [key]) => sum + key.length + localStorage.getItem(key).length, 0);
  }, storage);
  assert.equal(units, storage.reduce((sum, [key, value]) => sum + key.length + value.length, 0));
  await probe.goto(`${base}/hra/zdravie`);
  await probe.getByRole("heading", { name: "Zdravotný prehľad" }).waitFor();
  await probe.context().close();
  assert.deepEqual(errors, []);
  console.log(`PASS quota failure, forfeit and calendar progress; complete season and three backups: ${units} UTF-16 code units`);
} finally { await browser.close(); }
