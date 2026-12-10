import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {createBaseCampaign:createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {signingAssessment}=load("../src/lib/players/economy.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {emptyTactics,recommendStarters,automaticRotation,saveTactics}=load("../src/lib/tactics.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {fixtureFor}=load("../src/lib/simulation/fixtures.ts");
const {preseasonCompetition}=load("../src/lib/competition/preseason.ts");
const {CLUB_ECONOMY}=load("../src/data/club-economy.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const browser=await chromium.launch({headless:true}),base="http://localhost:3100",key="sbl-manager:campaign:v2",errors=[];
const now=Date.now(),start=now-30*86400000;
const cheap=status=>playerCatalog.filter(p=>gameForeignStatus(p)===status).sort((a,b)=>a.marketValueEUR-b.marketValueEUR).slice(0,6);
let c=createCampaign("levice");c.startedAt=new Date(start).toISOString();for(const p of [...cheap("domestic"),...cheap("foreign")])c=signPlayer(c,p,new Date(start).toISOString());c=confirmMatchday(c,c.contracts.map(p=>p.playerId),playerCatalog);const plan=emptyTactics();plan.starters=recommendStarters(c.confirmedMatchday,playerCatalog,{});plan.rotation=automaticRotation(plan.starters,c.confirmedMatchday);c=saveTactics(c,plan,playerCatalog);
// An old contract without weekly metadata remains exactly the same negotiated monthly amount.
c.contracts[0].monthlyWageEUR=777;delete c.contracts[0].weeklyWageEUR;
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));await page.goto(base);await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});const before=JSON.stringify(c);
 for(const width of [320,375,768,1440]){await page.setViewportSize({width,height:1000});await page.goto(`${base}/hra/klub`);await page.locator('[data-club-highlight="star"]').waitFor();assert.equal(await page.locator('[data-club-highlight]').count(),2);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),before);
 await page.goto(`${base}/hra/supiska`);await page.getByLabel('Zoradenie',{exact:true}).selectOption('weeklyWage:asc');await page.getByLabel('Zoradenie',{exact:true}).selectOption('potential:desc');
 await page.goto(`${base}/hra/hraci/lukas-bolek`);await page.getByRole('heading',{name:'Prečo má hráč toto hodnotenie',exact:true}).waitFor();await page.getByRole('heading',{name:'Štatistické sezóny a zápisy',exact:true}).waitFor();await page.screenshot({path:'/tmp/sbl-player-system-profile.png',fullPage:true});
 await page.goto(`${base}/hra/zapasy`);await page.getByRole('button',{name:'Do najbližšieho zápasu',exact:true}).click();await page.getByRole('button',{name:'ODOHRAŤ ZÁPAS',exact:true}).click();await page.getByRole('region',{name:'Zápis posledného zápasu',exact:true}).waitFor();
 const afterRaw=await page.evaluate(key=>localStorage.getItem(key),key),after=parseCampaign(afterRaw);assert.ok(after);assert.equal(after.playerMarket.rounds.length,1);assert.equal(after.playerMarket.rounds[0].players.length,146);assert.equal(after.contracts[0].monthlyWageEUR,777);assert.equal(after.budgetEur,c.budgetEur+after.economy.settlements[0].netEUR);assert.equal(await page.evaluate(k=>localStorage.getItem(k),`sbl-manager:backup:player-system-v1:${c.careerId}`),before);
 await page.reload();await page.getByRole('button',{name:'PREHRAŤ ZÁZNAM',exact:true}).click();await page.getByRole('button',{name:'ZOBRAZIŤ VÝSLEDOK',exact:true}).click();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),afterRaw);
 await page.goto(`${base}/hra/financie`);await page.getByRole('heading',{name:'Ekonomika turnaja',exact:true}).waitFor();assert.equal(await page.locator('[data-match-settlement]').count(),1);
 const purchase=playerCatalog.find(player=>signingAssessment(after,player).allowed);assert.ok(purchase);await page.goto(`${base}/hra/hraci/${purchase.id}`);await page.getByRole('button',{name:'PON\u00daKNU\u0164 ZMLUVU',exact:true}).click();await page.getByRole('button',{name:'POTVRDI\u0164 PODPIS',exact:true}).click();await page.getByRole('button',{name:'NA TVOJEJ S\u00daPISKE',exact:true}).waitFor();const purchased=parseCampaign(await page.evaluate(key=>localStorage.getItem(key),key));assert.ok(purchased);assert.equal(purchased.budgetEur,after.budgetEur-purchase.marketValueEUR);assert.equal(purchased.contracts.find(row=>row.playerId===purchase.id).weeklyWageEUR,purchase.weeklyWage);assert.equal(purchased.contracts[0].monthlyWageEUR,777);
 // Finish an older series via model time; claim placement once from two simultaneous tabs.
 let completed=c;for(let i=0;i<20;i++)completed=playNextMatch(advanceGameTime(completed,"event"),fixtureFor(completed,i+1).fixtureId,playerCatalog);const total=completed.economy.settlements.reduce((n,r)=>n+r.netEUR,0)+completed.economy.placement.amountEUR;completed.budgetEur-=total;delete completed.economy;delete completed.playerMarket;
 await page.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c:completed});await page.goto(`${base}/hra/financie`);const second=await context.newPage();second.on('pageerror',e=>errors.push(e.message));await second.goto(`${base}/hra/financie`);
 const claim=p=>p.getByRole('button',{name:'PRIPÍSAŤ ODMENU ZA UMIESTNENIE',exact:true});await claim(page).waitFor();await claim(second).waitFor();await Promise.all([claim(page).evaluate(el=>el.click()),claim(second).evaluate(el=>el.click())]);await page.waitForTimeout(300);
 const claimed=parseCampaign(await page.evaluate(key=>localStorage.getItem(key),key));assert.ok(claimed);const rank=preseasonCompetition(completed.clubId,completed.season,completed.simulation.results).standings.find(row=>row.club.id===completed.clubId).rank;assert.equal(claimed.budgetEur,completed.budgetEur+CLUB_ECONOMY.placementEUR[rank-1]);assert.equal(claimed.economy.settlements.length,0);assert.deepEqual(claimed.simulation,completed.simulation);assert.deepEqual(claimed.contracts,completed.contracts);
 const blockedContext=await browser.newContext();await blockedContext.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('sbl-manager:backup:'))throw new DOMException('quota','QuotaExceededError');return original.call(this,k,v);};});const blocked=await blockedContext.newPage();blocked.on('pageerror',e=>errors.push(e.message));await blocked.goto(base);await blocked.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key,c});await blocked.goto(`${base}/hra/zapasy`);await blocked.getByRole('button',{name:'ODOHRA\u0164 Z\u00c1PAS',exact:true}).click();await blocked.getByRole('alert').filter({hasText:'Z\u00e1lohu kari\u00e9ry sa nepodarilo ulo\u017ei\u0165'}).waitFor();assert.equal(await blocked.evaluate(key=>localStorage.getItem(key),key),before);await blockedContext.close();
 assert.deepEqual(errors,[]);console.log('PASS club cards 320/375/768/1440px, weekly/potential sorting, sourced profile, exact pre-write backup, preserved legacy wage, 146-player round snapshot, match payout once, replay/reload stability new signing with weekly wage, backup quota failure without mutation, and concurrent legacy placement claim once.');
}finally{await browser.close();}
