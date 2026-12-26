import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const { createCampaign, parseCampaign } = load("../src/lib/career-state.ts");
const { prepareCareerForCommands, executeGameCommand } = load("../src/lib/domain/game-commands.ts");
const { recruitmentPlan } = load("../src/lib/players/recruitment-plan.ts");
const { financialSummary, signingAssessment } = load("../src/lib/players/economy.ts");
const { careerCatalog } = load("../src/lib/players/generation.ts");
const { availableMatchday, gameForeignStatus } = load("../src/lib/players/roster.ts");

const fresh = () => prepareCareerForCommands(createCampaign("handlova", "recruit-test", "2026-12-10T00:00:00.000Z"));
function sign(career, playerId, index) {
  const result = executeGameCommand(career,
    { version: 1, requestId: "recruit-"+index, expectedRevision: career.revision, command: {type:"signPlayer", playerId} },
    { actorId: "local", careerId: career.careerId, clubId: career.clubId, role: "local" });
  assert.equal(result.ok, true, result.message);
  return result.state;
}

test("all three recruitment targets are deterministic, read only and can be signed using production commands", () => {
  const career = fresh();
  const before = JSON.stringify(career);
  for (const target of [5,8,12]) {
    const plan = recruitmentPlan(career, target);
    assert.equal(plan.complete, true);
    assert.equal(plan.reachable, target);
    assert.equal(plan.candidates.length, target);
    assert.deepEqual(recruitmentPlan(career, target), plan);
    assert.ok(plan.foreignAfter <= 6);
    let next = career;
    for (const [index, item] of plan.candidates.entries()) {
      assert.equal(signingAssessment(next, item.player).allowed,true);
      next = sign(next, item.player.id, index);
    }
    const finance = financialSummary(next);
    assert.equal(finance.uncommittedCashEUR, plan.freeAfterEUR);
    assert.equal(finance.budgetedMonthlyPayrollEUR, plan.monthlyAfterEUR);
    assert.equal(availableMatchday(next.contracts, careerCatalog(next)).length, target);
    assert.deepEqual(parseCampaign(JSON.stringify(next)), next);
  }
  assert.equal(JSON.stringify(career), before);
});

test("infeasible target returns a maximum affordable partial plan and never exceeds limits", () => {
  const career = {...fresh(), budgetEur: 155000};
  const plan = recruitmentPlan(career, 12);
  assert.equal(plan.complete, false);
  assert.ok(plan.reachable > 0 && plan.reachable < 12);
  assert.ok(plan.freeAfterEUR >= 0);
  assert.ok(plan.monthlyAfterEUR <= plan.monthlyLimitEUR);
  assert.ok(plan.foreignAfter <= 6);
  assert.equal(plan.reachable, plan.candidates.length);
  const none = recruitmentPlan({...career, budgetEur: 120000}, 5);
  assert.equal(none.reachable, 0);
  assert.equal(none.totalCostEUR, 0);
});

test("planner excludes injured and owned players, preserves foreign slots, and stops when target is already reached", () => {
  let career = fresh();
  const pool = careerCatalog(career);
  const foreigners = pool.filter(p=>gameForeignStatus(p) !== "domestic" && p.injuryStatus !== "injured")
    .sort((a,b)=>a.marketValueEUR+a.monthlyWageEUR*12-b.marketValueEUR-b.monthlyWageEUR*12).slice(0,6);
  for (const [index,player] of foreigners.entries()) career = sign(career,player.id,index);
  const plan = recruitmentPlan(career,8);
  assert.equal(plan.available,6);
  assert.ok(plan.complete);
  assert.ok(plan.candidates.every(x=>x.foreign===0));
  assert.equal(plan.foreignAfter,6);
  assert.equal(recruitmentPlan(career,5).candidates.length,0);
  const first = career.contracts[0].playerId;
  career = {...career,contracts:career.contracts.map(c=>c.playerId===first?{...c,injuryStatus:"injured"}:c)};
  const injured = recruitmentPlan(career,8);
  assert.equal(injured.available,5);
  assert.equal(injured.injured,1);
  assert.ok(injured.candidates.every(x=>!career.contracts.some(c=>c.playerId===x.player.id)&&x.player.injuryStatus!=="injured"));
});

test("small-pool exhaustive reference agrees with cheapest feasible maximum size", () => {
  const career = {...fresh(), budgetEur: 150000};
  const pool = careerCatalog(career).filter(p=>p.injuryStatus!=="injured")
    .sort((a,b)=>a.marketValueEUR+a.monthlyWageEUR*12-b.marketValueEUR-b.monthlyWageEUR*12).slice(0,10);
  const plan = recruitmentPlan(career,5,pool);
  const finance = financialSummary(career);
  let best = {count:0,cost:0};
  for(let mask=0; mask<1<<pool.length; mask++) {
    const group=pool.filter((_,i)=>mask&(1<<i));
    if(group.length>5||group.filter(p=>gameForeignStatus(p)!=="domestic").length>6) continue;
    const terms=group.map(p=>signingAssessment(career,p));
    const cost=terms.reduce((s,t)=>s+t.totalCostEUR,0),wages=terms.reduce((s,t)=>s+t.monthlyWageEUR,0);
    if(terms.some(t=>!t.allowed)||cost>finance.uncommittedCashEUR||wages+finance.budgetedMonthlyPayrollEUR>finance.monthlyWageCapacityEUR) continue;
    if(group.length>best.count||group.length===best.count&&cost<best.cost) best={count:group.length,cost};
  }
  assert.equal(plan.reachable,best.count);
  assert.equal(plan.totalCostEUR,best.cost);
});

test("initial unprepared career plan agrees with first production signature", () => {
  const career=createCampaign("handlova","fresh-plan","2026-12-10T00:00:00.000Z");
  const plan=recruitmentPlan(career,12);
  let next=career;
  for(const [index,item] of plan.candidates.entries()) next=sign(next,item.player.id,index);
  assert.equal(availableMatchday(next.contracts,careerCatalog(next)).length,12);
  assert.equal(financialSummary(next).uncommittedCashEUR,plan.freeAfterEUR);
});

test("recruitment followed by repairLineup creates a valid nomination and 200-minute rotation", () => {
  const {validateTactics}=load("../src/lib/tactics.ts");
  let career=fresh();
  const plan=recruitmentPlan(career,8);
  for(const [index,item] of plan.candidates.entries()) career=sign(career,item.player.id,index);
  const old=career.revision;
  const result=executeGameCommand(career,
    {version:1,requestId:"repair-recruit",expectedRevision:old,command:{type:"repairLineup"}},
    {actorId:"local",careerId:career.careerId,clubId:career.clubId,role:"local"});
  assert.equal(result.ok,true,result.message);
  assert.equal(result.state.revision,old+1);
  assert.equal(result.state.confirmedMatchday.length,8);
  const validation=validateTactics(result.state.tactics,result.state,careerCatalog(result.state));
  assert.equal(validation.valid,true);
  assert.equal(validation.totalMinutes,200);
  assert.deepEqual(parseCampaign(JSON.stringify(result.state)),result.state);
});
