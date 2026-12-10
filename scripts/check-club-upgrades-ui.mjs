import assert from "node:assert/strict";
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
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {fixtureFor}=load("../src/lib/simulation/fixtures.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true}),key="sbl-manager:campaign:v2",base="http://localhost:3100",errors=[];
const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").slice(0,6)];
let fixture=createCampaign("levice");for(const p of players)fixture=signPlayer(fixture,p);fixture=confirmMatchday(fixture,players.map(p=>p.id),playerCatalog);
const plan=emptyTactics();plan.starters=recommendStarters(fixture.confirmedMatchday,playerCatalog,{});plan.rotation=automaticRotation(plan.starters,fixture.confirmedMatchday);fixture=saveTactics(fixture,plan,playerCatalog);fixture=playNextMatch(advanceGameTime(fixture,"event"),fixtureFor(fixture,1).fixtureId,playerCatalog);
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);const career=createCampaign("levice");await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c:career});
 await page.goto(`${base}/hra/klub`);await page.locator('[data-upgrade="arena"]').waitFor();assert.equal(await page.locator('[data-upgrade]').count(),6);
 await page.locator('[data-upgrade="arena"] button').click();await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'ZRUŠIŤ',exact:true}).click();assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).budgetEur,key),750000);
 await page.locator('[data-upgrade="arena"] button').click();await page.getByRole('button',{name:'POTVRDIŤ VYLEPŠENIE',exact:true}).click();await page.getByRole('status').filter({hasText:'je zakúpený'}).waitFor();
 const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.equal(saved.budgetEur,715000);assert.equal(saved.condition.teamEnergy,72);assert.equal(saved.development.purchases.length,1);
 await page.reload();await page.locator('[data-upgrade="arena"]').getByText('STUPEŇ 1 / 5',{exact:true}).waitFor();
 await page.goto(`${base}/hra/financie`);await page.getByRole('heading',{name:'Investície do klubu',exact:true}).waitFor();assert.ok((await page.locator('main').innerText()).includes('Aréna'));
 for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});for(const route of ['klub','taktika','zapasy']){await page.goto(`${base}/hra/${route}`);await page.locator('main[data-game-screen]').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+width);const light=await page.locator('main').evaluate(root=>Array.from(root.querySelectorAll('section,fieldset,select,input')).filter(el=>{const c=getComputedStyle(el).backgroundColor.match(/[\d.]+/g)?.map(Number)??[];return c.length>=3&&(c.length===3||c[3]>.8)&&c[0]>210&&c[1]>210&&c[2]>210;}).map(el=>el.tagName));assert.deepEqual(light,[]);if(width===1440&&route==='klub')await page.screenshot({path:'/tmp/sbl-club-upgrades.png',fullPage:true});}}
 assert.deepEqual(errors,[]);console.log('PASS six upgrade cards, cancel, exact cash/energy debit, reload, financial receipt, dark panels and responsive layouts at 320/375/768/1440px.');
}finally{await browser.close();}
