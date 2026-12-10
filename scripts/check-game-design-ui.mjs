// Isolated visual regression of the career presentation; no user browser data.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createBaseCampaign:createCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {emptyTactics,recommendStarters,automaticRotation,saveTactics}=load("../src/lib/tactics.ts");
const {fixtureFor}=load("../src/lib/simulation/fixtures.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const base=process.env.SBL_PREVIEW_URL??"http://localhost:3100",key="sbl-manager:campaign:v2",output="/tmp/sbl-game-design-qa";
const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").slice(0,6)];
let career=createCampaign("prievidza");for(const p of players)career=signPlayer(career,p);career=confirmMatchday(career,players.map(p=>p.id),playerCatalog);
const plan=emptyTactics();plan.starters=recommendStarters(career.confirmedMatchday,playerCatalog,{});plan.rotation=automaticRotation(plan.starters,career.confirmedMatchday);career=saveTactics(career,plan,playerCatalog);career=playNextMatch(advanceGameTime(career,"event"),fixtureFor(career,1).fixtureId,playerCatalog);
const browser=await chromium.launch({headless:true});const errors=[];
try{
 await mkdir(output,{recursive:true});const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);await page.evaluate(({key,career})=>localStorage.setItem(key,JSON.stringify(career)),{key,career});
 const asset=await page.request.get(`${base}/images/career-arena.webp`);assert.equal(asset.status(),200);assert.ok((await asset.body()).length<200000);
 const routes=[["/","home"],["/kampan","clubs"],["/hra","career"],["/hra/supiska","market"],["/hra/taktika","tactics"],["/hra/zapasy","match"],["/hra/hraci/lukas-bolek","profile"],["/hra/databaza","archive"]];
 for(const width of [1440,768,375,320]){
  await page.setViewportSize({width,height:1000});
  for(const [route,label] of routes){
   await page.goto(base+route);await page.getByRole("heading",{level:1}).waitFor();await page.evaluate(()=>document.fonts.ready);
   const dimensions=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);assert.ok(dimensions[1]<=dimensions[0],`${label} ${width}: ${dimensions}`);
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),"dark");
   assert.ok(await page.getByRole("heading",{level:1}).evaluate(el=>getComputedStyle(el).fontFamily.includes("Barlow")),`display font ${label}`);
   if(width===1440||width===375)await page.screenshot({path:`${output}/${label}-${width}.png`,fullPage:true});
  }
 }
 await page.goto(`${base}/hra/supiska`);await page.getByLabel("Meno hráča",{exact:true}).focus();
 assert.notEqual(await page.getByLabel("Meno hráča",{exact:true}).evaluate(el=>getComputedStyle(el).outlineStyle),"none");
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),career);
 assert.deepEqual(errors,[]);console.log("PASS all eight screens at 320/375/768/1440px, dark theme, sports display font, arena asset, focus styles and unchanged career. Screenshots: "+output);
}finally{await browser.close();}
