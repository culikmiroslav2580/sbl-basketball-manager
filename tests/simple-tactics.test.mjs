import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(m,p)=>m._compile(ts.transpileModule(readFileSync(p,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,p);
const {playerCatalog}=load("../src/data/players/catalog.ts");
const {gameForeignStatus,validateForeignSlots,validateMatchday}=load("../src/lib/players/roster.ts");
const {recommendStarters,automaticRotation,emptyTactics,validateTactics}=load("../src/lib/tactics.ts");
const {createBaseCampaign:createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {signPlayer}=load("../src/lib/players/campaign-actions.ts");
const {workingRoster}=load("../src/data/players/working-roster.ts");
test("all confirmed Slovak roster players are domestic; Slovenia and foreign nationalities are not Slovak",()=>{
 assert.equal(playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").length,77);
 assert.equal(playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").length,69);
 for(const candidate of workingRoster.candidates){const p=playerCatalog.find(p=>p.sourceRosterId===candidate.sourceId);assert.equal(gameForeignStatus(p),candidate.reported.nationality==="Slovensko"?"domestic":"foreign");assert.equal(p.foreignPlayerStatus.status,"unknown");}
 const slovene=playerCatalog.find(p=>p.gameEligibility.nationalityAsListed==="Slovinsko");assert.equal(gameForeignStatus(slovene),"foreign");
 assert.equal(gameForeignStatus({...slovene,foreignPlayerStatus:{status:"domestic",sourceReferenceId:"verified-test"}}),"domestic");
 assert.equal(gameForeignStatus({...slovene,gameEligibility:undefined}),"unknown");
});
test("six Slovaks plus six foreigners form a legal twelve-player nomination",()=>{
 const players=[...playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").sort((a,b)=>a.monthlyWageEUR-b.monthlyWageEUR||a.id.localeCompare(b.id)).slice(0,6),...playerCatalog.filter(p=>gameForeignStatus(p)==="foreign").sort((a,b)=>a.monthlyWageEUR-b.monthlyWageEUR||a.id.localeCompare(b.id)).slice(0,6)];
 let c=createCampaign("levice");for(const p of players)c=signPlayer(c,p);
 const r=validateMatchday(players.map(p=>p.id),c.contracts,playerCatalog);assert.ok(r.valid);assert.equal(r.slots.domestic,6);assert.equal(r.slots.used,6);
 assert.ok(!validateForeignSlots(Array(7).fill("foreign")).valid);assert.ok(!validateForeignSlots(Array(7).fill("unknown")).valid);
 assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
});
test("automatic minutes are valid and deterministic for every bench size and preference",()=>{
 const players=playerCatalog.filter(p=>gameForeignStatus(p)==="domestic").sort((a,b)=>a.monthlyWageEUR-b.monthlyWageEUR||a.id.localeCompare(b.id)).slice(0,12);
 let c=createCampaign("levice");for(const p of players)c=signPlayer(c,p);
 for(let count=5;count<=12;count++)for(const preference of ["balanced","rest","strong"]){
  const ids=players.slice(0,count).map(p=>p.id),energy=Object.fromEntries(ids.map(id=>[id,90]));
  const plan=emptyTactics();plan.starters=recommendStarters(ids,playerCatalog,energy);plan.rotation=automaticRotation(plan.starters,ids,preference,energy);
  const r=validateTactics(plan,{...c,confirmedMatchday:ids},playerCatalog);assert.ok(r.valid,JSON.stringify(r.errors));assert.equal(r.totalMinutes,200);assert.ok(Object.values(r.playerMinutes).every(n=>n<=40));
  assert.deepEqual(automaticRotation(plan.starters,ids,preference,energy),plan.rotation);
 }
});
test("automatic recommendations and bench minutes skip exhausted players when five rested players exist",()=>{
 const ids=playerCatalog.slice(0,8).map(p=>p.id),energy=Object.fromEntries(ids.map(id=>[id,90]));energy[ids[0]]=10;
 const starters=recommendStarters(ids,playerCatalog,energy);assert.ok(!Object.values(starters).includes(ids[0]));
 const rotation=automaticRotation(starters,ids,"rest",energy);
 assert.ok(Object.values(rotation.find(r=>r.playerId===ids[0]).minutes).every(n=>n===0));
 assert.equal(rotation.reduce((sum,r)=>sum+Object.values(r.minutes).reduce((a,b)=>a+b,0),0),200);
});
