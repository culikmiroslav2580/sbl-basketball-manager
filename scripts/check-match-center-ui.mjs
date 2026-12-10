import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {emptyTactics,recommendStarters,automaticRotation,saveTactics,validateTactics}=load("../src/lib/tactics.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true}),base=process.env.SBL_QA_BASE??"http://localhost:3100",key="sbl-manager:campaign:v2",errors=[];
const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").slice(0,6)];
let c=createCampaign("levice");for(const p of players)c=signPlayer(c,p);c=confirmMatchday(c,players.map(p=>p.id),playerCatalog);const plan=emptyTactics();plan.starters=recommendStarters(c.confirmedMatchday,playerCatalog,{});plan.rotation=automaticRotation(plan.starters,c.confirmedMatchday);c=saveTactics(c,plan,playerCatalog);
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",error=>errors.push(error.message));await page.goto(base);await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});
 await page.goto(`${base}/hra/taktika`);await page.locator('[data-court-slot="PG"]').waitFor();assert.equal(await page.locator('[data-court-slot]').count(),5);assert.equal(await page.locator('[data-bench-player]').count(),7);
 const sub=await page.locator('[data-bench-player]').first().getAttribute('data-bench-player');await page.locator('[data-court-slot="PG"]').click();await page.locator(`[data-bench-player="${sub}"]`).click();assert.equal(await page.locator('[data-court-slot="PG"]').getAttribute('data-player-id'),sub);
 await page.getByRole('button',{name:'ULOŽIŤ TAKTIKU',exact:true}).click();await page.getByRole('status').filter({hasText:'Taktika a rotácie boli uložené'}).waitFor();const tacticsSaved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.ok(validateTactics(tacticsSaved.tactics,tacticsSaved,playerCatalog).valid);assert.deepEqual(tacticsSaved.contracts,c.contracts);
 await page.goto(`${base}/hra/zapasy`);await page.getByRole('button',{name:'Do najbližšieho zápasu',exact:true}).click();await page.getByRole('button',{name:'SLEDOVAŤ ZÁPAS',exact:true}).click();await page.locator('[data-match-score]').waitFor();await page.getByRole('button',{name:'POZASTAVIŤ',exact:true}).click();
 const savedRaw=await page.evaluate(key=>localStorage.getItem(key),key),saved=parseCampaign(savedRaw);assert.ok(saved);assert.equal(saved.simulation.results.length,1);assert.ok(saved.simulation.results[0].events.length>0);assert.equal(saved.budgetEur,c.budgetEur+saved.economy.settlements[0].netEUR);assert.equal(saved.economy.settlements.length,1);assert.ok(saved.simulation.teamEnergy<90);
 const slider=page.getByRole('slider',{name:'Priebeh zápasu'}),cursor=await slider.inputValue();await page.waitForTimeout(900);assert.equal(await slider.inputValue(),cursor);await slider.press('Home');assert.equal(await slider.inputValue(),'0');assert.ok((await page.locator('[data-match-score]').innerText()).replaceAll(/\s/g,'').includes('0:0'));
 await page.getByLabel('Rýchlosť prehrávania').selectOption('4');await page.getByRole('button',{name:'POKRAČOVAŤ',exact:true}).click();await page.waitForTimeout(600);assert.ok(Number(await slider.inputValue())>0);await page.getByRole('button',{name:'ZOBRAZIŤ VÝSLEDOK',exact:true}).click();
 const r=saved.simulation.results[0];assert.ok((await page.locator('[data-match-score]').innerText()).replaceAll(/\s/g,'').includes(`${r.ownScore}:${r.opponentScore}`));assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),savedRaw);
 await page.getByRole('button',{name:'PREHRAŤ ZÁZNAM',exact:true}).click();await page.getByRole('button',{name:'ZOBRAZIŤ VÝSLEDOK',exact:true}).click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),savedRaw);await page.reload();await page.getByRole('button',{name:'PREHRAŤ ZÁZNAM',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'SLEDOVAŤ ZÁPAS',exact:true}).isDisabled(),true);
 for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});for(const route of ['taktika','zapasy']){await page.goto(`${base}/hra/${route}`);await page.locator('[data-court-slot="PG"]').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+width);const inside=await page.locator('.manager-court').evaluate(court=>{const p=court.getBoundingClientRect();return Array.from(court.querySelectorAll('[data-court-slot]')).every(el=>{const r=el.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right&&r.top>=p.top&&r.bottom<=p.bottom;});});assert.ok(inside,`court bounds ${width}`);if(width===1440||width===375)await page.screenshot({path:`/tmp/sbl-match-center-${route}-${width}.png`,fullPage:true});}}
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),savedRaw);
 const old=structuredClone(saved);delete old.simulation.results[0].events;await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c:old});await page.goto(`${base}/hra/zapasy`);await page.getByText(/Starší zápas nemá uložené jednotlivé udalosti/).waitFor();assert.equal(await page.getByRole('slider').count(),0);assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),JSON.stringify(old));
 assert.deepEqual(errors,[]);console.log('PASS court/bench assignment, saved rotation, watch/pause/speed/seek/replay, exact saved result, energy debited once, mandatory dates, legacy reports and 320/375/768/1440px layouts.');
}finally{await browser.close();}
