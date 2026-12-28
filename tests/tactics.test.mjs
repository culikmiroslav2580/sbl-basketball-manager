import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
const { playerCatalog }=load("../src/data/players/catalog.ts");
const { createBaseCampaign: createCampaign, parseCampaign }=load("../src/lib/career-state.ts");
const { signPlayer, confirmMatchday }=load("../src/lib/players/campaign-actions.ts");
const { POSITIONS }=load("../src/lib/players/types.ts");
const { emptyTactics, emptyMinutes, validateTactics, saveTactics, isTacticsPlan }=load("../src/lib/tactics.ts");
function fixture() {
 let career=createCampaign("levice");
 const players=[...playerCatalog.slice(0,6),playerCatalog.find(p=>p.positions.length===0&&!playerCatalog.slice(0,6).includes(p))];
 for(const player of players) career=signPlayer(career,player);
 career=confirmMatchday(career,players.slice(0,6).map(p=>p.id),playerCatalog);
 const plan=emptyTactics();
 POSITIONS.forEach((role,i)=>{
  plan.starters[role]=players[i].id;
  plan.rotation.push({playerId:players[i].id,minutes:{...emptyMinutes(),[role]:40}});
 });
 return {career,plan,players};
}
test("five distinct starters, 40 minutes per role and 200 total form a valid plan",()=>{
 const {career,plan}=fixture(); const result=validateTactics(plan,career,playerCatalog);
 assert.ok(result.valid); assert.equal(result.totalMinutes,200);
 assert.deepEqual(result.roleMinutes,{PG:40,SG:40,SF:40,PF:40,C:40});
});
test("multi-role rotations and a zero-minute bench are valid without inferring factual positions",()=>{
 const {career,plan,players}=fixture();
 plan.rotation[0].minutes={...emptyMinutes(),PG:30,SG:10};
 plan.rotation[1].minutes={...emptyMinutes(),PG:10,SG:30};
 plan.rotation.push({playerId:players[5].id,minutes:emptyMinutes()});
 const facts=JSON.stringify(playerCatalog);
 assert.ok(validateTactics(plan,career,playerCatalog).valid);
 assert.equal(JSON.stringify(playerCatalog),facts);
 assert.ok(players.some(p=>p.positions.length===0));
});
test("200 total minutes do not excuse missing coverage on a role",()=>{
 const {career,plan}=fixture(); plan.rotation[1].minutes={...emptyMinutes(),PG:40};
 const result=validateTactics(plan,career,playerCatalog);
 assert.equal(result.totalMinutes,200); assert.ok(!result.valid);
 assert.ok(result.errors.some(e=>e.startsWith("SG: rozdeľ")),JSON.stringify(result));
});
test("duplicates, non-nominated starters, absent starting minutes and overworked players fail",()=>{
 const {career,plan,players}=fixture();
 for(const edit of [
 p=>{p.starters.SG=p.starters.PG;},
 p=>{p.starters.PG=players[6].id;},
 p=>{p.rotation[0].minutes.PG=0;},
 p=>{p.rotation[0].minutes.SG=1;},
 p=>{p.rotation.push(structuredClone(p.rotation[0]));},
 p=>{p.rotation.push({playerId:players[6].id,minutes:emptyMinutes()});},
 ]) {const p=structuredClone(plan);edit(p);assert.ok(!validateTactics(p,career,playerCatalog).valid);assert.throws(()=>saveTactics(career,p,playerCatalog));}
});
test("fractional, negative, non-finite, excessive minutes and invalid settings fail the save guard",()=>{
 const {plan}=fixture();
 for(const n of [-1,0.5,41,NaN,Infinity,"40",null]) {const p=structuredClone(plan);p.rotation[0].minutes.PG=n;assert.ok(!isTacticsPlan(p));}
 const p=structuredClone(plan);p.settings.tempo="turbo";assert.ok(!isTacticsPlan(p));
 assert.ok(!isTacticsPlan(null)); assert.ok(!isTacticsPlan({version:2}));
});
test("tactics reuse nomination ownership, injury and conservative foreign-slot validation",()=>{
 const {career,plan,players}=fixture();
 for(const ids of [[],[...career.confirmedMatchday,career.confirmedMatchday[0]]]) {
  assert.ok(!validateTactics(plan,{...career,confirmedMatchday:ids},playerCatalog).valid);
 }
 assert.ok(validateTactics(plan,{...career,confirmedMatchday:players.map(p=>p.id)},playerCatalog).valid);
 const injured=structuredClone(career);injured.contracts[0].injuryStatus="injured";
 assert.ok(!validateTactics(plan,injured,playerCatalog).valid);
 const missing=structuredClone(career);missing.contracts.shift();
 assert.ok(!validateTactics(plan,missing,playerCatalog).valid);
 assert.ok(!validateTactics(plan,career,playerCatalog.filter(p=>p.id!==players[0].id)).valid);
});
test("saving tactics changes only revision and tactics, with no alias into draft or finances",()=>{
 const {career,plan}=fixture(); const before=structuredClone(career);
 const saved=saveTactics(career,plan,playerCatalog);
 assert.deepEqual(career,before);assert.equal(saved.revision,career.revision+1);
 const rest=structuredClone(saved); delete rest.tactics; rest.revision=career.revision;
 assert.deepEqual(rest,career);
 assert.deepEqual(saved.tactics,plan);assert.deepEqual(parseCampaign(JSON.stringify(saved)),saved);
 plan.rotation[0].minutes.PG=1;assert.equal(saved.tactics.rotation[0].minutes.PG,40);
});
test("old v3/v2 saves stay compatible and reading does not create a tactic",()=>{
 const {career}=fixture();assert.equal(career.tactics,undefined);
 assert.deepEqual(parseCampaign(JSON.stringify(career)),career);
 const old={version:2,mode:"campaign",clubId:"inter",season:"2026/27",budgetEur:612345,startedAt:"2026-10-01"};
 const parsed=parseCampaign(JSON.stringify(old));assert.equal(parsed.budgetEur,612345);assert.equal(parsed.tactics,undefined);
 const broken={...career,tactics:{version:1}};assert.equal(parseCampaign(JSON.stringify(broken)),null);
});
test("changing nomination preserves a saved tactic for explicit review rather than resetting it",()=>{
 const {career,plan,players}=fixture(); const saved=saveTactics(career,plan,playerCatalog);
 const changed=confirmMatchday(saved,[...players.slice(1,7).map(p=>p.id)],playerCatalog);
 assert.deepEqual(changed.tactics,saved.tactics);assert.ok(parseCampaign(JSON.stringify(changed)));
 assert.ok(!validateTactics(changed.tactics,changed,playerCatalog).valid);
 assert.deepEqual(changed.contracts,saved.contracts);
});
