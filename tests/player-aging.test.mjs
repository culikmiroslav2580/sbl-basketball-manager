import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";
const { AGING } = load("../src/data/player-aging.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { playerAge } = load("../src/lib/players/lifecycle-age.ts");
const { annualLifecycle, lifecyclePool, retirementNotice, retirementDecision, recruitLifecycle, startLifecycle } = load("../src/lib/players/lifecycle.ts");
const { createInstance, instanceOverall, instanceAttribute } = load("../src/lib/players/instances.ts");
const { signingAssessment } = load("../src/lib/players/economy.ts");
const { runTransferDay } = load("../src/lib/players/transfers.ts");
const { contractEnd, payClub, payrollSummary } = load("../src/lib/payroll.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");

const day = date => Date.parse(date) / 86_400_000;

test("age changes on a documented birthday and a documented year is approximate", () => {
  const birth = {id:"fixture",birthDate:"2002-10-12",sourceReferences:[{fields:["birthDate"]}]};
  assert.deepEqual(playerAge(birth,day("2027-10-11")), {age:24,basis:"documented"});
  assert.deepEqual(playerAge(birth,day("2027-10-12")), {age:25,basis:"documented"});
  const year = {id:"fixture",birthDate:null,birthYear:2002,sourceReferences:[{fields:["birthYear"]}]};
  assert.deepEqual(playerAge(year,day("2028-01-01")), {age:26,basis:"approximate"});
  assert.equal(playerAge({...birth,sourceReferences:[]},day("2027-10-12")).basis,"simulated");
  assert.deepEqual(playerAge({...birth,sourceReferences:[]},day("2027-10-12")),playerAge({...year,sourceReferences:[]},day("2027-10-12")));
});

test("lifecycle baseline preserves gains and XP and one annual assessment applies bounded physical loss only once", () => {
  const start = day("2030-07-01"), second = day("2031-07-01");
  const player=playerCatalog.find(player=>playerAge(player,start).age===35);
  const instance=createInstance("age-test","levice",player);
  instance.development={attributes:{speed:3,basketballIQ:2},xp:5};
  const team={contracts:[{instance,playerId:player.id}]};
  const first=annualLifecycle(team,start);
  assert.equal(instanceOverall(first.contracts[0].instance),instanceOverall(instance));
  const next=annualLifecycle(first,second);
  assert.deepEqual(annualLifecycle(next,second),next);
  const updated=next.contracts[0].instance;
  assert.deepEqual(updated.development,instance.development);
  assert.ok(instanceAttribute(updated,"speed")>=instanceAttribute(instance,"speed")-2);
  assert.equal(instanceAttribute(updated,"basketballIQ"),instanceAttribute(instance,"basketballIQ"));
  assert.equal(updated.id,instance.id);
});

test("retirement settles at expiry, preserves arrears and blocks only the retiring club's re-signing", () => {
  const start = day("2048-01-01");
  const source = preparedCareer("levice","retired-terms");
  const row = {...source.contracts[0],signedAt:"2048-01-01",contractMonths:3,monthlyWageEUR:1000,fitness:40};
  row.instance=startLifecycle(row.instance,start);
  const team={...source,world:undefined,contracts:[row],lifecycleStart:start,transferStartDay:start,budgetEur:9,
    payroll:{version:1,startDay:start,through:start,openingCashEUR:9,payments:[]}};
  const end=contractEnd(team,row,start);
  const warned=retirementNotice(row,start,end);
  assert.equal(warned.instance.lifecycle.notice,start);
  assert.equal(retirementDecision(team,warned,start+1).retired,false);
  let paid={...team,contracts:[warned]};
  for (let date=start+1;date<=end;date++) paid=payClub(paid,date);
  assert.ok(payrollSummary(paid).arrears[0]>0);
  const result=runTransferDay(paid,end);
  assert.equal(result.contracts.length,0);
  assert.equal(result.departed[0].reason,"retired");
  assert.equal(result.departed[0].fee,0);
  assert.equal(result.budgetEur,paid.budgetEur);
  assert.deepEqual(payrollSummary(result).arrears,payrollSummary(paid).arrears);
  const player=playerCatalog.find(player=>player.id===row.playerId);
  assert.ok(signingAssessment(result,player).reasons.some(reason=>reason.includes("ukončil")));
  assert.ok(!signingAssessment({...team,departed:[],contracts:[],clubId:"svit"},player).reasons.some(reason=>reason.includes("ukončil")));
});

test("retirement is deferred when the domestic reserve would be breached", () => {
  const domestic=playerCatalog.filter(player=>gameForeignStatus(player)==="domestic");
  const player=domestic.at(-1);
  const start=day("2048-01-01"), end=day("2048-04-01");
  const row={instance:startLifecycle(createInstance("guard","levice",player),start),playerId:player.id,fitness:45};
  const warned=retirementNotice(row,start,end);
  const departed=domestic.slice(0,domestic.length-AGING.retirement.reserveDomestic).map(p=>({reason:"retired",contract:{playerId:p.id}}));
  const team={contracts:[warned],departed};
  assert.equal(lifecyclePool(team).domestic,AGING.retirement.reserveDomestic);
  const decision=retirementDecision(team,warned,end);
  assert.equal(decision.retired,false);
  assert.equal(decision.row.instance.lifecycle.deferred,end);
});

test("late signings begin with an aged physical profile and do not touch earlier instances", () => {
  const player=playerCatalog.find(player=>playerAge(player,day("2047-09-24")).age>=45 && player.attributes.speed.value>50);
  const old=createInstance("age-test","levice",player);
  const newInstance=createInstance("age-test","levice",player,1);
  const daySigned=day("2047-09-24");
  const signed=recruitLifecycle(newInstance,player,daySigned,{lifecycleStart:day("2027-07-01"),seasonOpening:{startDay:daySigned}});
  assert.ok(instanceAttribute(signed,"speed")<instanceAttribute(old,"speed"));
  assert.equal(instanceAttribute(signed,"potential"),instanceAttribute(old,"potential"));
  assert.equal(old.lifecycle,undefined);
  assert.notEqual(signed.id,old.id);
});

test("the storage validator accepts a bounded age-extended injury without widening legacy injuries", () => {
  const { afterTraining } = load("../src/lib/players/wellbeing.ts");
  const { validInstance } = load("../src/lib/players/instances.ts");
  const athlete=playerCatalog.find(player=>player.id==="sbl26-05-01");
  const date=day("2044-12-10");
  const instance=startLifecycle(createInstance("late-injury:1519","levice",athlete),date-100);
  const updated=afterTraining({playerId:athlete.id,instance,fitness:70,injuryStatus:"healthy"},"high",date).instance;
  assert.deepEqual(updated.wellbeing[7][0],[date,date+6,0,0,0]);
  assert.ok(validInstance(updated,instance.id));
  assert.equal(validInstance({...updated,lifecycle:undefined},instance.id),false);
  updated.wellbeing[7][0][1]++;
  assert.equal(validInstance(updated,instance.id),false);
});
