import assert from "node:assert/strict";
import { load } from "./audit-league-season.mjs";
const {createSingleplayerBase,parseCampaign}=load("../src/lib/career-state.ts");
const {prepareCareerForCommands}=load("../src/lib/domain/game-commands.ts");
const {reviewCareerLifecycle}=load("../src/lib/players/lifecycle.ts");
const {careerCatalog}=load("../src/lib/players/generation.ts");
const {validExclusiveOwnership,ownershipIndex,exclusiveAvailable}=load("../src/lib/players/market-ownership.ts");
const {recruitmentPlan}=load("../src/lib/players/recruitment-plan.ts");
const {signPlayer,repairMatchday}=load("../src/lib/players/campaign-actions.ts");
const {availableMatchday}=load("../src/lib/players/roster.ts");
const {advanceTarget,processGameDay,nextScheduledMatch}= {...load("../src/lib/daily-events.ts"),...load("../src/lib/game-calendar.ts")};
const {playNextMatch}=load("../src/lib/simulation/campaign.ts");
const {enterLeague}=load("../src/lib/competition/league-state.ts");
const {byeId}=load("../src/lib/competition/league-play.ts");
const {enterPostseason,postseasonView,postseasonDayId}=load("../src/lib/competition/postseason.ts");
const {rollSeason}=load("../src/lib/competition/season-rollover.ts");
const {settleCompletedTournament}=load("../src/lib/club-economy.ts");
const {leagueClubIds}=load("../src/lib/competition/league-rules.ts");
const {financialSummary}=load("../src/lib/players/economy.ts");

const {academyRoster}=load("../src/lib/youth-academy.ts");
const {gameForeignStatus}=load("../src/lib/players/roster.ts");
const {resolveContractPlayer}=load("../src/lib/players/generation.ts");
let dayChecks=0,matchChecks=0,reloads=0;
function check(career, label, reload=false){
  assert.ok(validExclusiveOwnership(career),label);
  const teams=[career,...career.world.clubs],idx=ownershipIndex(teams);
  assert.equal(idx.owners.size,teams.reduce((s,t)=>s+t.contracts.length,0),label);
  const youth=new Set();
  for(const team of teams){
    for(const row of academyRoster(team)){
      assert.ok(!youth.has(row.profile.id),label+" duplicate academy player");youth.add(row.profile.id);
      assert.ok(!idx.owners.has(row.profile.id),label+" academy player already professional");
    }
    assert.ok(team.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length<=6,label+" eligibility");
    const summary=financialSummary(team);assert.ok(summary.monthlyPayrollEUR<=summary.monthlyWageCapacityEUR,label+" "+team.clubId);
  }
  if(reload){reloads++;assert.deepEqual(parseCampaign(JSON.stringify(career)),career,label+" reload");}
}
function repair(career){
  const count=availableMatchday(career.contracts,careerCatalog(career)).length;
  return count>=5?repairMatchday(career,careerCatalog(career)):career;
}
function recruit(career){
  const plan=recruitmentPlan(career,12);
  for(const row of plan.candidates){if(career.contracts.length>=12)break;career=signPlayer(career,row.player);}
  return repair(career);
}
function play(career,id){const c=playNextMatch(repair(career),id,careerCatalog(career));matchChecks++;check(c,id);return c;}
function advance(career){
  const end=advanceTarget(career,"event");assert.notEqual(end,null);
  let next=career;
  for(let day=career.calendar.day+1;day<=end;day++){next=processGameDay(next,day);dayChecks++;check(next,"day "+day);}
  return {...next,revision:career.revision+1};
}
function initial(club,seed){
  const source=prepareCareerForCommands(createSingleplayerBase(club,seed,"2026-09-24T00:00:00.000Z"));
  return reviewCareerLifecycle(source,source.calendar.day);
}
for(const [i,club] of leagueClubIds.entries()){
  const career=initial(club,"exclusive-opening-"+i);
  check(career,club,true);
  assert.equal(career.world.clubs.reduce((s,t)=>s+t.contracts.length,0),100);
  assert.equal(career.contracts.length,10);
  assert.ok(recruitmentPlan(career,12).reachable>=10);
  assert.equal(exclusiveAvailable(career,careerCatalog(career)).length,36);
}
console.log("opening: 11/11 complete & valid");
let career=recruit(initial("handlova","exclusive-five-season"));
const seasons=Number(process.argv[2]??5);
for(let s=0;s<seasons;s++){
  if(s>0){
    career=advance(career);career=recruit(career);
  }
  check(career,career.season+" opening",true);
  while(career.simulation?.results.length!==20){
    career=advance(career);check(career,"preparation day");
    career=play(career,nextScheduledMatch(career).fixtureId);
  }
  if(!career.economy?.placement)career=settleCompletedTournament(career);
  career=enterLeague(career);
  for(let i=0;i<33;i++){
    career=advance(career);check(career,"league day");
    career=play(career,nextScheduledMatch(career)?.fixtureId??byeId(career.league.competitionId,career.league.nextRound));
  }
  check(career,career.season+" league",true);
  career=enterPostseason(career);
  while(!postseasonView(career).champion){
    const fixtures=postseasonView(career).pending;
    const own=fixtures.find(f=>[f.homeId,f.awayId].includes(career.clubId));
    if(career.calendar.day<fixtures[0].day)career=advance(career);
    career=play(career,own?.id??postseasonDayId(fixtures[0]));
  }
  check(career,career.season+" final",true);
  console.log(JSON.stringify({season:career.season,ownerCount:ownershipIndex([career,...career.world.clubs]).owners.size,free:exclusiveAvailable(career,careerCatalog(career)).length,rosters:[career,...career.world.clubs].map(t=>t.contracts.length),generated:[career,...career.world.clubs].flatMap(t=>t.contracts).filter(r=>r.playerId.startsWith("gen1-")).length,academy:[career,...career.world.clubs].flatMap(t=>t.contracts).filter(r=>r.academyOrigin).length,retired:ownershipIndex([career,...career.world.clubs]).retired.size,champion:postseasonView(career).champion}));
  if(s+1<seasons){career=rollSeason(career);check(career,"rollover",true);}
}
console.log("PASS exclusive ownership through "+seasons+" seasons", {dayChecks,matchChecks,reloads});
