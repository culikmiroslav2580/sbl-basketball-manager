import assert from "node:assert/strict";
import test from "node:test";
import { load, preparedCareer } from "../scripts/audit-league-season.mjs";
const {clubSeasonGames,clubSeasonMetrics,seasonJourney}=load("../src/lib/competition/club-season-analytics.ts");
function game(id,day,scope,scored,conceded,home=true,administrative=false,points=15){
  return {id,day,scope,scored,conceded,home,administrative,opponentId:"other",players:[{id:"player"+id,name:"Player "+id,points}]};
}
test("season stats distinguish official results from on-court performances",()=>{
  const games=[game("b",2,"league",20,0,false,true,0),game("a",1,"preparation",100,80,true,false,30),game("c",3,"league",70,90,false,false,27),game("d",4,"league",87,72,true,false,23)];
  const overall=clubSeasonMetrics(games,"all"),league=clubSeasonMetrics(games,"league");
  assert.deepEqual(overall.record,{played:4,wins:3,losses:1,percentage:75});
  assert.equal(overall.onCourt,3);assert.equal(overall.administrative,1);
  assert.equal(overall.pointsFor,257/3);assert.equal(overall.pointsAgainst,242/3);
  assert.equal(overall.strongest.id,"a");assert.equal(overall.bestScore.id,"a");assert.equal(overall.scorer.points,30);
  assert.equal(overall.longestWins,2);assert.equal(overall.currentStreak,1);assert.equal(overall.currentWin,true);
  assert.deepEqual(overall.form.map(g=>g.id),["a","b","c","d"]);
  assert.equal(league.strongest.id,"d");assert.equal(league.scorer.points,27);assert.equal(league.home.wins,1);assert.equal(league.away.losses,1);
});
test("empty or entirely administrative selection has no manufactured records",()=>{
  for (const result of [clubSeasonMetrics([],"league"),clubSeasonMetrics([game("x",1,"league",0,20,true,true)],"league")]){
    assert.equal(result.pointsFor,null);assert.equal(result.pointsAgainst,null);assert.equal(result.strongest,null);assert.equal(result.bestScore,null);assert.equal(result.scorer,null);
  }
  const career=preparedCareer("handlova","analytics-empty");
  const games=clubSeasonGames(career),journey=seasonJourney(career,games);
  assert.deepEqual(games,[]);assert.equal(journey.preparation.played,0);assert.equal(journey.preparationTarget,20);assert.equal(journey.regularTarget,30);assert.equal(journey.regularRank,null);
});
