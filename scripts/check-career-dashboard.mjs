import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { load, playLeague, preparedCareer, preseason, repairInjuryLineup } from "./audit-league-season.mjs";
import { playoffDay } from "./audit-postseason.mjs";
import { readCareer } from "./storage-production-ui.mjs";

const { chromium } = await import(process.env.SBL_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright");
const { CAMPAIGN_STORAGE_KEY, createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { totalRounds } = load("../src/lib/competition/league-rules.ts");
const { enterPostseason, playoffLabels, postseasonView } = load("../src/lib/competition/postseason.ts");
const { gameDate, nextScheduledMatch } = load("../src/lib/game-calendar.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const app = process.env.SBL_PREVIEW_URL ?? "http://127.0.0.1:3110";
assert.ok(["localhost","127.0.0.1"].includes(new URL(app).hostname), "Use an isolated local preview");
const output = process.env.SBL_QA_OUTPUT;
if (output) await mkdir(output,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.SBL_CHROMIUM || undefined});
const empty = createCampaign("inter","manager-ui-empty","2026-09-24T00:00:00.000Z");
const signed = preparedCareer("handlova","manager-ui-signed");
const scheduled = repairInjuryLineup(advanceGameTime(signed,"event"));
const completed = playNextMatch(scheduled,nextScheduledMatch(scheduled).fixtureId,playerCatalog);
const errors = [];

async function career(state, width, height) {
  const context = await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror",error=>errors.push(error.message));
  const raw = JSON.stringify(state);
  assert.ok(parseCampaign(raw));
  // Seed the migration input once in a new browser context.
  await page.addInitScript(({key,raw})=>{
    if (sessionStorage.getItem("test-career-seeded")) return;
    localStorage.setItem(key,raw);
    sessionStorage.setItem("test-career-seeded","yes");
  },{key:CAMPAIGN_STORAGE_KEY,raw});
  await page.goto(app+"/hra");
  await page.getByRole("checkbox",{name:/Zatvoril som všetky ostatné karty/}).check();
  await page.getByRole("button",{name:"Migrovať kariéru"}).click();
  await page.getByRole("heading",{level:1}).waitFor();
  await page.getByRole("button",{name:"Skryť oznam"}).click();
  return {context,page};
}

async function screenshot(page,name,fullPage=false) {
  if (output) {
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:`${output}/${name}.png`,fullPage});
  }
}

try {
  if (process.env.SBL_BASELINE === "1") {
    for (const [width,height] of [[1440,900],[390,844]]) {
      const {page,context}=await career(empty,width,height);
      await screenshot(page,`pred-dashboard-${width}`);
      if (output && width===1440) await page.locator("aside").screenshot({path:output+"/pred-sidebar.png"});
      await context.close();
    }
  } else {
    const newContext = await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce"});
    const newPage = await newContext.newPage();
    await newPage.goto(app+"/kampan");
    await newPage.getByRole("radio",{name:/Inter Basket Bratislava/}).check();
    await newPage.getByRole("button",{name:"PREVZIAŤ KLUB"}).click();
    await newPage.getByRole("heading",{name:"Zostav svoj prvý tím"}).waitFor();
    assert.equal((await readCareer(newPage)).payload.contracts.length,0);
    await screenshot(newPage,"po-nova-kariera-390");
    await newContext.close();

    for (const [width,height] of [[1920,1080],[1440,900],[1366,768],[768,1024],[390,844],[375,800]]) {
      const {page,context}=await career(empty,width,height);
      await page.getByRole("heading",{name:"Zostav svoj prvý tím"}).waitFor();
      const bounds = await page.evaluate(()=>({viewport:innerWidth,content:document.documentElement.scrollWidth}));
      assert.ok(bounds.content<=bounds.viewport,`Horizontal overflow at ${width}: ${bounds.content}`);
      const match = page.getByRole("region",{name:"Najbližší zápas"});
      await match.waitFor();
      assert.equal(await match.locator("[data-club-logo-frame]").count(),2);
      assert.equal(await match.locator("time").getAttribute("datetime"),gameDate(nextScheduledMatch(empty).day));
      assert.equal(await page.locator('[data-career-date]').getAttribute("datetime"),gameDate(empty.calendar.day));
      if ([1440,390].includes(width)) await screenshot(page,`po-dashboard-${width}`);
      if (output && width===1440) await page.locator("aside").screenshot({path:output+"/po-sidebar.png"});
      if (width===375) {
        const menu=page.getByRole("button",{name:"Herná navigácia"});
        await menu.focus();
        await page.keyboard.press("Enter");
        const dialog=page.getByRole("dialog",{name:"Herná navigácia"});
        await dialog.getByRole("link",{name:"Taktika",exact:true}).waitFor();
        await screenshot(page,"po-mobilna-navigacia");
        await page.keyboard.press("Escape");
        await dialog.waitFor({state:"hidden"});
        assert.ok(await menu.evaluate(element=>element===document.activeElement));
        await page.getByRole("link",{name:"OTVORIŤ HRÁČSKY TRH"}).click();
        await page.getByRole("heading",{name:"Súpiska a hráčsky trh"}).waitFor();
      }
      if (width===1440) {
        const nav=page.getByRole("navigation",{name:"Hlavná herná navigácia"});
        assert.equal(await nav.getByRole("link").count(),18);
        assert.equal(await nav.getByRole("link",{name:"Prehľad",exact:true}).getAttribute("aria-current"),"page");
        await page.getByRole("button",{name:"Pokračovať o deň"}).click();
        await page.waitForFunction(date=>document.querySelector("[data-career-date]")?.getAttribute("datetime")===date,gameDate(empty.calendar.day+1));
        await page.reload();
        await page.locator(`[data-career-date][datetime="${gameDate(empty.calendar.day+1)}"]`).waitFor();
      }
      await context.close();
    }
    for (const [state, label, width, height] of [
      [signed,"podpisy",390,844],[scheduled,"zapas",1440,900],[completed,"vysledok",1440,900],
    ]) {
      const {page,context}=await career(state,width,height);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Horizontal overflow: ${label}`);
      await page.getByRole("heading",{name:"Tvoje mužstvo"}).waitFor();
      assert.ok(await page.locator('[data-career-highlight="star"]').count());
      if (label==="podpisy") await screenshot(page,"po-podpisani-390",true);
      if (label==="zapas") {
        await page.getByText("Zápasový deň",{exact:true}).waitFor();
        assert.equal(await page.getByRole("button",{name:"Pokračovať o deň"}).isDisabled(),true);
        await page.getByRole("link",{name:"Pripraviť taktiku",exact:true}).click();
        await page.waitForURL("**/hra/taktika");
      }
      if (label==="vysledok") {
        const result=completed.simulation.results[0];
        await page.getByRole("list",{name:"Posledné zápasy"}).getByText(`${result.ownScore} : ${result.opponentScore}`,{exact:true}).waitFor();
        assert.equal(await page.getByRole("heading",{name:"Príprava mužstva"}).count(),0);
        const saved = (await readCareer(page)).payload;
        assert.deepEqual(saved,parseCampaign(JSON.stringify(completed)));
        await page.reload();
        await page.getByRole("list",{name:"Posledné zápasy"}).getByText(`${result.ownScore} : ${result.opponentScore}`,{exact:true}).waitFor();
        assert.deepEqual((await readCareer(page)).payload,saved);
        await screenshot(page,"po-odohranom-zapase",true);
      }
      await context.close();
    }
    const preparation = preseason(signed);
    const league = enterLeague(preparation);
    const seasonOpening = await career(preparation,1440,900);
    await seasonOpening.page.getByRole("button",{name:"Vstúpiť do ligy"}).click();
    await seasonOpening.page.getByText("TIPOS SBL · 1. kolo",{exact:true}).waitFor();
    await seasonOpening.context.close();

    let postseason = league;
    for (let round=0; round<totalRounds; round++) postseason = playLeague(postseason);
    postseason = enterPostseason(postseason);
    const playoff = await career(postseason,1440,900);
    const pending = postseasonView(postseason).pending;
    const own = pending.find(row=>[row.homeId,row.awayId].includes(postseason.clubId));
    await playoff.page.getByText(own ? `${playoffLabels[own.stage]} · ${own.round}. zápas` :
      "Tvoj klub v najbližšom hracom dni nenastúpi.",{exact:true}).waitFor();
    await playoff.context.close();

    while (!postseasonView(postseason).champion) postseason = playoffDay(postseason);
    const finish = await career(postseason,390,844);
    await finish.page.getByRole("link",{name:"Súhrn sezóny",exact:true}).waitFor();
    assert.ok(await finish.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await finish.context.close();

    assert.deepEqual(errors,[]);
    console.log("PASS six viewports, keyboard drawer, progression and reload, market/tactics links, new and existing careers, preseason/league/playoff/season end");
  }
} finally {
  await browser.close();
}
