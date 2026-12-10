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
const { MATCH_CONFIG }=load("../src/lib/simulation/energy.ts");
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

const {validMatchEvents,eventDescription}=load("../src/lib/simulation/events.ts");
test("recorded possessions reproduce every score, quarter and scorer without replaying or mutating career",()=>{
 let overtime=0;
 for(let i=0;i<100;i++){const c=fixture();c.careerId=`replay-${i}`;const a=play(c),r=a.simulation.results[0];assert.ok(validMatchEvents(r));assert.ok(r.events.length>100);assert.deepEqual(r.events,play(c).simulation.results[0].events);assert.deepEqual(parseCampaign(JSON.stringify(a)),a);if(r.duration>40)overtime++;
 assert.equal(r.events.at(-1).ownScore,r.ownScore);assert.equal(r.events.at(-1).opponentScore,r.opponentScore);const snapshot=JSON.stringify(a);for(const event of r.events)assert.ok(eventDescription(event,r,"Náš klub","Súper").length>0);assert.equal(JSON.stringify(a),snapshot);
 }
 assert.ok(overtime>0);
});
test("old matches without possession data remain valid and are never backfilled",()=>{
 const a=play(fixture());delete a.simulation.results[0].events;const raw=JSON.stringify(a);assert.deepEqual(parseCampaign(raw),a);assert.equal(JSON.stringify(parseCampaign(raw)),raw);
});
test("corrupt replay scores, actors, action kinds, event order and incomplete traces are rejected",()=>{
 const good=play(fixture());
 for(const tamper of [r=>r.events[0].ownScore++,r=>r.events[0].period=2,r=>r.events[0].elapsedSeconds=601,r=>r.events[0].kind="made-up",r=>r.events.find(e=>e.side==="own").playerId="missing",r=>r.events.find(e=>e.side==="opponent").playerId=r.players[0].playerId,r=>r.events.pop(),r=>r.events=[]]){const bad=structuredClone(good);tamper(bad.simulation.results[0]);assert.equal(parseCampaign(JSON.stringify(bad)),null);}
 assert.throws(()=>play(good,T0+MATCH_CONFIG.cooldownMs-1));
});
