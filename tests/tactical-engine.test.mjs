import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const {courtSchedule}=load("../src/lib/simulation/lineup.ts");
const {simulateMatch,TACTICAL_ENGINE_VERSION,POSITION_ENGINE_VERSION}=load("../src/lib/simulation/engine.ts");
const {createSingleplayerBase,parseCampaign}=load("../src/lib/career-state.ts");
const {prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog,newExclusiveGeneration}=load("../src/lib/players/generation.ts");
const {matchTeam}=load("../src/lib/simulation/team.ts");
const {seededRandom}=load("../src/lib/simulation/random.ts");
const {POSITIONS,ATTRIBUTE_KEYS}=load("../src/lib/players/types.ts");
const {validMatchEvents}=load("../src/lib/simulation/events.ts");
const {line}=load("../src/lib/competition/league-state.ts");
const {playerEnergyCost,teamEnergyCost}=load("../src/lib/simulation/energy.ts");
const {prepareAI}=load("../src/lib/ai-manager.ts");
const baseSettings={tempo:"balanced",offense:"balanced",defense:"man",intensity:"standard"};
const empty=()=>Object.fromEntries(POSITIONS.map(role=>[role,0]));
const legacyBase=(id,seed,date)=>({...createSingleplayerBase(id,seed,date),generation:newExclusiveGeneration(seed)});
const career=prepareCareerForCommands(legacyBase("handlova","tactical-check","2026-09-24T00:00:00.000Z"));
const team=career.world.clubs[0];
const neutral=matchTeam(team,careerCatalog(team),false);
const run=(side,rival=neutral,seed="tactical")=>simulateMatch(side.participants,side.settings,seed,side.bonuses,undefined,rival);
const clone=(side,overrides={},settings={})=>{
 return {...side,settings:{...baseSettings,...settings},participants:side.participants.map(p=>({...p,energy:overrides.energy??90,positionPenalty:0,rolePenalties:empty(),player:{...p.player,attributes:Object.fromEntries(ATTRIBUTE_KEYS.map(key=>[key,{...p.player.attributes[key],value:overrides[key]??65}]))}}))};
};
test("lineup scheduler exactly decomposes 150 legal random minute matrices into 40 unique five-player units",()=>{
 for(let seed=0;seed<150;seed++){
  const rng=seededRandom("rotation-"+seed),participants=Array.from({length:5+seed%8},(_,i)=>({player:{id:"p"+i},roleMinutes:empty()}));
  for(let minute=0;minute<40;minute++){
   const pool=[...participants];
   for(const role of POSITIONS){const [p]=pool.splice(Math.floor(rng()*pool.length),1);p.roleMinutes[role]++;if(minute===0)p.starter=role;}
  }
  const schedule=courtSchedule(participants);
  assert.equal(schedule.length,40);
  const totals=new Map(participants.map(p=>[p.player.id,empty()]));
  for(const slots of schedule){assert.equal(slots.length,5);assert.equal(new Set(slots.map(s=>s.playerId)).size,5);for(const s of slots)totals.get(s.playerId)[s.role]++;}
  assert.deepEqual(totals,new Map(participants.map(p=>[p.player.id,p.roleMinutes])));
  assert.ok(schedule[0].every(s=>participants.find(p=>p.player.id===s.playerId).starter===s.role));
 }
});
test("all replay actors are on court at their clock time; exact regulation/actual overtime minutes and scoring",()=>{
 const schedule=courtSchedule(neutral.participants);
 let extra=0,three=0,andOne=0,bonus=0;
 for(let i=0;i<200;i++){
  const r=run(neutral,neutral,"lineup-event-"+i);
  assert.ok(validMatchEvents(r)); assert.equal(r.players.reduce((n,p)=>n+p.minutes,0),r.duration*5);
  assert.equal(r.opponentPlayers.reduce((n,p)=>n+p.minutes,0),r.duration*5);
  assert.equal(r.players.reduce((n,p)=>n+p.points,0),r.ownScore);
  for(const e of r.events){
   const minute=(e.period<4?e.period*10:40+(e.period-4)*5)+Math.max(0,Math.floor((e.elapsedSeconds-1)/60));
   const slots=schedule[minute<40?minute:35+(minute-40)%5];
   assert.ok(slots.some(s=>s.playerId===e.playerId),"event actor not on court");
   three+=Number(e.kind==="freeThrows3");andOne+=Number(e.kind.startsWith("andOne"));bonus+=Number(e.kind==="bonusThrows");
  }
  for(const p of r.players){assert.equal(line(p).length,17);assert.equal(line(p)[16],p.minutes);if(r.duration===40)assert.equal(p.minutes,p.plannedMinutes);}
  if(r.duration>40){extra++;assert.ok(r.players.every(p=>Number.isInteger(p.minutes))); }
 }
 assert.ok(extra>0);assert.ok(three>0);assert.ok(andOne>0);assert.ok(bonus>0);
});
test("starters affect play even with unchanged minute totals",()=>{
 let p=neutral.participants;const slots=courtSchedule(p),first=slots[0];const swaps=POSITIONS.map(role=>({role,starter:first.find(s=>s.role===role).playerId,next:slots.find(t=>t.some(s=>s.role===role&&s.playerId!==first.find(x=>x.role===role).playerId))?.find(s=>s.role===role)?.playerId})).filter(s=>s.next);
 // Find one alternative legal starting five by using an already feasible later unit.
 const alternative=slots.find(s=>s.some((x,i)=>x.playerId!==first[i].playerId));
 assert.ok(swaps.length&&alternative);p=p.map(row=>({...row,starter:alternative.find(s=>s.playerId===row.player.id)?.role}));
 const other={...neutral,participants:p};assert.notDeepEqual(courtSchedule(p)[0],first);
 const r=run(neutral,neutral,"starting-five"),s=run(other,neutral,"starting-five");assert.notDeepEqual(r,s);
});
test("offense demands personnel and opponent matchup; high intensity costs more energy",()=>{
 const perimeter=clone(neutral,{threePointShooting:83,twoPointShooting:49}),inside=clone(neutral,{threePointShooting:49,twoPointShooting:83}),defense=clone(neutral);
 const score=(side,offense)=>{let margin=0;for(let i=0;i<350;i++){const r=run({...side,settings:{...side.settings,offense}},defense,"style-"+i);margin+=r.ownScore-r.opponentScore;}return margin/350;};
 const shooters=score(perimeter,"threes")-score(perimeter,"inside"),bigs=score(inside,"inside")-score(inside,"threes");
 console.log({shooters,bigs});assert.ok(shooters>4);assert.ok(bigs>4);
 const player=perimeter.participants[0].player,high={...baseSettings,intensity:"high"};
 assert.ok(playerEnergyCost(player,30,high,0,true)>playerEnergyCost(player,30,high,0,false));
 assert.ok(teamEnergyCost(high,40,0,true)>teamEnergyCost(baseSettings,40,0,true));
 const exhausted=clone(neutral,{energy:45}),tiredHigh={...exhausted,settings:high};
 let tiredDelta=0;for(let i=0;i<350;i++){const r=run(tiredHigh,defense,"tired-"+i),s=run(exhausted,defense,"tired-"+i);tiredDelta+=(r.ownScore-r.opponentScore)-(s.ownScore-s.opponentScore);}
 console.log({tiredHighMargin:tiredDelta/350});assert.ok(tiredDelta<0);
});
test("AI adapts to opposite defensive weaknesses, and older generation-2 snapshots remain compatible",()=>{
 const weakRim=prepareAI(team,career.calendar.day,{shootingGap:-10,attack:65,defense:92,interiorDefense:35,overall:65});
 const weakArc=prepareAI(team,career.calendar.day,{shootingGap:10,attack:65,defense:35,interiorDefense:92,overall:65});
 assert.equal(weakRim.tactics.settings.offense,"inside");assert.equal(weakArc.tactics.settings.offense,"threes");
 assert.equal(career.matchRules,2);assert.ok(career.world.clubs.every(c=>c.matchRules===2));assert.deepEqual(parseCampaign(JSON.stringify(career)),career);
 const {matchRules:_,...base}=legacyBase("handlova","old-rules","2026-09-24T00:00:00.000Z");
 const older=prepareCareerForCommands(base);assert.ok(older.world.clubs.every(c=>c.matchRules===undefined));
 assert.equal(older.matchRules,undefined);assert.deepEqual(parseCampaign(JSON.stringify(older)),older);
 assert.notEqual(TACTICAL_ENGINE_VERSION,POSITION_ENGINE_VERSION);
});
