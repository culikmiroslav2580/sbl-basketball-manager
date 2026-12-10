// Isolated local QA with a controlled browser clock; never touches a user browser profile.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {POSITIONS}=load("../src/lib/players/types.ts");
const {emptyTactics,emptyMinutes,saveTactics}=load("../src/lib/tactics.ts");
const {MATCH_CONFIG}=load("../src/lib/simulation/energy.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const base=process.env.SBL_PREVIEW_URL??"http://localhost:3100",key="sbl-manager:campaign:v2",T0=Date.now();
let fixture=createCampaign("levice");fixture.startedAt=new Date(T0).toISOString();fixture.careerId="simulation-ui";
const players=playerCatalog.slice(0,7);
for(const p of players)fixture=signPlayer(fixture,p,new Date(T0).toISOString());
fixture=confirmMatchday(fixture,players.slice(0,6).map(p=>p.id),playerCatalog);
const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=players[i].id;plan.rotation.push({playerId:players[i].id,minutes:{...emptyMinutes(),[role]:40}});});
fixture=saveTactics(fixture,plan,playerCatalog);
const browser=await chromium.launch({headless:true});const errors=[];
async function newPage(context) {
 const p=context?await context.newPage():await browser.newPage({viewport:{width:1440,height:1000}});
 p.on("pageerror",e=>errors.push(e.message));await p.clock.install({time:new Date(T0)});return p;
}
const read=p=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
async function mount(p,c){await p.goto(base);await p.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});await p.goto(`${base}/hra/zapasy`);await p.getByRole("heading",{name:"Zápasy a energia",exact:true}).waitFor();}
const play=p=>p.getByRole("button",{name:"ODOHRAŤ ZÁPAS",exact:true});
try {
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 const page=await newPage(context);await mount(page,{...createCampaign("inter"),startedAt:new Date(T0).toISOString()});
 assert.equal(await play(page).isDisabled(),true);const empty=await read(page);await page.reload();assert.deepEqual(await read(page),empty);
 await mount(page,fixture);assert.equal(await play(page).isEnabled(),true);
 const tab=await newPage(context);await tab.goto(`${base}/hra/zapasy`);await tab.getByRole("heading",{name:"Zápasy a energia",exact:true}).waitFor();
 // Both handlers can start from the same revision. The write lock/guard commits only one.
 await Promise.all([play(page).evaluate(button=>button.click()),play(tab).evaluate(button=>button.click())]);
 await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).simulation?.results.length===1,key);
 await page.getByRole("region",{name:"Zápis posledného zápasu",exact:true}).waitFor();
 const saved=await read(page);assert.equal(saved.simulation.results.length,1);assert.equal(saved.revision,fixture.revision+1);
 assert.equal(saved.budgetEur,fixture.budgetEur+saved.economy.settlements[0].netEUR);assert.equal(saved.economy.settlements.length,1);assert.deepEqual(saved.transactions,fixture.transactions);
 assert.ok(saved.simulation.teamEnergy<90);assert.ok(saved.contracts[0].fitness<fixture.contracts[0].fitness);
 assert.equal(saved.contracts[6].fitness,fixture.contracts[6].fitness);
 assert.equal(await play(page).isDisabled(),true);assert.equal(await play(tab).isDisabled(),true);
 await page.reload();await page.getByRole("region",{name:"Zápis posledného zápasu",exact:true}).waitFor();
 assert.deepEqual(await read(page),saved);assert.equal(await play(page).isDisabled(),true);
 assert.equal(await page.getByRole("button",{name:"Zobraziť zápis 1. zápasu",exact:true}).count(),1);
 console.log("PASS one atomic match across two tabs, persisted score/energy, one financial settlement, no replay after reload.");
 await page.clock.fastForward(MATCH_CONFIG.cooldownMs);
 // Exceptional overtime can require more energy recovery than the minimum interval.
 for(let i=0;await play(page).isDisabled()&&i<30;i++)await page.clock.fastForward(MATCH_CONFIG.recoveryPointMs);
 assert.equal(await play(page).isEnabled(),true);await play(page).click();
 await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).simulation.results.length===2,key);
 const second=await read(page);assert.notEqual(second.simulation.results[0].fixtureId,second.simulation.results[1].fixtureId);
 assert.equal(await play(page).isDisabled(),true);
 await page.clock.fastForward(MATCH_CONFIG.cooldownMs);
 assert.equal(await play(page).isDisabled(),true); // Team energy still blocks another immediate game.
 await page.getByText(/Tím potrebuje aspoň 65/).waitFor();
 await page.clock.fastForward(24*60*60*1000);assert.equal(await play(page).isEnabled(),true);
 assert.deepEqual(await read(page),second); // Passive regeneration never rewrites the save.
 const meter=page.getByRole("meter",{name:"Energia tímu",exact:true});assert.equal(await meter.getAttribute("aria-valuenow"),"99");
 console.log("PASS cooldown then team-energy gate, offline recovery with controlled clock and non-mutating reads.");
 await mkdir("/tmp/sbl-simulation-qa",{recursive:true});
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`/tmp/sbl-simulation-qa/matches-${width}.png`,fullPage:true});}
 await page.goto(`${base}/hra`);await page.getByRole("heading",{name:"Posledné výsledky",exact:true}).waitFor();
 const latest=second.simulation.results[1];await page.getByText(`${latest.ownScore} : ${latest.opponentScore}`,{exact:true}).waitFor();
 await page.goto(`${base}/hra/taktika`);await page.getByRole("heading",{name:"Taktika a rotácie",exact:true}).waitFor();await page.getByText(/Energia .*99/).first().waitFor();
 const blocked=await newPage();await mount(blocked,fixture);const before=await read(blocked);
 await blocked.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException("Blocked","QuotaExceededError");};});
 await play(blocked).click();await blocked.getByRole("alert").filter({hasText:/Výsledok sa nepodarilo uložiť|Zálohu kariéry sa nepodarilo uložiť/}).waitFor();assert.deepEqual(await read(blocked),before);
 assert.equal(await blocked.getByRole("region",{name:"Zápis posledného zápasu",exact:true}).count(),0);
 assert.deepEqual(errors,[]);
 console.log("PASS responsive 375/768/1440px reports, dashboard integration, tactical energy and failed storage without a result or energy debit.");
}finally{await browser.close();}
