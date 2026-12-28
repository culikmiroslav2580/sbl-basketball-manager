import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const {createSingleplayerBase,parseCampaign}=load("../src/lib/career-state.ts");
const {executeGameCommand,prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog,resolveContractPlayer,generateCohort,generatedInCareer}=load("../src/lib/players/generation.ts");
const {ownershipIndex,exclusiveAvailable,validExclusiveOwnership,validOpeningDraft,openingDraftOrder}=load("../src/lib/players/market-ownership.ts");
const {financialSummary,signingAssessment}=load("../src/lib/players/economy.ts");
const {signPlayer}=load("../src/lib/players/campaign-actions.ts");
const {recruitExclusive}=load("../src/lib/game-world.ts");
const {prepareAI}=load("../src/lib/ai-manager.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {leagueClubIds}=load("../src/lib/competition/league-rules.ts");
const {copyCareer}=load("../src/lib/storage/career-copy.ts");
const {contractActionQuote}=load("../src/lib/players/transfers.ts");
const {recruitmentPlan}=load("../src/lib/players/recruitment-plan.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {GAME_START_DAY}=load("../src/lib/game-calendar.ts");
const fresh=(club="handlova",seed="draft-2026")=>prepareCareerForCommands(createSingleplayerBase(club,seed,"2026-09-24T00:00:00.000Z"));
const teams=c=>[c,...c.world.clubs];
function command(c,cmd) {
 return executeGameCommand(c,{version:1,requestId:"req-"+c.revision,expectedRevision:c.revision,command:cmd},{actorId:"local",careerId:c.careerId,clubId:c.clubId,role:"local"});
}

test("all eleven clubs can start a fair 10-round snake draft with 110 unique players and 36 free",()=>{
 for(const [i,club] of leagueClubIds.entries()){
  const c=fresh(club,"opening-draft-"+i),draft=c.world.openingDraft;
  assert.equal(c.generation.version,3);assert.equal(careerCatalog(c).length,146);
  assert.equal(c.initialBudgetEur,750000);
  assert.equal(ownershipIndex(teams(c)).owners.size,110);
  assert.equal(exclusiveAvailable(c,careerCatalog(c)).length,36);
  assert.ok(validOpeningDraft(c));assert.ok(validExclusiveOwnership(c));
  assert.deepEqual(draft.order,openingDraftOrder(c.generation.seed));
  for(let round=0;round<10;round++)assert.deepEqual(draft.picks.slice(round*11,round*11+11).map(p=>p.clubId),round%2?[...draft.order].reverse():draft.order);
  for(const t of teams(c)){
   assert.equal(t.contracts.length,10);
   assert.equal(t.initialBudgetEur,750000);
   assert.equal(t.budgetEur,750000-t.contracts.reduce((sum,row)=>sum+row.signingFeeEUR,0));
   assert.ok(t.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length<=6);
   const finance=financialSummary(t);assert.ok(finance.uncommittedCashEUR>=0);assert.ok(finance.monthlyPayrollEUR<=finance.monthlyWageCapacityEUR);
   assert.ok(t.confirmedMatchday.length>=5);assert.equal(Object.keys(t.tactics.starters).length,5);
  }
  assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
 }
});
test("deterministic ordering, copied draft receipt, no generated opening players or missing receipt",()=>{
 const c=fresh();assert.deepEqual(c,fresh());
 const copied=copyCareer(c,"Kópia","copy-draft");
 assert.ok(validOpeningDraft(copied));assert.deepEqual(parseCampaign(JSON.stringify(copied)),copied);
 assert.equal(generateCohort(c.generation,2026).length,0);
 const cohort=generateCohort(c.generation,2027);assert.equal(cohort.length,18);
 assert.ok(cohort.every(p=>!generatedInCareer(c,p.id)&&generatedInCareer({...c,season:"2027/28"},p.id)));
 assert.equal(careerCatalog({...c,season:"2030/31"}).length,218);
 const bad=structuredClone(c);delete bad.world.openingDraft;
 assert.equal(parseCampaign(JSON.stringify(bad)),null);
 const swapped=structuredClone(c);[swapped.world.openingDraft.picks[0],swapped.world.openingDraft.picks[1]]=[swapped.world.openingDraft.picks[1],swapped.world.openingDraft.picks[0]];
 assert.equal(parseCampaign(JSON.stringify(swapped)),null);
 const changed=structuredClone(c);changed.world.openingDraft.picks[1].playerId=changed.world.openingDraft.picks[0].playerId;
 assert.equal(parseCampaign(JSON.stringify(changed)),null);
});
test("a taken player is rejected by both signing APIs and cannot be duplicated by changing the club instance",()=>{
 const c=fresh(),rival=c.world.clubs[0],row=rival.contracts[0],p=resolveContractPlayer(row);
 const before=JSON.stringify(c);
 assert.equal(signingAssessment(c,p).allowed,false);assert.throws(()=>signPlayer(c,p),/iným klubom/);
 const result=command(c,{type:"signPlayer",playerId:p.id});assert.equal(result.ok,false);assert.match(result.message,/iným klubom/);
 assert.equal(JSON.stringify(c),before);
 const corrupt=structuredClone(c);
 corrupt.contracts[0]={...row,instance:{...row.instance,id:JSON.stringify([c.careerId,c.clubId,row.playerId])}};
 assert.equal(validExclusiveOwnership(corrupt),false);assert.equal(parseCampaign(JSON.stringify(corrupt)),null);
});
test("new world honors six foreign slots and roster cap even through direct signing",()=>{
 let c=fresh();let foreign=c.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length;
 const free=()=>exclusiveAvailable(c,careerCatalog(c));
 while(foreign<6&&c.contracts.length<12) {
  const p=free().find(p=>gameForeignStatus(p)!=="domestic"&&signingAssessment(c,p).allowed);
  if(!p)break;c=signPlayer(c,p);foreign++;
 }
 if(foreign===6){
  const p=free().find(p=>gameForeignStatus(p)!=="domestic");
  assert.match(signingAssessment(c,p).reasons.join(" "),/šesť miest/);
 }
 for(const row of recruitmentPlan(c,12).candidates)c=signPlayer(c,row.player);
 assert.ok(c.contracts.length<=12);
 if(c.contracts.length===12)assert.match(signingAssessment(c,free()[0]).reasons.join(" "),/12 hráčov/);
 assert.ok(validExclusiveOwnership(c));
});
test("actual release unlocks the player, and shared AI turns cannot steal a currently owned or retired identity",()=>{
 let c=fresh();
 const row=c.contracts.find(r=>contractActionQuote(c,r,c.calendar.day).canRelease);
 assert.ok(row);
 const released=command(c,{type:"manageContract",instanceId:row.instance.id,action:"release"});assert.ok(released.ok,released.message);c=released.state;
 assert.ok(exclusiveAvailable(c,careerCatalog(c)).some(p=>p.id===row.playerId));
 assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
 assert.ok(!ownershipIndex(teams(c)).owners.has(row.playerId));
 let rival=c.world.clubs[0],gone=rival.contracts.at(-1);
 const retired={...rival,contracts:rival.contracts.slice(0,-1),departed:[{contract:gone,day:c.calendar.day,reason:"retired",fee:0}]};
 const world={...c.world,clubs:[retired,...c.world.clubs.slice(1)]};
 assert.equal(prepareAI(retired,c.calendar.day).contracts.length,9);
 const next=recruitExclusive(world,c,c.calendar.day,1);
 const index=ownershipIndex([c,...next.clubs]);
 assert.equal(index.duplicates.size,0);assert.ok(!index.owners.has(gone.playerId));
 assert.ok(!exclusiveAvailable({...c,world:next},careerCatalog(c)).some(p=>p.id===gone.playerId));
});
test("a released senior player can be acquired by another club, without overlapping contracts",()=>{
 let c=fresh();
 const row=c.contracts.find(r=>gameForeignStatus(resolveContractPlayer(r))==="domestic"&&contractActionQuote(c,r,c.calendar.day).canRelease);
 assert.ok(row);
 const released=command(c,{type:"manageContract",instanceId:row.instance.id,action:"release"});assert.ok(released.ok);c=released.state;
 const reserve=new Set(careerCatalog(c).filter(p=>p.id!==row.playerId).map(p=>p.id));
 const next=recruitExclusive(c.world,c,c.calendar.day+7,1,reserve);
 const owner=ownershipIndex([c,...next.clubs]).owners.get(row.playerId);
 assert.ok(owner&&owner!==c.clubId);
 assert.ok(validExclusiveOwnership({...c,world:next}));
 assert.equal(exclusiveAvailable({...c,world:next},careerCatalog(c)).some(p=>p.id===row.playerId),false);
});
test("first seven days preserve AI opening target rather than immediately consuming the market",()=>{
 const c=fresh(),d=advanceGameTime(c,"day");
 assert.equal(d.calendar.day,GAME_START_DAY+1);
 assert.ok(d.world.clubs.every(t=>t.contracts.length<=10));
 assert.ok(validExclusiveOwnership(d));assert.deepEqual(parseCampaign(JSON.stringify(d)),d);
});
