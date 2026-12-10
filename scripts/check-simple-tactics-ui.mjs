import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {createBaseCampaign:createCampaign}=load("../src/lib/career-state.ts");
const {signPlayer,confirmMatchday}=load("../src/lib/players/campaign-actions.ts");
const {validateTactics}=load("../src/lib/tactics.ts");
const {POSITIONS}=load("../src/lib/players/types.ts");
const {chromium}=await import(pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE??"/tmp/sbl-browser-qa/node_modules/playwright/index.mjs").href);
const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").slice(0,6)];
let fixture=createCampaign("levice");for(const p of players)fixture=signPlayer(fixture,p);fixture=confirmMatchday(fixture,players.map(p=>p.id),playerCatalog);
const browser=await chromium.launch({headless:true});const errors=[];const key="sbl-manager:campaign:v2";
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.on("pageerror",e=>errors.push(e.message));
 await page.goto("http://localhost:3100");await page.evaluate(({key,fixture})=>localStorage.setItem(key,JSON.stringify(fixture)),{key,fixture});
 await page.goto("http://localhost:3100/hra/taktika");await page.getByRole("heading",{name:"Taktika a rotácie",exact:true}).waitFor();
 assert.equal(await page.getByRole("spinbutton").count(),0);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),JSON.stringify(fixture));
 const save=page.getByRole("button",{name:"ULOŽIŤ TAKTIKU",exact:true});assert.equal(await save.isEnabled(),true);
 await page.getByRole("button",{name:"ODPORUČIŤ PÄŤKU A MINÚTY",exact:true}).click();
 const pg=await page.getByLabel("Základná päťka PG",{exact:true}).inputValue();
 const sg=await page.getByLabel("Základná päťka SG",{exact:true}).inputValue();
 await page.getByLabel("Základná päťka SG",{exact:true}).selectOption(pg);
 assert.equal(await page.getByLabel("Základná päťka PG",{exact:true}).inputValue(),sg);
 for(const preference of ["rest","strong","balanced"]) {
  await page.getByLabel("Rotácia",{exact:true}).selectOption(preference);assert.equal(await save.isEnabled(),true);
 }
 await save.click();await page.getByRole("status").filter({hasText:"Taktika a rotácie boli uložené"}).waitFor();
 const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.ok(validateTactics(saved.tactics,saved,playerCatalog).valid);
 assert.deepEqual(saved.contracts,fixture.contracts);assert.deepEqual(saved.confirmedMatchday,fixture.confirmedMatchday);assert.equal(saved.budgetEur,fixture.budgetEur);
 const selected=[];for(const role of POSITIONS)selected.push(await page.getByLabel(`Základná päťka ${role}`,{exact:true}).inputValue());assert.equal(new Set(selected).size,5);
 await page.reload();await page.getByRole("heading",{name:"Taktika a rotácie",exact:true}).waitFor();assert.equal(await page.getByRole("spinbutton").count(),0);
 assert.equal(await page.getByLabel("Rotácia",{exact:true}).inputValue(),"saved");
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).tactics,key),saved.tactics);
 await mkdir("/tmp/sbl-simple-tactics-qa",{recursive:true});
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:`/tmp/sbl-simple-tactics-qa/simple-${width}.png`,fullPage:true});}
 await page.getByText("Podrobné minúty (voliteľné)",{exact:true}).click();assert.equal(await page.getByRole("spinbutton").count(),60);
 await page.goto("http://localhost:3100/hra/supiska");await page.getByRole("button",{name:"Zápasová nominácia",exact:true}).click();
 await page.getByText("Legionárske miesta: 6 / 6",{exact:true}).waitFor();assert.equal(await page.getByRole("checkbox",{checked:true}).count(),12);
 await page.getByText(/Domáci hráči: 6. Legionári: 6/).waitFor();
 await page.goto("http://localhost:3100/hra/zapasy");await page.getByRole("button",{name:"Do najbližšieho zápasu",exact:true}).click();await page.getByRole("button",{name:"ODOHRAŤ ZÁPAS",exact:true}).and(page.locator("button:enabled")).waitFor();
 assert.deepEqual(errors,[]);console.log("PASS twelve-player mixed nomination, 6 foreign slots, simple automatic tactics with no visible minute fields, swapping, presets, save/reload and 375/768/1440px layouts.");
}finally{await browser.close();}
