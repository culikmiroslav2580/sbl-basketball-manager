import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load=createRequire(import.meta.url);
load.extensions[".ts"]=(module,filename)=>module._compile(ts.transpileModule(readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,filename);
const { playerCatalog }=load("../src/data/players/catalog.ts");
const { createCampaign,parseCampaign }=load("../src/lib/career-state.ts");
const { signPlayer,confirmMatchday }=load("../src/lib/players/campaign-actions.ts");
const { POSITIONS }=load("../src/lib/players/types.ts");
const { emptyTactics,emptyMinutes,saveTactics }=load("../src/lib/tactics.ts");
const { energySnapshot,teamEnergyCost }=load("../src/lib/simulation/energy.ts");
const { playNextMatch }=load("../src/lib/simulation/campaign.ts");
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
const play=(c,time=T0)=>playNextMatch(c,fixtureFor(c,(c.simulation?.results.length??0)+1)?.fixtureId??"finished",playerCatalog,time);

const {purchaseUpgrade,assessUpgrade}=load("../src/lib/club-development.ts");
const {clubBonuses}=load("../src/lib/club-bonuses.ts");
const {CLUB_UPGRADES,upgradePrice}=load("../src/data/club-upgrades.ts");
test("all six upgrades debit exact cash and shared energy once, preserve facts and survive reload",()=>{
 let c=fixture();const original=structuredClone(c), facts=JSON.stringify(playerCatalog);let costs=0,energy=90;
 for(const def of CLUB_UPGRADES){const price=upgradePrice(def.id,1);c=purchaseUpgrade(c,def.id,0,T0);costs+=price.costEUR;energy-=price.energyCost;assert.equal(c.budgetEur,original.budgetEur-costs);assert.equal(energySnapshot(c,T0).team,energy);assert.deepEqual(parseCampaign(JSON.stringify(c)),c);assert.throws(()=>purchaseUpgrade(c,def.id,0,T0));}
 assert.deepEqual(c.transactions,original.transactions);assert.deepEqual(c.tactics,original.tactics);assert.equal(JSON.stringify(playerCatalog),facts);
 assert.deepEqual(clubBonuses(c),{homeShootingBonus:.01,coaching:1,academy:1,recoveryReductionMs:20000,playerEnergyReduction:.03,teamEnergyReduction:1});
});
test("upgrade after a match keeps cooldown/history and subsequent play stays valid",()=>{
 const played=play(fixture());const upgraded=purchaseUpgrade(played,"nutrition",0,T0);
 assert.deepEqual(upgraded.simulation,played.simulation);assert.deepEqual(parseCampaign(JSON.stringify(upgraded)),upgraded);
 assert.throws(()=>play(upgraded,T0+1));const next=play(upgraded,T0+24*60*60*1000);assert.deepEqual(parseCampaign(JSON.stringify(next)),next);assert.equal(next.condition.kind,"match");
 assert.equal(next.simulation.results[1].teamEnergyAfter,99-teamEnergyCost(next.tactics.settings,next.simulation.results[1].duration,1));
});
test("recovery upgrade snapshots old energy and applies faster recovery only prospectively",()=>{
 const before=play(fixture());const now=T0+300000;const base=energySnapshot(before,now);const c=purchaseUpgrade(before,"recovery",0,now);
 assert.equal(energySnapshot(c,now).team,base.team-16);assert.deepEqual(energySnapshot(c,now).players,base.players);
 assert.equal(energySnapshot(c,now+279999).team,base.team-16);assert.equal(energySnapshot(c,now+280000).team,base.team-15);
});
test("maximum level, resource reserves, backward clocks and corrupt saves are rejected",()=>{
 let c=fixture();for(let level=0;level<5;level++)c=purchaseUpgrade(c,"nutrition",level,T0+level*86400000);
 assert.equal(assessUpgrade(c,"nutrition",T0+6*86400000).allowed,false);assert.throws(()=>purchaseUpgrade(c,"nutrition",5,T0+6*86400000));
 assert.throws(()=>purchaseUpgrade(c,"arena",0,T0-1));assert.throws(()=>purchaseUpgrade({...c,budgetEur:1},"arena",0,T0+6*86400000));
 const bad=structuredClone(c);bad.development.purchases[0].level=3;assert.equal(parseCampaign(JSON.stringify(bad)),null);
 const badEnergy=structuredClone(c);badEnergy.condition.teamEnergy++;assert.equal(parseCampaign(JSON.stringify(badEnergy)),null);
});
