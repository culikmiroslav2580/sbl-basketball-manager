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
const { energySnapshot,playerEnergyCost,teamEnergyCost,MATCH_CONFIG }=load("../src/lib/simulation/energy.ts");
const { matchReadiness,playNextMatch }=load("../src/lib/simulation/campaign.ts");
const { simulateMatch,MATCH_ENGINE_VERSION }=load("../src/lib/simulation/engine.ts");
const { simulateMatch:simulateLegacyMatch }=load("../scripts/reference/match-engine-0.2.ts");
const { ratePlayer }=load("../src/lib/players/ratings.ts");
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
test("same fixture, immediate next game, reload and backward clock cannot bypass rest",()=>{
 const c=fixture(),a=play(c),id=fixtureFor(c,1).fixtureId;
 assert.throws(()=>playNextMatch(a,id,playerCatalog,T0+MATCH_CONFIG.cooldownMs),/už bol odohraný/);
 assert.throws(()=>play(a,T0+1),/odpočíva/);
 const reloaded=parseCampaign(JSON.stringify(a));assert.deepEqual(energySnapshot(reloaded,T0),energySnapshot(a,T0));
 assert.throws(()=>play(reloaded,T0+MATCH_CONFIG.cooldownMs-1));
 assert.ok(energySnapshot(a,T0-1).clockProblem);assert.throws(()=>play(a,T0-1),/Čas zariadenia/);
 assert.throws(()=>play(c,NaN));assert.throws(()=>play(c,Infinity));
});
test("minute/stamina/style consumption applies only to active players, with independent team energy",()=>{
 const c=fixture(),a=play(c);const r=a.simulation.results[0];
 assert.ok(a.simulation.teamEnergy<90);
 for(const p of r.players)assert.ok(p.energyAfter<p.energyBefore);
 for(const contract of c.contracts.slice(5))assert.equal(a.contracts.find(x=>x.playerId===contract.playerId).fitness,contract.fitness);
 const p=playerCatalog[0],s=c.tactics.settings;
 assert.equal(playerEnergyCost(p,0,s),0);
 assert.ok(playerEnergyCost(p,40,{...s,intensity:"high",tempo:"fast"})>playerEnergyCost(p,20,s));
 assert.ok(playerEnergyCost({...p,attributes:{...p.attributes,stamina:{...p.attributes.stamina,value:99}}},40,s)<playerEnergyCost({...p,attributes:{...p.attributes,stamina:{...p.attributes.stamina,value:1}}},40,s));
 assert.ok(teamEnergyCost({...s,intensity:"high"})>teamEnergyCost({...s,intensity:"conserve"}));
});
test("offline recovery is granular, capped, non-mutating and does not backdate a new signing",()=>{
 const a=play(fixture());const snapshot=JSON.stringify(a),base=energySnapshot(a,T0);
 assert.equal(energySnapshot(a,T0+MATCH_CONFIG.recoveryPointMs-1).team,base.team);
 assert.equal(energySnapshot(a,T0+MATCH_CONFIG.recoveryPointMs).team,base.team+1);
 assert.equal(energySnapshot(a,T0+24*60*60*1000).team,99);
 assert.ok(Object.values(energySnapshot(a,T0+24*60*60*1000).players).every(v=>v===99));
 assert.equal(JSON.stringify(a),snapshot);
 const time=T0+2*60*60*1000,p=playerCatalog[7],signed=signPlayer(a,p,new Date(time).toISOString());
 assert.equal(energySnapshot(signed,time).players[p.id],p.fitness);
});
test("team and individual energy gates cannot be bypassed by changing nomination",()=>{
 const a=play(fixture()),b=play(a,T0+MATCH_CONFIG.cooldownMs);
 assert.throws(()=>play(b,T0+2*MATCH_CONFIG.cooldownMs),/Tím potrebuje/);
 const c=fixture();c.contracts[0].fitness=20;
 assert.throws(()=>play(c),/aspoň 35/);
 assert.ok(matchReadiness(c,playerCatalog,T0+75*60*1000).valid);
});
test("valid saved tactic, ownership and health are revalidated at play time",()=>{
 const c=fixture();for(const change of [x=>{delete x.tactics;},x=>{x.confirmedMatchday=[];},x=>{x.contracts[0].injuryStatus="injured";},x=>{x.tactics.rotation[0].minutes.PG=39;}]) {const x=structuredClone(c);change(x);assert.throws(()=>play(x));}
});
test("all twenty unique fixtures complete only with rest and cannot restart or replay",()=>{
 let c=fixture(),time=T0;
 for(let i=0;i<20;i++) {
  while(!matchReadiness(c,playerCatalog,time).valid)time+=MATCH_CONFIG.recoveryPointMs;
  c=play(c,time);assert.ok(parseCampaign(JSON.stringify(c)));
 }
 assert.equal(c.simulation.results.length,20);assert.equal(new Set(c.simulation.results.map(r=>r.fixtureId)).size,20);
 assert.equal(matchReadiness(c,playerCatalog,time+86400000).fixture,null);
 assert.throws(()=>play(c,time+86400000));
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
 const a=play(fixture()),b=play(a,T0+MATCH_CONFIG.cooldownMs);
 const ids=b.contracts.slice(2,7).map(c=>c.playerId);
 let changed=confirmMatchday(b,ids,playerCatalog);
 const plan=emptyTactics();POSITIONS.forEach((role,i)=>{plan.starters[role]=ids[i];plan.rotation.push({playerId:ids[i],minutes:{...emptyMinutes(),[role]:40}});});
 changed=saveTactics(changed,plan,playerCatalog);
 assert.deepEqual(changed.simulation,b.simulation);
 assert.equal(energySnapshot(changed,T0+2*MATCH_CONFIG.cooldownMs).team,energySnapshot(b,T0+2*MATCH_CONFIG.cooldownMs).team);
 assert.throws(()=>play(changed,T0+2*MATCH_CONFIG.cooldownMs),/Tím potrebuje/);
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
 const next=play(restored,T0+MATCH_CONFIG.cooldownMs);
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
