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
const { energySnapshot,playerEnergyCost,teamEnergyCost }=load("../src/lib/simulation/energy.ts");
const { matchReadiness,playNextMatch }=load("../src/lib/simulation/campaign.ts");
const { simulateMatch,MATCH_ENGINE_VERSION }=load("../src/lib/simulation/engine.ts");
const { simulateMatch:simulateLegacyMatch }=load("../scripts/reference/match-engine-0.2.ts");
const { ratePlayer }=load("../src/lib/players/ratings.ts");
const { advanceGameTime }=load("../src/lib/daily-events.ts");
const { fixtureFor }=load("../src/lib/simulation/fixtures.ts");
const T0=Date.UTC(2026,10,11,12);
function fixture() {
 let c=createCampaign("levice");c.startedAt=new Date(T0).toISOString();c.careerId="simulation-test";
 const players=playerCatalog.slice(0,7);
 for(const p of players)c=signPlayer(c,p,new Date(T0).toISOString());
 c=confirmMatchday(c,players.slice(0,6).map(p=>p.id),playerCatalog);
 const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=players[i].id;plan.rotation.push({playerId:players[i].id,minutes:{...emptyMinutes(),[role]:40}});});
 return advanceGameTime(saveTactics(c,plan,playerCatalog), "event");
}
const play=c=>playNextMatch(c,fixtureFor(c,(c.simulation?.results.length??0)+1)?.fixtureId??"finished",playerCatalog);
test("first match is deterministic, coherent, stored once with one settlement and unchanged real stats",()=>{
 const c=fixture(),before=structuredClone(c),catalog=JSON.stringify(playerCatalog);
 const a=play(c),b=play(c);assert.deepEqual(a,b);assert.deepEqual(c,before);
 const r=a.simulation.results[0];assert.notEqual(r.ownScore,r.opponentScore);
 assert.equal(r.players.reduce((n,p)=>n+p.points,0),r.ownScore);
 assert.equal(r.periods.reduce((n,p)=>n+p.own,0),r.ownScore);
 assert.equal(r.periods.reduce((n,p)=>n+p.opponent,0),r.opponentScore);
 assert.deepEqual(a.tactics,c.tactics);assert.deepEqual(a.confirmedMatchday,c.confirmedMatchday);
 assert.equal(a.budgetEur,c.budgetEur+a.economy.settlements[0].netEUR);assert.equal(a.economy.settlements.length,1);assert.deepEqual(a.transactions,c.transactions);
 assert.equal(JSON.stringify(playerCatalog),catalog);assert.deepEqual(parseCampaign(JSON.stringify(a)),a);
 assert.equal(a.revision,c.revision+1);
});
test("only today's unplayed match can be played, across reloads and wall-clock changes",()=>{
 const c=fixture(),a=play(c),id=fixtureFor(c,1).fixtureId;
 assert.throws(()=>playNextMatch(a,id,playerCatalog),/už bol odohraný/);
 assert.throws(()=>play(a),/naplánovaný/);
 const restored=parseCampaign(JSON.stringify(a));
 assert.deepEqual(energySnapshot(restored),energySnapshot(a));
 assert.equal(matchReadiness(restored,playerCatalog,Date.UTC(2035,0,1)).valid,false);
 assert.ok(matchReadiness(advanceGameTime(restored,"event"),playerCatalog).valid);
});
test("minute/stamina/style consumption applies only to active players, with independent team energy",()=>{
 const c=fixture(),a=play(c);const r=a.simulation.results[0];
 assert.ok(a.simulation.teamEnergy<c.calendar.teamEnergy);
 for(const p of r.players)assert.ok(p.energyAfter<p.energyBefore);
 for(const contract of c.contracts.slice(5))assert.equal(a.contracts.find(x=>x.playerId===contract.playerId).fitness,contract.fitness);
 const p=playerCatalog[0],s=c.tactics.settings;
 assert.equal(playerEnergyCost(p,0,s),0);
 assert.ok(playerEnergyCost(p,40,{...s,intensity:"high",tempo:"fast"})>playerEnergyCost(p,20,s));
 assert.ok(playerEnergyCost({...p,attributes:{...p.attributes,stamina:{...p.attributes.stamina,value:99}}},40,s)<playerEnergyCost({...p,attributes:{...p.attributes,stamina:{...p.attributes.stamina,value:1}}},40,s));
 assert.ok(teamEnergyCost({...s,intensity:"high"})>teamEnergyCost({...s,intensity:"conserve"}));
});
test("daily recovery is capped, pure and does not backdate signings",()=>{
 const a=play(fixture()), snapshot=JSON.stringify(a), base=energySnapshot(a);
 assert.deepEqual(energySnapshot(a,Date.UTC(2050,0,1)),base);
 const next=advanceGameTime(a,"day");
 assert.equal(energySnapshot(next).team,Math.min(99,base.team+22));
 const healthy = a.contracts.filter(contract => contract.injuryStatus === "healthy");
 for(const { playerId } of healthy) assert.equal(energySnapshot(next).players[playerId], Math.min(99, base.players[playerId] + 12));
 const full=advanceGameTime(a,"event");
 assert.equal(energySnapshot(full).team,99);
 assert.ok(healthy.every(contract => energySnapshot(full).players[contract.playerId] === 99));
 assert.equal(JSON.stringify(a),snapshot);
 const p=playerCatalog[7],signed=signPlayer(full,p);
 assert.equal(energySnapshot(signed).players[p.id],p.fitness);
});
test("a fatigued team can complete a mandatory match and its fatigue reduces performance on matched seeds",()=>{
 let margin=0;
 for(let i=0;i<50;i++){
  const fresh={...fixture(),careerId:`fatigue:${i}`};
  const tired=structuredClone(fresh);tired.calendar.teamEnergy=10;
  for(const contract of tired.contracts)contract.fitness=15;
  const a=play(fresh).simulation.results[0], b=play(tired).simulation.results[0];
  assert.equal(b.teamEnergyBefore,10);assert.ok(b.players.every(row=>row.energyBefore===15 && row.energyAfter>=1));
  margin+=(a.ownScore-a.opponentScore)-(b.ownScore-b.opponentScore);
 }
 assert.ok(margin/50>10);
});
test("valid saved tactic, ownership and health are revalidated at play time",()=>{
 const c=fixture();for(const change of [x=>{delete x.tactics;},x=>{x.confirmedMatchday=[];},x=>{x.contracts[0].injuryStatus="injured";},x=>{x.tactics.rotation[0].minutes.PG=39;}]) {const x=structuredClone(c);change(x);assert.throws(()=>play(x));}
});
test("all twenty unique fixtures complete only with rest and cannot restart or replay",()=>{
 let c=fixture();
 for(let i=0;i<20;i++) {
  if(i)c=advanceGameTime(c,"event");
  assert.throws(()=>advanceGameTime(c,"day"),/povinný zápas/);
  c=play(c);assert.ok(parseCampaign(JSON.stringify(c)));
 }
 assert.equal(c.simulation.results.length,20);assert.equal(new Set(c.simulation.results.map(r=>r.fixtureId)).size,20);
 assert.equal(matchReadiness(c,playerCatalog).fixture,null);
 assert.throws(()=>play(c));
});
test("tampered duplicate results, score totals, timestamps and energy are rejected",()=>{
 const a=play(fixture());for(const change of [
 x=>{x.simulation.results.push(structuredClone(x.simulation.results[0]));},
 x=>{x.simulation.results[0].ownScore++;},x=>{x.simulation.results[0].players[0].points++;},
 x=>{x.simulation.nextMatchAt=0;},x=>{x.simulation.teamEnergy=100;},x=>{x.simulation.results[0].players[0].energyAfter=100;},
 ]) {const c=structuredClone(a);change(c);assert.equal(parseCampaign(JSON.stringify(c)),null);}
 const old=fixture();assert.deepEqual(parseCampaign(JSON.stringify(old)),old);assert.equal(old.simulation,undefined);
});
test("many deterministic seeds yield valid scores, totals and overtime without real-world data edits",()=>{
 const c=fixture(),participants=c.tactics.rotation.map(row=>({player:playerCatalog.find(p=>p.id===row.playerId),minutes:40,energy:90}));
 let overtime=0;
 for(let i=0;i<150;i++) {
  const r=simulateMatch(participants,c.tactics.settings,`seed:${i}`);
  assert.ok(r.ownScore>=0&&r.opponentScore>=0);assert.notEqual(r.ownScore,r.opponentScore);
  assert.equal(r.players.reduce((n,p)=>n+p.points,0),r.ownScore);
  assert.equal(r.players.reduce((n,p)=>n+p.minutes,0),r.duration*5);
  if(r.periods.length>4)overtime++;
 }
 assert.ok(overtime>0);
 const strong=participants.map(p=>({...p,player:{...p.player,attributes:Object.fromEntries(Object.entries(p.player.attributes).map(([k,a])=>[k,{...a,value:99}]))}}));
 const weak=participants.map(p=>({...p,energy:35,player:{...p.player,attributes:Object.fromEntries(Object.entries(p.player.attributes).map(([k,a])=>[k,{...a,value:1}]))}}));
 let strongMargin=0,weakMargin=0;
 for(let i=0;i<40;i++){const a=simulateMatch(strong,c.tactics.settings,`quality:${i}`),b=simulateMatch(weak,c.tactics.settings,`quality:${i}`);strongMargin+=a.ownScore-a.opponentScore;weakMargin+=b.ownScore-b.opponentScore;}
 assert.ok(strongMargin>weakMargin);
});

test("replacing tired players does not reset shared team energy or the match clock",()=>{
 const a=play(fixture()),b=play(advanceGameTime(a,"event"));
 const ids=b.contracts.slice(2,7).map(c=>c.playerId);
 let changed=confirmMatchday(b,ids,playerCatalog);
 const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=ids[i];plan.rotation.push({playerId:ids[i],minutes:{...emptyMinutes(),[role]:40}});});
 changed=saveTactics(changed,plan,playerCatalog);
 assert.deepEqual(changed.simulation,b.simulation);
 assert.equal(energySnapshot(changed).team,energySnapshot(b).team);
 assert.throws(()=>play(changed),/naplánovaný/);
});


test("the calibrated engine loads a genuine 0.2 match and appends a 0.3 result without repricing a contract",()=>{
 const c=fixture(), first=play(c);
 const participants=c.tactics.rotation.map(row=>{
   const player=playerCatalog.find(p=>p.id===row.playerId);
   return {player:{...player,attributes:ratePlayer(player).attributes},minutes:40,energy:90};
 });
 const oldMatch=simulateLegacyMatch(participants,c.tactics.settings,"archived-match");
 const result={...first.simulation.results[0],...oldMatch,engineVersion:"sbl-match-0.2"};
 const receipt=first.economy.settlements[0];
 const {settleNewMatch}=load("../src/lib/club-economy.ts");
 const settlement=settleNewMatch(c,result);
 const old={...first,...settlement,simulation:{...first.simulation,results:[result]},
   contracts:first.contracts.map(contract=>({...contract,fitness:oldMatch.players.find(p=>p.playerId===contract.playerId)?.energyAfter??contract.fitness}))};
 assert.equal(receipt.fixtureId,result.fixtureId);
 const restored=parseCampaign(JSON.stringify(old));
 assert.deepEqual(restored,old);
 const next=play(advanceGameTime(restored,"event"));
 assert.deepEqual(next.simulation.results[0],result);
 assert.equal(next.simulation.results[1].engineVersion,MATCH_ENGINE_VERSION);
 assert.equal(MATCH_ENGINE_VERSION,"sbl-match-0.3");
 const agreed=career=>career.contracts.map(({playerId,signingFeeEUR,monthlyWageEUR,weeklyWageEUR,contractMonths})=>
   ({playerId,signingFeeEUR,monthlyWageEUR,weeklyWageEUR,contractMonths}));
 assert.deepEqual(agreed(old),agreed(next));
 assert.deepEqual(parseCampaign(JSON.stringify(next)),next);
});

test("both sides have coherent calibrated telemetry and each rebound follows a miss",()=>{
 const c=fixture(), participants=c.tactics.rotation.map(row=>({
   player:playerCatalog.find(p=>p.id===row.playerId),minutes:40,energy:90,
 }));
 let telemetry;
 const r=simulateMatch(participants,c.tactics.settings,"calibration:box",undefined,stats=>{telemetry=stats;});
 for(const [side,score] of [["own",r.ownScore],["opponent",r.opponentScore]]){
   const line=telemetry[side], opposing=telemetry[side==="own"?"opponent":"own"];
   assert.equal(line.twoMade*2+line.threeMade*3+line.freeMade,score);
   assert.ok(line.assists<=line.twoMade+line.threeMade);
   assert.ok(line.steals<=opposing.turnovers);
   assert.ok(line.offRebounds+opposing.defRebounds<=
     line.twoAttempted-line.twoMade+line.threeAttempted-line.threeMade+line.freeAttempted-line.freeMade);
   assert.equal(line.possessions,r.events.filter(event=>event.side===side&&event.kind!=="decider").length);
 }
 assert.equal(telemetry.own.offRebounds+telemetry.own.defRebounds,r.players.reduce((n,p)=>n+p.rebounds,0));
 assert.ok(r.events.filter(event=>event.side==="opponent").every(event=>!("playerId" in event)));
});
