import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
const {createSingleplayerBase,parseCampaign}=load("../src/lib/career-state.ts");
const {prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog,resolveContractPlayer}=load("../src/lib/players/generation.ts");
const {ownershipIndex,exclusiveAvailable,validExclusiveOwnership}=load("../src/lib/players/market-ownership.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");
const {leagueClubIds}=load("../src/lib/competition/league-rules.ts");
const {POSITIONS}=load("../src/lib/players/types.ts");
const {draftGameRole}=load("../src/lib/ai-manager.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");

const count=Number(process.argv[2]??110);
let minCash=Infinity,maxCash=0,minFree=Infinity,maxWages=0,minRoles=5,missingRoles=0,minModeled=5,fullModeled=0,allNatural=0,minOvr=99,maxOvr=0;
const orders=new Map();
for(let i=0;i<count;i++){
 const c=prepareCareerForCommands(createSingleplayerBase(leagueClubIds[i%leagueClubIds.length],"draft-audit:"+i,"2026-09-24T00:00:00.000Z"));
 const teams=[c,...c.world.clubs],idx=ownershipIndex(teams);
 assert.ok(validExclusiveOwnership(c));assert.equal(idx.owners.size,110);assert.equal(exclusiveAvailable(c,careerCatalog(c)).length,36);
 assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
 const first=c.world.openingDraft.order[0];orders.set(first,(orders.get(first)??0)+1);
 for(const t of teams){
  assert.equal(t.contracts.length,10);
  const f=financialSummary(t);assert.ok(f.uncommittedCashEUR>=0);assert.ok(f.monthlyPayrollEUR<=f.monthlyWageCapacityEUR);
  assert.ok(t.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length<=6);
  minCash=Math.min(minCash,t.budgetEur);maxCash=Math.max(maxCash,t.budgetEur);minFree=Math.min(minFree,f.uncommittedCashEUR);maxWages=Math.max(maxWages,f.monthlyPayrollEUR);
  const profiles=t.contracts.map(resolveContractPlayer);
  const coverage=POSITIONS.filter(role=>profiles.some(p=>p.positions.includes(role))).length;
  const modeled=new Set(profiles.map(draftGameRole)).size;minModeled=Math.min(minModeled,modeled);fullModeled+=Number(modeled===5);
  minRoles=Math.min(minRoles,coverage);missingRoles+=Number(coverage<5);
  allNatural+=Number(POSITIONS.every(role=>profiles.find(p=>p.id===t.tactics.starters[role])?.positions.includes(role)));
  const ovr=profiles.reduce((sum,p)=>sum+p.overallRating,0)/10;minOvr=Math.min(minOvr,ovr);maxOvr=Math.max(maxOvr,ovr);
 }
}
console.log(JSON.stringify({campaigns:count,clubs:count*11,picks:count*110,freePerWorld:36,minCash,maxCash,minFree,maxWages,minRoles,missingRoles,minModeled,fullModeled,allNatural,minOvr,maxOvr,firstPickCounts:Object.fromEntries(orders)}));
