import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
const load = createRequire(import.meta.url);
load.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, filename);

const {createCampaign, parseCampaign}=load("../src/lib/career-state.ts");
const {executeGameCommand,prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {recruitmentPlan}=load("../src/lib/players/recruitment-plan.ts");
const {careerNextAction}=load("../src/lib/career-next-action.ts");
const {matchPreview,clubMatchForm}=load("../src/lib/match-preview.ts");
const {replayAnalysis,periodEnd,teamBoxScore}=load("../src/lib/simulation/replay-analysis.ts");
const {nextScheduledMatch}=load("../src/lib/game-calendar.ts");
const fresh=()=>prepareCareerForCommands(createCampaign("handlova","matchday-test","2026-12-10T00:00:00.000Z"));
function apply(career,command) {
  const result=executeGameCommand(career,{version:1,requestId:"req-"+career.revision,expectedRevision:career.revision,command},
    {actorId:"local",careerId:career.careerId,clubId:career.clubId,role:"local"});
  assert.equal(result.ok,true,result.message);
  return result.state;
}
function buildRoster(career) {
  for(const item of recruitmentPlan(career,8).candidates) career=apply(career,{type:"signPlayer",playerId:item.player.id});
  return career;
}
test("next step leads a new club through legal recruitment, lineup, calendar and first recorded game",()=>{
  let career=fresh();
  const before=JSON.stringify(career);
  assert.equal(careerNextAction(career).kind,"recruit");
  assert.equal(careerNextAction(career).href,"/hra/supiska/nabor");
  assert.equal(JSON.stringify(career),before);
  career=buildRoster(career);
  let action=careerNextAction(career);
  assert.equal(action.kind,"lineup");
  career=apply(career,action.command);
  action=careerNextAction(career);
  assert.equal(action.kind,"advance");
  career=apply(career,action.command);
  assert.equal(careerNextAction(career).kind,"match");
  const fixture=nextScheduledMatch(career);
  career=apply(career,{type:"playFixture",fixtureId:fixture.fixtureId});
  assert.equal(career.simulation.results.length,1);
  assert.equal(careerNextAction(career).kind,"advance");
  assert.ok(parseCampaign(JSON.stringify(career)));
  const report=career.simulation.results[0];
  const preview=matchPreview(career,report.opponentClubId);
  assert.equal(preview.own.played,1);
  assert.equal(preview.own.pointsFor,report.ownScore);
  assert.equal(preview.opponent.pointsAgainst,report.ownScore);
  assert.equal(preview.headToHead[0].scored,report.ownScore);
  const analysis=replayAnalysis(report.events,report.events.length);
  assert.equal(analysis.difference,report.ownScore-report.opponentScore);
  assert.equal(teamBoxScore(report.players).points,report.ownScore);
  assert.equal(teamBoxScore(report.opponentPlayers).points,report.opponentScore);
});
test("match preview does not use modelled future preparation results",()=>{
  const career=fresh(), before=JSON.stringify(career);
  const preview=matchPreview(career,nextScheduledMatch(career).opponentClubId);
  assert.equal(preview.own.played,0);
  assert.equal(preview.opponent.played,0);
  assert.equal(preview.own.pointsFor,null);
  assert.deepEqual(preview.headToHead,[]);
  assert.equal(JSON.stringify(career),before);
});
test("club form handles away orientation, latest five chronologically and unrelated games",()=>{
  const games=Array.from({length:6},(_,i)=>({id:String(i),day:i,homeId:i%2?"b":"a",awayId:i%2?"a":"b",homeScore:80+i,awayScore:70+i}));
  const form=clubMatchForm([...games.reverse(),{id:"x",day:7,homeId:"c",awayId:"d",homeScore:100,awayScore:10}],"a");
  assert.equal(form.played,6); assert.equal(form.wins,3); assert.equal(form.losses,3);
  assert.equal(form.pointsFor,77.5); assert.equal(form.pointsAgainst,77.5);
  assert.deepEqual(form.recent.map(row=>row.day),[1,2,3,4,5]);
});
const event=(period,side,points,ownScore,opponentScore)=>({period,elapsedSeconds:1,side,kind:points===3?"three":"two",points,ownScore,opponentScore});
const events=[event(0,"own",2,2,0),event(0,"opponent",2,2,2),event(0,"opponent",3,2,5),event(1,"own",2,4,5),event(1,"own",3,7,5),event(2,"own",2,9,5)];
test("score flow reveals no events beyond the cursor; ties and lead changes are counted correctly",()=>{
  const partial=replayAnalysis(events,3);
  assert.deepEqual(partial,replayAnalysis(events.slice(0,3),3));
  assert.equal(partial.largestOwn,2); assert.equal(partial.largestOpponent,3);
  assert.equal(partial.leadChanges,1); assert.equal(partial.ties,1);
  assert.equal(partial.runPoints,5); assert.equal(partial.runSide,"opponent");
  const final=replayAnalysis(events,99);
  assert.equal(final.difference,4); assert.equal(final.leadChanges,2); assert.equal(final.runPoints,7);
  assert.equal(replayAnalysis(events,-1).samples.length,0);
  assert.equal(replayAnalysis(Array.from({length:100},()=>events[0]),100).samples.length,48);
});
test("quarter jump reaches the last recorded possession of each period",()=>{
  assert.equal(periodEnd(events,0),3); assert.equal(periodEnd(events,1),5);
  assert.equal(periodEnd(events,2),6); assert.equal(periodEnd([],0),0);
});
test("box comparison aggregates attempts instead of averaging percentages; no attempts is unknown",()=>{
  const player=(id,twos,attempts,points)=>({playerId:id,fullName:id,points,rebounds:2,assists:1,turnovers:1,steals:0,blocks:0,twoMade:twos,twoAttempted:attempts,threeMade:0,threeAttempted:0,freeMade:0,freeAttempted:0});
  const result=teamBoxScore([player("a",1,1,2),player("b",3,9,6)]);
  assert.equal(result.points,8); assert.equal(result.rebounds,4); assert.equal(result.fieldPercent,40);
  assert.equal(result.threePercent,null); assert.equal(result.freePercent,null); assert.deepEqual(result.top,{name:"b",points:6});
  assert.equal(teamBoxScore([]).top,null);
});

test("matchday tactical presets keep the same starters and minutes while changing actual engine energy cost",()=>{
  const {matchdayPresets,matchdayEnergyForecast,sameSettings}=load("../src/lib/matchday-presets.ts");
  let career=buildRoster(fresh());
  career=apply(career,{type:"repairLineup"});
  const before=structuredClone(career.tactics);
  const forecasts=matchdayPresets.map(preset=>matchdayEnergyForecast(career,preset.settings).cost);
  assert.deepEqual(forecasts,[19,26,35]);
  for(const preset of matchdayPresets){
    career=apply(career,{type:"saveTactics",tactics:{...career.tactics,settings:preset.settings}});
    assert.deepEqual(career.tactics.starters,before.starters);
    assert.deepEqual(career.tactics.rotation,before.rotation);
    assert.ok(sameSettings(career.tactics.settings,preset.settings));
  }
  career=apply(career,{type:"advanceGameDay",mode:"event"});
  const forecast=matchdayEnergyForecast(career,career.tactics.settings);
  career=apply(career,{type:"playFixture",fixtureId:nextScheduledMatch(career).fixtureId});
  const result=career.simulation.results[0];
  assert.ok(sameSettings(result.settings,matchdayPresets[2].settings));
  if(result.duration===40)assert.equal(result.teamEnergyAfter,forecast.remaining);
});
