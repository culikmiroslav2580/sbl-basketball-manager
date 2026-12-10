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
const {formatBudget}=load("../src/data/clubs.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {emptyTactics,recommendStarters,automaticRotation,saveTactics}=load("../src/lib/tactics.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {fixtureFor}=load("../src/lib/simulation/fixtures.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true}),key="sbl-manager:campaign:v2",base="http://localhost:3100",errors=[];
const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").slice(0,6)];
let fixture=createCampaign("levice");for(const p of players)fixture=signPlayer(fixture,p);fixture=confirmMatchday(fixture,players.map(p=>p.id),playerCatalog);
const plan=emptyTactics();plan.starters=recommendStarters(fixture.confirmedMatchday,playerCatalog,{});plan.rotation=automaticRotation(plan.starters,fixture.confirmedMatchday);fixture=saveTactics(fixture,plan,playerCatalog);fixture=playNextMatch(advanceGameTime(fixture,"event"),fixtureFor(fixture,1).fixtureId,playerCatalog);
const normalize=text=>text.replaceAll(/\s/g,"");
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c:fixture});
 const before=await page.evaluate(key=>localStorage.getItem(key),key);
 await page.goto(`${base}/hra/financie`);await page.getByRole("heading",{level:1,name:"Financie",exact:true}).waitFor();
 const finance=financialSummary(fixture),text=normalize(await page.locator("main").innerText());
 for(const value of [finance.cashEUR,finance.uncommittedCashEUR,finance.monthlyPayrollEUR,finance.committedWagesEUR,finance.totalSigningFeesEUR,finance.monthlyWageCapacityEUR])assert.ok(text.includes(normalize(formatBudget(value))));
 assert.equal(await page.getByRole("heading",{name:"Zmluvné záväzky",exact:true}).count(),1);
 assert.equal(await page.locator('a[href="/hra/financie"][aria-current="page"]').count(),2);
 await page.goto(`${base}/hra/klub`);await page.getByRole("heading",{level:1,name:"Klub",exact:true}).waitFor();
 await page.getByText("Haleon Aréna, Levice",{exact:true}).waitFor();await page.getByText("Zatiaľ nedoplnená",{exact:true}).waitFor();
 assert.equal(await page.locator('a[href="/hra/klub"][aria-current="page"]').count(),2);
 await page.getByRole("heading",{name:"Príbeh tvojej kariéry",exact:true}).waitFor();
 await mkdir("/tmp/sbl-finance-club-qa",{recursive:true});
 const routes=[["financie","Financie"],["klub","Klub"],["taktika","Taktika a rotácie"],["zapasy","Zápasy a energia"],["tabulka","Ligová tabuľka"]];
 const backgrounds=new Set();
 for(const width of [320,375,768,1440]){
  await page.setViewportSize({width,height:1000});
  for(const [route,title] of routes){
   await page.goto(`${base}/hra/${route}`);await page.getByRole("heading",{level:1,name:title,exact:true}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${route} overflow ${width}`);
   backgrounds.add(await page.locator("main").evaluate(el=>getComputedStyle(el).backgroundColor));
   const light=await page.locator("main").evaluate(root=>Array.from(root.querySelectorAll("section,fieldset,details,select,input[type=number],option")).filter(el=>{const c=getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number)??[];return c.length>=3&&(c.length===3||c[3]>.8)&&c[0]>210&&c[1]>210&&c[2]>210;}).map(el=>el.tagName));assert.deepEqual(light,[],`light panels in ${route}`);
   if(width===375||width===1440)await page.screenshot({path:`/tmp/sbl-finance-club-qa/${route}-${width}.png`,fullPage:true});
  }
 }
 assert.equal(backgrounds.size,1);assert.ok(!backgrounds.has("rgb(255, 255, 255)"));
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
 // Empty v3 and old v2 are read without migrations or fabricated transactions.
 const empty=createCampaign("inter");
 for(const c of [empty,{version:2,mode:"campaign",clubId:"inter",season:"2026/27",budgetEur:612345,startedAt:"2026-10-01"}]){
  await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});
  for(const [route,title] of routes.slice(0,2)){await page.goto(`${base}/hra/${route}`);await page.getByRole("heading",{level:1,name:title,exact:true}).waitFor();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),JSON.stringify(c));}
 }
 await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({version:2,mode:"campaign",clubId:"inter",season:"2026/27",budgetEur:100000,startedAt:"2026-10-01"})),key);
 await page.goto(`${base}/hra/financie`);await page.getByRole("alert").filter({hasText:"Hotovosť nepokrýva"}).waitFor();
 assert.deepEqual(errors,[]);
 console.log("PASS live financial totals, contracts, ledger, club facts/results, empty/legacy saves, insufficient reserve, active navigation, same dark backgrounds and no light controls/panels at 320/375/768/1440px. Career unchanged. Screenshots: /tmp/sbl-finance-club-qa");
}finally{await browser.close();}
