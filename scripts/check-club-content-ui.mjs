import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createBaseCampaign:createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {signPlayer}=load("../src/lib/players/campaign-actions.ts");
const {CLUB_CONTENT}=load("../src/data/club-content.ts");
const {CLUB_UPGRADES}=load("../src/data/club-upgrades.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true});
const base=process.env.SBL_QA_BASE??"http://localhost:3100",key="sbl-manager:campaign:v2",errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",error=>errors.push(error.message));
 let c=createCampaign("levice");for(const player of playerCatalog.slice(0,7))c=signPlayer(c,player);
 await page.goto(base);await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});
 const before=await page.evaluate(key=>localStorage.getItem(key),key);
 for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});for(const area of CLUB_UPGRADES){
  const response=await page.goto(`${base}/hra/klub/${CLUB_CONTENT[area.id].slug}`);assert.equal(response.status(),200);
  await page.getByRole('heading',{level:1,name:area.name,exact:true}).waitFor();assert.equal(await page.locator('[data-facility-level]').count(),5);
  assert.equal(await page.locator('[data-upgrade]').count(),1);assert.equal(await page.locator('nav[aria-label="Oblasti klubu"] a[aria-current="page"]').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),area.id+width);
  if(area.id==='academy'||area.id==='coaches'){assert.equal(await page.locator('[data-development-player]').count(),7);await page.getByLabel('Hľadať hráča').fill('nenajdemnikoho');assert.equal(await page.locator('[data-development-player]').count(),0);await page.getByLabel('Hľadať hráča').fill('');await page.getByLabel('Zoradiť').selectOption('potential');}
  if(width===1440&&area.id==='academy')await page.screenshot({path:'/tmp/sbl-akademia-content.png',fullPage:true});
 }}
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
 // Purchase inside the coach center uses the same career transaction and survives reload.
 await page.goto(`${base}/hra/klub/treneri`);await page.locator('[data-upgrade="coaches"] button').click();await page.getByRole('button',{name:'POTVRDIŤ VYLEPŠENIE',exact:true}).click();await page.getByRole('status').filter({hasText:'je zakúpený'}).waitFor();
 const after=await page.evaluate(key=>localStorage.getItem(key),key);const saved=parseCampaign(after);assert.ok(saved);assert.equal(saved.budgetEur,c.budgetEur-22000);assert.equal(saved.condition.teamEnergy,78);assert.equal(saved.development.purchases.length,1);
 await page.reload();await page.locator('[data-upgrade="coaches"]').getByText('STUPEŇ 1 / 5',{exact:true}).waitFor();
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),after);
 await page.goto(`${base}/hra/klub/neexistuje`);await page.getByRole("heading",{name:"404",exact:true}).waitFor();assert.ok(await page.locator("meta[name=robots][content=noindex]").count()>=1);
 // Empty careers provide an honest call to recruit, without invented academy players.
 await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c:createCampaign("inter")});await page.goto(`${base}/hra/klub/akademia`);await page.getByText('Tvoj rozvojový tím sa ešte len tvorí.',{exact:true}).waitFor();assert.equal(await page.locator('[data-development-player]').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS six content routes at 320/375/768/1440px, five levels each, owned development profiles, filters, read-only navigation, coach purchase/reload, unknown route not-found and empty academy.');
}finally{await browser.close();}
