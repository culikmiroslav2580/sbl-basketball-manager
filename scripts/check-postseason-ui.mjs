import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { load, preparedCareer } from "./audit-league-season.mjs";
import { finishedLeague, playoffDay } from "./audit-postseason.mjs";
const { chromium } = await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE ?? "/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const { enterPostseason, postseasonView, eliminated } = load("../src/lib/competition/postseason.ts");
const { seasonHistory } = load("../src/lib/competition/season-history.ts");
const { CAMPAIGN_STORAGE_KEY:key } = load("../src/lib/career-state.ts");
const base = process.env.SBL_QA_BASE ?? "http://localhost:3100";
const old = finishedLeague("levice","playoff-browser");
const raw = JSON.stringify(old);
const backup = `sbl-manager:backup:postseason-v1:${old.careerId}`;
let state = enterPostseason(old), available, replayState;
while (!postseasonView(state).champion) {
  if (eliminated(postseasonView(state),state.clubId)) available ??= state;
  const own = postseasonView(state).pending.find(f => [f.homeId,f.awayId].includes(state.clubId));
  state = playoffDay(state);
  if (own && !replayState) replayState = state;
}
const history = seasonHistory(state);
const browser = await chromium.launch();
const errors = [];

async function open(page,path) {
  await page.goto(base+path);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),path);
}
try {
  const page = await browser.newPage({viewport:{width:1440,height:1000}});
  page.on("pageerror",error=>errors.push(error.message));
  await open(page,"/hra/playoff");
  await page.evaluate(({key,raw,early,prep,careerId})=>{
    localStorage.setItem(key,raw);
    localStorage.setItem(`sbl-manager:backup:player-system-v1:${careerId}`,early);
    localStorage.setItem(`sbl-manager:backup:league-v1:${careerId}`,prep);
  },{key,raw,careerId:old.careerId,early:JSON.stringify(preparedCareer(old.clubId,old.careerId)),
    prep:JSON.stringify(Object.fromEntries(Object.entries(old).filter(([field])=>field!=="league")))});
  await page.reload();
  const enter = page.getByRole("button",{name:"Otvoriť play-in a play-off"});
  await enter.waitFor();
  await page.evaluate(key=>{
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(item,value) {
      if (item===key) throw new DOMException("Storage full","QuotaExceededError");
      return write.call(this,item,value);
    };
  },key);
  await enter.click();
  await page.getByRole("alert").filter({hasText:"Pôvodná kariéra zostala zachovaná"}).waitFor();
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);
  assert.equal(await page.evaluate(backup=>localStorage.getItem(backup),backup),raw);
  await page.reload();
  await enter.click();
  await page.getByRole("heading",{name:"Play-in",exact:true}).waitFor();
  await page.getByRole("button",{name:"Do najbližšieho kola"}).click();
  const scheduled = postseasonView(enterPostseason(old)).pending;
  if (scheduled.some(f=>[f.homeId,f.awayId].includes(old.clubId))) {
    await page.getByRole("link",{name:"Otvoriť zápasové centrum"}).click();
    await page.getByRole("button",{name:"ODOHRAŤ ZÁPAS",exact:true}).click();
    await page.getByRole("status").filter({hasText:"Zápas bol odohraný a uložený"}).waitFor();
  } else {
    await page.getByRole("button",{name:"Odohrať zápasy AI"}).click();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).postseason.games.length===2,key);
  }
  await page.goto(base+"/hra/financie");
  await page.getByRole("heading",{name:"Zúčtovanie play-in"}).waitFor();
  if (replayState) {
    await page.evaluate(({key,career})=>localStorage.setItem(key,JSON.stringify(career)),{key,career:replayState});
    await page.goto(base+"/hra/zapasy");
    await page.getByRole("button",{name:"PREHRAŤ ZÁZNAM"}).click();
    await page.getByRole("button",{name:"POZASTAVIŤ"}).click();
    await page.getByRole("button",{name:"ZOBRAZIŤ VÝSLEDOK"}).click();
    await page.getByRole("heading",{name:"Štatistiky tvojho tímu"}).waitFor();
  }
  const mobile = await browser.newPage({viewport:{width:375,height:812}});
  mobile.on("pageerror",error=>errors.push(error.message));
  await open(mobile,"/hra/playoff");
  await mobile.evaluate(({key,career})=>localStorage.setItem(key,JSON.stringify(career)),{key,career:available ?? state});
  await mobile.reload();
  if (available) await mobile.getByRole("button",{name:"Dosimulovať sezónu"}).click();
  await mobile.getByRole("heading",{name:"Vyhodnotenie sezóny"}).waitFor();
  await mobile.getByText("Herné ocenenia sezóny").waitFor();
  const finalSeries = mobile.getByRole("region",{name:"Finále",exact:true});
  await finalSeries.locator("summary").click();
  assert.equal(await finalSeries.locator("li").count(),history.series.at(-1).wins.reduce((a,b)=>a+b,0));
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log("Chromium desktop and mobile passed. Postseason migration, quota rollback, game day, finance, final series and awards checked.");
} finally {
  await browser.close();
}
