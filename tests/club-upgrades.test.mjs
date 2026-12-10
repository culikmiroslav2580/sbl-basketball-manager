import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const { playerCatalog }=load("../src/data/players/catalog.ts");
const { createBaseCampaign: createCampaign,parseCampaign }=load("../src/lib/career-state.ts");
const { signPlayer,confirmMatchday }=load("../src/lib/players/campaign-actions.ts");
const { POSITIONS }=load("../src/lib/players/types.ts");
const { emptyTactics,emptyMinutes,saveTactics }=load("../src/lib/tactics.ts");
const { energySnapshot,teamEnergyCost }=load("../src/lib/simulation/energy.ts");
const { playNextMatch }=load("../src/lib/simulation/campaign.ts");
const { advanceGameTime }=load("../src/lib/daily-events.ts");
const { fixtureFor }=load("../src/lib/simulation/fixtures.ts");
const T0=Date.UTC(2026,10,11,12);
function fixture() {
 let c=createCampaign("levice");c.startedAt=new Date(T0).toISOString();c.careerId="simulation-test";
 const players=playerCatalog.slice(0,7);
 for(const p of players)c=signPlayer(c,p,new Date(T0).toISOString());
 c=confirmMatchday(c,players.slice(0,6).map(p=>p.id),playerCatalog);
 const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=players[i].id;plan.rotation.push({playerId:players[i].id,minutes:{...emptyMinutes(),[role]:40}});});
 return saveTactics(c,plan,playerCatalog);
}
const play=c=>playNextMatch(c,fixtureFor(c,(c.simulation?.results.length??0)+1)?.fixtureId??"finished",playerCatalog);

const {purchaseUpgrade,assessUpgrade}=load("../src/lib/club-development.ts");
const {clubBonuses}=load("../src/lib/club-bonuses.ts");
const {CLUB_UPGRADES,upgradePrice}=load("../src/data/club-upgrades.ts");
test("all six upgrades debit exact cash and shared energy once, preserve facts and survive reload",()=>{
 let c=fixture();const original=structuredClone(c), facts=JSON.stringify(playerCatalog);let costs=0,energy=90;
 for(const def of CLUB_UPGRADES){const price=upgradePrice(def.id,1);c=purchaseUpgrade(c,def.id,0);costs+=price.costEUR;energy-=price.energyCost;assert.equal(c.budgetEur,original.budgetEur-costs);assert.equal(energySnapshot(c).team,energy);assert.deepEqual(parseCampaign(JSON.stringify(c)),c);assert.throws(()=>purchaseUpgrade(c,def.id,0));}
 assert.deepEqual(c.transactions,original.transactions);assert.deepEqual(c.tactics,original.tactics);assert.equal(JSON.stringify(playerCatalog),facts);
 assert.deepEqual(clubBonuses(c),{homeShootingBonus:.01,coaching:1,academy:1,dailyRecoveryBonus:2,playerEnergyReduction:.03,teamEnergyReduction:1});
});
test("upgrade after a match preserves its history and the next date",()=>{
 const played=play(advanceGameTime(fixture(),"event"));const upgraded=purchaseUpgrade(played,"nutrition",0);
 assert.deepEqual(upgraded.simulation,played.simulation);assert.deepEqual(parseCampaign(JSON.stringify(upgraded)),upgraded);
 assert.throws(()=>play(upgraded),/naplánovaný/);
 const next=play(advanceGameTime(upgraded,"event"));assert.deepEqual(parseCampaign(JSON.stringify(next)),next);
 assert.equal(next.condition.kind,"match");
 assert.equal(next.simulation.results[1].teamEnergyAfter,99-teamEnergyCost(next.tactics.settings,next.simulation.results[1].duration,1));
});
test("recovery improvement affects only later days",()=>{
 const before=play(advanceGameTime(fixture(),"event")),base=energySnapshot(before);
 const c=purchaseUpgrade(before,"recovery",0);
 assert.equal(energySnapshot(c).team,base.team-16);
 assert.deepEqual(energySnapshot(c).players,base.players);
 assert.equal(energySnapshot(advanceGameTime(c,"day")).team,Math.min(99,base.team-16+24));
});
test("maximum level, reserves and corrupt receipts are rejected",()=>{
 let c=fixture();for(let level=0;level<5;level++)c=purchaseUpgrade(c,"nutrition",level);
 assert.equal(assessUpgrade(c,"nutrition").allowed,false);assert.throws(()=>purchaseUpgrade(c,"nutrition",5));
 assert.throws(()=>purchaseUpgrade({...c,budgetEur:1},"arena",0));
 const bad=structuredClone(c);bad.development.purchases[0].level=3;assert.equal(parseCampaign(JSON.stringify(bad)),null);
 const badEnergy=structuredClone(c);badEnergy.condition.teamEnergy++;assert.equal(parseCampaign(JSON.stringify(badEnergy)),null);
});
