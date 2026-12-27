import assert from "node:assert/strict";
import test from "node:test";
import { load } from "../scripts/audit-league-season.mjs";
const {createSingleplayerBase,createCampaign,parseCampaign}=load("../src/lib/career-state.ts");
const {prepareCareerForCommands,executeGameCommand}=load("../src/lib/domain/game-commands.ts");
const {careerCatalog,newExclusiveGeneration,generateCohort,generatedInCareer}=load("../src/lib/players/generation.ts");
const {ownershipIndex,exclusiveAvailable,validExclusiveOwnership}=load("../src/lib/players/market-ownership.ts");
const {signPlayer,repairMatchday}=load("../src/lib/players/campaign-actions.ts");
const {recruitmentPlan}=load("../src/lib/players/recruitment-plan.ts");
const {recruitmentTargets}=load("../src/lib/players/roster-intelligence.ts");
const {signingAssessment}=load("../src/lib/players/economy.ts");
const {recruitExclusive}=load("../src/lib/game-world.ts");
const {prepareAI}=load("../src/lib/ai-manager.ts");
const {leagueClubIds}=load("../src/lib/competition/league-rules.ts");
const {advanceGameTime}=load("../src/lib/daily-events.ts");
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {nextScheduledMatch}=load("../src/lib/game-calendar.ts");
const {matchTeam,roleMismatch}=load("../src/lib/simulation/team.ts");
const {simulateMatch,engineVersionFor,POSITION_ENGINE_VERSION,TACTICAL_ENGINE_VERSION,MATCH_ENGINE_VERSION}=load("../src/lib/simulation/engine.ts");
const {emptyTactics,automaticRotation}=load("../src/lib/tactics.ts");
const {POSITIONS}=load("../src/lib/players/types.ts");

const legacyBase=(id,seed,date)=>({...createSingleplayerBase(id,seed,date),generation:newExclusiveGeneration(seed)});
const fresh=(id="handlova",seed="exclusive-test")=>prepareCareerForCommands(legacyBase(id,seed,"2026-09-24T00:00:00.000Z"));
function apply(career,command){
 return executeGameCommand(career,{version:1,requestId:"req-"+career.revision,expectedRevision:career.revision,command},{actorId:"local",careerId:career.careerId,clubId:career.clubId,role:"local"});
}
test("every selectable club starts with 120 unique AI players, 86 free agents and an affordable 12-player plan",()=>{
 for(const [index,id] of leagueClubIds.entries()){
  const c=fresh(id,"opening-"+index);
  assert.equal(c.initialBudgetEur,750000);assert.equal(c.budgetEur,750000);assert.equal(c.contracts.length,0);
  assert.equal(ownershipIndex(c.world.clubs).owners.size,120);
  assert.ok(c.world.clubs.every(t=>t.contracts.length===12&&t.initialBudgetEur===750000));
  assert.equal(careerCatalog(c).length,206);
  assert.equal(exclusiveAvailable(c,careerCatalog(c)).length,86);
  assert.equal(recruitmentPlan(c,12).reachable,12);
  assert.ok(validExclusiveOwnership(c));
  assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
 }
});
test("exclusive draft is deterministic, and legacy campaigns retain original rules",()=>{
 const c=fresh();
 assert.deepEqual(c,fresh());
 const legacy=createCampaign("handlova","exclusive-test","2026-09-24T00:00:00.000Z");
 assert.ok(ownershipIndex(legacy.world.clubs).duplicates.size);
 assert.equal(legacy.generation,undefined);assert.equal(engineVersionFor(legacy),MATCH_ENGINE_VERSION);
 assert.equal(engineVersionFor(c),TACTICAL_ENGINE_VERSION);
 const {matchRules:_,...older}=legacyBase("handlova","previous-exclusive","2026-09-24T00:00:00.000Z");
 const previous=prepareCareerForCommands(older);assert.equal(engineVersionFor(previous),POSITION_ENGINE_VERSION);assert.deepEqual(parseCampaign(JSON.stringify(previous)),previous);
 assert.deepEqual(parseCampaign(JSON.stringify(legacy)),legacy);
});
test("taken players are not free agents, direct signing and command signing reject without mutation",()=>{
 const c=fresh(),id=c.world.clubs[0].contracts[0].playerId,p=careerCatalog(c).find(p=>p.id===id),before=JSON.stringify(c);
 assert.equal(signingAssessment(c,p).allowed,false);assert.throws(()=>signPlayer(c,p),/iným klubom/);
 const result=apply(c,{type:"signPlayer",playerId:id});assert.equal(result.ok,false);assert.match(result.message,/iným klubom/);
 assert.equal(JSON.stringify(c),before);
 assert.ok(POSITIONS.every(pos=>recruitmentTargets(c,pos,999).every(row=>row.player.id!==id)));
 const corrupt=structuredClone(c);corrupt.contracts.push(c.world.clubs[0].contracts[0]);assert.equal(validExclusiveOwnership(corrupt),false);assert.equal(parseCampaign(JSON.stringify(corrupt)),null);
});
test("all free agent signings are live, and a 13th active contract cannot hoard the common market",()=>{
 let c=fresh();const plan=recruitmentPlan(c,12);
 for(const row of plan.candidates){const result=apply(c,{type:"signPlayer",playerId:row.player.id});assert.ok(result.ok,result.message);c=result.state;}
 assert.equal(c.contracts.length,12);assert.ok(validExclusiveOwnership(c));assert.equal(exclusiveAvailable(c,careerCatalog(c)).length,74);
 const free=exclusiveAvailable(c,careerCatalog(c))[0];assert.match(signingAssessment(c,free).reasons.join(" "),/12 hráčov/);
 assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
 c=repairMatchday(c,careerCatalog(c));c=advanceGameTime(c,"event");
 c=playNextMatch(c,nextScheduledMatch(c).fixtureId,careerCatalog(c));
 const game=c.simulation.results[0];assert.equal(game.engineVersion,TACTICAL_ENGINE_VERSION);
 assert.ok(game.players.every(p=>!game.opponentPlayers.some(q=>q.playerId===p.playerId)));
 assert.ok(validExclusiveOwnership(c));assert.deepEqual(parseCampaign(JSON.stringify(c)),c);
});
test("only the shared AI recruitment turn can fill a vacancy, and active/retired IDs are locked globally",()=>{
 const c=fresh();let a=c.world.clubs[0],b=c.world.clubs[1];
 const retired=a.contracts.at(-1),released=b.contracts.at(-1);
 a={...a,contracts:a.contracts.slice(0,-1),departed:[{contract:retired,day:c.calendar.day,reason:"retired",fee:0}]};
 b={...b,contracts:b.contracts.slice(0,-1)};
 const world={...c.world,clubs:[a,b,...c.world.clubs.slice(2)]};
 assert.equal(prepareAI(a,c.calendar.day).contracts.length,11);
 const next=recruitExclusive(world,c,c.calendar.day,1);
 assert.ok(next.clubs[0].contracts.length<=12&&next.clubs[1].contracts.length<=12);
 const idx=ownershipIndex(next.clubs);assert.equal(idx.duplicates.size,0);assert.ok(!idx.owners.has(retired.playerId));
 const market=exclusiveAvailable({...c,world:next},careerCatalog(c)); assert.ok(!market.some(p=>p.id===retired.playerId));
 assert.equal(signingAssessment({...c,world:next},careerCatalog(c).find(p=>p.id===retired.playerId)).allowed,false);
 assert.ok(released.playerId);
});
test("opening and annual cohorts are versioned, legal and world-scoped",()=>{
 const gen=newExclusiveGeneration("generation-exclusive"),opening=generateCohort(gen,2026),annual=generateCohort(gen,2027);
 assert.equal(opening.length,60);assert.equal(annual.length,18);
 assert.ok(opening.every(p=>generatedInCareer({generation:gen,season:"2026/27"},p.id)));
 assert.ok(annual.every(p=>!generatedInCareer({generation:gen,season:"2026/27"},p.id)));
 assert.equal(careerCatalog({generation:gen,season:"2028/29"}).length,242);
});
function roleTeam(){
 let c=legacyBase("handlova","position-fixture","2026-09-24T00:00:00.000Z");
 const catalog=careerCatalog(c),draft=POSITIONS.map(role=>catalog.find(p=>p.generated&&p.positions.length===1&&p.positions[0]===role));
 const tactics=emptyTactics();for(const [i,p] of draft.entries()){c=signPlayer(c,p);tactics.starters[POSITIONS[i]]=p.id;}
 tactics.rotation=automaticRotation(tactics.starters,draft.map(p=>p.id));
 return {team:{...c,confirmedMatchday:draft.map(p=>p.id),tactics,teamEnergy:90},catalog};
}
test("position changes affect the actual engine and the normal home court has a measured benefit",()=>{
 const {team,catalog}=roleTeam(),natural=matchTeam(team,catalog,false);
 assert.ok(natural.participants.every(p=>p.positionPenalty===0));
 const reverse=Object.fromEntries(POSITIONS.map((role,i)=>[role,POSITIONS[4-i]]));
 const swapped={...team,tactics:{...team.tactics,starters:Object.fromEntries(POSITIONS.map(role=>[role,team.tactics.starters[reverse[role]]])),rotation:team.tactics.rotation.map(row=>({...row,minutes:Object.fromEntries(POSITIONS.map(role=>[role,row.minutes[reverse[role]]]))}))}};
 const wrong=matchTeam(swapped,catalog,false),home=matchTeam(team,catalog,true);
 assert.ok(wrong.participants.some(p=>p.positionPenalty>5));assert.equal(roleMismatch(natural.participants[0].player,team.tactics.rotation[0].minutes),0);
 let different=0,delta=0,homeDiff=0,homeMargin=0,neutralMargin=0;
 for(let i=0;i<500;i++){
  const seed="position-paired-"+i;
  const a=simulateMatch(natural.participants,natural.settings,seed,natural.bonuses,undefined,natural);
  const b=simulateMatch(wrong.participants,wrong.settings,seed,wrong.bonuses,undefined,natural);
  const h=simulateMatch(home.participants,home.settings,seed,home.bonuses,undefined,natural);
  different+=Number(JSON.stringify(a)!==JSON.stringify(b));
  delta+=(a.ownScore-a.opponentScore)-(b.ownScore-b.opponentScore);
  homeDiff+=Number(JSON.stringify(h)!==JSON.stringify(a));homeMargin+=h.ownScore-h.opponentScore;neutralMargin+=a.ownScore-a.opponentScore;
 }
 console.log({different,meanPositionMargin:delta/500,homeDiff,homeMargin:homeMargin/500,neutralMargin:neutralMargin/500});
 assert.ok(different>300);assert.ok(delta>500);assert.ok(homeDiff>100);assert.ok(homeMargin>neutralMargin);
});
