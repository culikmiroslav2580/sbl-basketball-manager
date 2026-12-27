import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const {createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {executeGameCommand,prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog,careerRosterCatalog,newGeneration,generateCohort}=load("../src/lib/players/generation.ts");
const {visiblePlayer}=load("../src/lib/scouting.ts");
const {naturalLineup,rosterDepth,naturalLineupPlan,marketDecision,recruitmentTargets}=load("../src/lib/players/roster-intelligence.ts");
const {trainingWeek,trainingReadiness}=load("../src/lib/players/training-planner.ts");
const {validateMatchday,gameForeignStatus}=load("../src/lib/players/roster.ts");
const {validateTactics}=load("../src/lib/tactics.ts");
const {nextScheduledMatch}=load("../src/lib/game-calendar.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");
const {POSITIONS}=load("../src/lib/players/types.ts");
const fresh=()=>prepareCareerForCommands(createCampaign("handlova","depth-test","2026-12-10T00:00:00.000Z"));
function apply(career,command){
  const result=executeGameCommand(career,{version:1,requestId:"req-"+career.revision,expectedRevision:career.revision,command},{actorId:"local",careerId:career.careerId,clubId:career.clubId,role:"local"});
  assert.equal(result.ok,true,result.message);return result.state;
}
function naturalRoster(career){
  for(const position of POSITIONS){
    const choices=recruitmentTargets(career,position,999).sort((a,b)=>a.terms.totalCostEUR-b.terms.totalCostEUR);
    assert.ok(choices.length,position);
    career=apply(career,{type:"signPlayer",playerId:choices[0].player.id});
  }
  return career;
}
const player=(id,positions,overall=70,fitness=90)=>({id,name:id,positions,overall,fitness});

test("natural matching can relocate a multi-position player rather than illegally using twice",()=>{
  const roster=[player("combo",["PG","SG"],90),player("onlyPG",["PG"],65),player("sf",["SF"]),player("pf",["PF"]),player("c",["C"])];
  const result=naturalLineup(roster);
  assert.equal(result.covered,5);assert.equal(result.slots[0].id,"onlyPG");assert.equal(result.slots[1].id,"combo");
  assert.equal(new Set(result.slots.map(p=>p.id)).size,5);
  assert.deepEqual(naturalLineup([...roster].reverse()),result);
});
test("natural coverage is not the independent number of positions and ignores unverified positions",()=>{
  const result=naturalLineup([player("combo",["PG","SG","SF"]),player("unknown",[]),player("c",["C"])]);
  assert.equal(result.covered,2);
  assert.equal(result.slots.filter(Boolean).length,2);
  assert.equal(naturalLineup([]).covered,0);
});
test("matching prioritizes count and strongest current rotation over a greedy single-position score",()=>{
  const roster=[player("a",["PG","SG"],90),player("b",["PG"],84),player("c",["SG"],60),player("d",["SF"],80),player("e",["PF"],70),player("f",["C"],70),player("g",["C"],70,95)];
  const result=naturalLineup(roster);
  assert.equal(result.covered,5); assert.deepEqual(result.slots.map(p=>p.id),["b","a","d","e","g"]);
});
test("empty career depth and recommendations are read-only and use individually affordable real signing terms",()=>{
  const career=fresh(), before=JSON.stringify(career);
  const depth=rosterDepth(career);
  assert.equal(depth.covered,0); assert.equal(depth.priority,"PG");assert.equal(depth.rows.length,5);assert.equal(naturalLineupPlan(career),null);
  const targets=recruitmentTargets(career,"PG");
  assert.equal(targets.length,3);assert.ok(targets.every(r=>r.player.positions.includes("PG")&&r.terms.allowed&&r.player.injuryStatus!=="injured"));
  assert.ok(targets[0].player.overallRating>=targets[1].player.overallRating);
  const choice=targets[0],signed=apply(career,{type:"signPlayer",playerId:choice.player.id});
  assert.equal(signed.contracts[0].signingFeeEUR,choice.terms.feeEUR);
  assert.equal(signed.contracts[0].monthlyWageEUR,choice.terms.monthlyWageEUR);
  assert.equal(financialSummary(signed).uncommittedCashEUR,choice.terms.freeAfterEUR);
  assert.ok(recruitmentTargets(signed,"PG",999).every(row=>row.player.id!==choice.player.id));
  assert.equal(JSON.stringify(career),before);
});
test("complete natural lineup saves a legal distinct five and preserves the existing style",()=>{
  let career=naturalRoster(fresh());
  const depth=rosterDepth(career);
  assert.equal(depth.covered,5);
  career=apply(career,{type:"repairLineup"});
  career=apply(career,{type:"saveTactics",tactics:{...career.tactics,settings:{tempo:"fast",offense:"threes",defense:"man",intensity:"high"}}});
  const oldSettings=career.tactics.settings,plan=naturalLineupPlan(career),catalog=careerRosterCatalog(career);
  assert.ok(plan);
  assert.equal(new Set(Object.values(plan.tactics.starters)).size,5);
  assert.ok(validateMatchday(plan.playerIds,career.contracts,catalog).valid);
  assert.equal(validateTactics(plan.tactics,{...career,confirmedMatchday:plan.playerIds},catalog).totalMinutes,200);
  assert.deepEqual(plan.tactics.settings,oldSettings);
  career=apply(career,{type:"submitLineup",...plan});
  assert.deepEqual(career.tactics,plan.tactics);assert.deepEqual(parseCampaign(JSON.stringify(career)),career);
  const own=rosterDepth(career).available;
  assert.ok(own.every(player=>player.nominated&&player.starterRole&&player.plannedMinutes===40));
  const injured={...career,contracts:career.contracts.map((row,index)=>index===0?{...row,injuryStatus:"injured"}:row)};
  assert.equal(rosterDepth(injured).healthy,4);assert.ok(rosterDepth(injured).covered<5);assert.equal(naturalLineupPlan(injured),null);
});
test("generated prospect comparison is derived from the same public scouting view, not hidden ratings",()=>{
  const generation=newGeneration("depth-generated",2027);
  const career={...fresh(),generation,season:"2027/28"};
  const prospect=generateCohort(generation,2027)[0],visible=visiblePlayer(career,prospect);
  const decision=marketDecision(career,prospect);
  assert.deepEqual(decision.player.attributes,visible.attributes);
  assert.equal(decision.player.overallRating,visible.overallRating);
  assert.deepEqual(decision.potential,visible.scoutRange);
});
test("training week follows the preparation calendar and excludes match days from attribute training",()=>{
  const career=fresh(),before=JSON.stringify(career),week=trainingWeek(career);
  assert.equal(week.length,7);
  assert.deepEqual(week.map(day=>day.day),Array.from({length:7},(_,i)=>career.calendar.day+i+1));
  assert.equal(week.find(day=>day.day===nextScheduledMatch(career).day).kind,"match");
  assert.ok(week.some(day=>day.kind==="training"));assert.ok(week.some(day=>day.kind==="rest"));
  assert.equal(JSON.stringify(career),before);
});
test("training adviser groups current fitness and applies recovery only to flagged players using the production command",()=>{
  let career=naturalRoster(fresh());
  career=apply(career,{type:"setTrainingPlan",playerIds:career.contracts.map(c=>c.playerId),assignment:{plan:"shooting",intensity:"medium"}});
  const tired=career.contracts[0].playerId;
  career={...career,contracts:career.contracts.map((c,i)=>i===0?{...c,fitness:60}:c)};
  const before=JSON.stringify(career),info=trainingReadiness(career);
  assert.ok(info.recoveryIds.includes(tired));assert.equal(info.rows.find(row=>row.id===tired).status,"recovery");
  assert.equal(info.counts.ready+info.counts.monitor+info.counts.recovery,career.contracts.length);
  assert.equal(JSON.stringify(career),before);
  career=apply(career,{type:"setTrainingPlan",playerIds:info.recoveryIds,assignment:{plan:"recovery",intensity:"low"}});
  for(const row of career.contracts)assert.equal(row.instance.development.training.assignment.plan,info.recoveryIds.includes(row.playerId)?"recovery":"shooting");
  assert.ok(!trainingReadiness(career).recoveryIds.includes(tired));
});
test("recommended nomination reserves legionary slots even for a surplus owned roster",()=>{
  let career=naturalRoster(fresh());
  const pool=careerCatalog(career).filter(p=>gameForeignStatus(p)!=="domestic"&&!career.contracts.some(c=>c.playerId===p.id))
    .sort((a,b)=>marketDecision(career,a).terms.totalCostEUR-marketDecision(career,b).terms.totalCostEUR);
  for(const p of pool){if(career.contracts.length>=14)break;if(marketDecision(career,p).terms.allowed&&p.injuryStatus!=="injured")career=apply(career,{type:"signPlayer",playerId:p.id});}
  const plan=naturalLineupPlan(career),catalog=careerRosterCatalog(career);
  assert.ok(plan);assert.ok(plan.playerIds.length<=12);
  assert.ok(plan.playerIds.filter(id=>gameForeignStatus(catalog.find(p=>p.id===id))!=="domestic").length<=6);
  assert.ok(validateMatchday(plan.playerIds,career.contracts,catalog).valid);
});
