import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { load, playLeague, preparedCareer, preseason } from "./audit-league-season.mjs";

const { chromium } = await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE ?? "/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const { CAMPAIGN_STORAGE_KEY: key } = load("../src/lib/career-state.ts");
const { leagueClubIds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const base = process.env.SBL_QA_BASE ?? "http://localhost:3100";
const club = leagueClubIds[0];
const prep = preseason(preparedCareer(club, "league-browser"));
const raw = JSON.stringify(prep);
const backup = `sbl-manager:backup:league-v1:${prep.careerId}`;
const errors = [];
const browser = await chromium.launch({ headless: true });

async function checkWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Horizontal overflow at ${page.url()}`);
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await desktop.newPage();
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`${base}/hra`);
  await page.evaluate(({key,raw}) => localStorage.setItem(key,raw), {key,raw});
  await page.reload();
  const enter = page.getByRole("button", {name: "Vstúpiť do ligy"});
  await enter.waitFor();
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (item,value) {
      if (item === key) throw new DOMException("Storage full", "QuotaExceededError");
      return write.call(this,item,value);
    };
  }, key);
  await enter.click();
  await page.getByRole("alert").filter({hasText: "Pôvodná kariéra zostala zachovaná"}).waitFor();
  assert.deepEqual(await page.evaluate(({key,backup}) => [localStorage.getItem(key),localStorage.getItem(backup)], {key,backup}), [raw,raw]);
  await page.reload();
  await enter.click();
  await page.getByRole("heading", {name:"Základná časť · prvá fáza"}).waitFor();
  const getCurrent = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)),key);
  assert.equal((await getCurrent()).budgetEur,prep.budgetEur);
  await checkWidth(page);
  await page.goto(`${base}/hra/kalendar`);
  await page.getByRole("heading", {name:"Herný kalendár"}).waitFor();
  await checkWidth(page);
  await page.getByRole("button", {name:"Do najbližšieho kola"}).click();
  await page.getByRole("button", {name:"Spracovať voľné kolo"}).click();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).league.games.length === 5,key);
  assert.equal((await getCurrent()).budgetEur,prep.budgetEur);
  await page.getByRole("button", {name:"Do najbližšieho kola"}).click();
  await page.getByRole("link", {name:"Otvoriť zápasové centrum"}).click();
  await page.getByRole("button", {name:"ODOHRAŤ ZÁPAS",exact:true}).click();
  await page.getByRole("status").filter({hasText:"Zápas bol odohraný a uložený"}).waitFor();
  await page.reload();
  await page.getByRole("button", {name:"PREHRAŤ ZÁZNAM"}).click();
  await page.getByRole("button", {name:"POZASTAVIŤ"}).click();
  await page.getByRole("button", {name:"ZOBRAZIŤ VÝSLEDOK"}).click();
  await page.getByRole("heading", {name:"Štatistiky tvojho tímu"}).waitFor();
  await checkWidth(page);
  await page.goto(`${base}/hra/financie`);
  await page.getByRole("heading", {name:"Ligové zúčtovanie"}).waitFor();
  await checkWidth(page);

  let completed = enterLeague(prep);
  for (let round=1; round<=33; round++) completed = playLeague(completed);
  const mobile = await desktop.newPage({ viewport: { width:375, height:812 } });
  await mobile.setViewportSize({width:375,height:812});
  mobile.on("pageerror", error => errors.push(error.message));
  await mobile.goto(`${base}/hra/tabulka`);
  await mobile.evaluate(({key,completed}) => localStorage.setItem(key, JSON.stringify(completed)), {key,completed});
  await mobile.reload();
  await mobile.getByRole("heading", {name:"Ligová tabuľka"}).waitFor();
  assert.equal(await mobile.locator("tbody tr").count(),11);
  await checkWidth(mobile);
  await mobile.getByRole("button", {name:"Program",exact:true}).click();
  await mobile.getByLabel("Klub", {exact:true}).selectOption(club);
  assert.equal(await mobile.locator("section li").count(),30);
  await mobile.getByRole("button", {name:"Výsledky",exact:true}).click();
  await mobile.getByLabel("Súťaž", {exact:true}).selectOption("preseason");
  assert.equal(await mobile.locator("section li").count(),20);
  await mobile.getByRole("button", {name:"Hráčske štatistiky",exact:true}).click();
  await mobile.getByLabel("Súťaž", {exact:true}).selectOption("league");
  await mobile.getByLabel("Metrika").selectOption("fg");
  assert.ok(await mobile.locator("section li").count() > 0);
  await mobile.getByRole("button", {name:"Tímové štatistiky",exact:true}).click();
  await mobile.getByText(/30 záp.*čisté ligové príjmy/).waitFor();
  await checkWidth(mobile);
  for (const [path, name] of [["/hra","Ligový prehľad"],["/hra/kalendar","Mesačný kalendár"],["/hra/financie","Finančný stav klubu"],["/hra/zapasy","Pripravenosť tímu"]]) {
    await mobile.goto(`${base}${path}`);
    await mobile.getByRole("region",{name}).waitFor();
    await checkWidth(mobile);
  }
  assert.deepEqual(errors,[]);
  console.log("Chromium 1440 × 1000 and 375 × 812 passed. Migration, quota rollback, bye, replay, ledger, filters and full-season save checked.");
} finally {
  await browser.close();
}
