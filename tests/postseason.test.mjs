import test from "node:test";
import assert from "node:assert/strict";
import { load } from "../scripts/audit-league-season.mjs";
import { finishedLeague, playoffDay } from "../scripts/audit-postseason.mjs";
const { leagueClubIds } = load("../src/lib/competition/league-rules.ts");
const { enterPostseason, playoffBracket, postseasonView, eliminated } = load("../src/lib/competition/postseason.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { finishPostseason } = load("../src/lib/competition/postseason-actions.ts");
const { seasonHistory } = load("../src/lib/competition/season-history.ts");
const { careerNextAction } = load("../src/lib/career-next-action.ts");
const { clubSeasonGames, clubSeasonMetrics, seasonJourney }=load("../src/lib/competition/club-season-analytics.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");

test("all eight play-in pathways produce valid seeds and fixed semifinal branches", () => {
  for (let mask=0;mask<8;mask++) {
    const games = [];
    let view = playoffBracket(leagueClubIds,"test",22000,games);
    let playIn = 0;
    while (!view.champion) {
      for (const fixture of view.pending) {
        const series = view.series.find(s=>s.id===fixture.seriesId);
        const winner = fixture.stage === "play-in" ? series.teams[mask >> playIn++ & 1] : series.teams[0];
        games.push({id:fixture.id,homeScore:winner===fixture.homeId ? 81:79,awayScore:winner===fixture.awayId ? 81:79});
      }
      view = playoffBracket(leagueClubIds,"test",22000,games);
      assert.equal(view.valid,true);
    }
    const [upper,lower,last,...rounds] = view.series;
    assert.ok(last.teams.includes(upper.teams.find(t=>t!==upper.winner)) && last.teams.includes(lower.winner));
    assert.deepEqual(rounds.slice(0,4).map(s=>s.teams),[[leagueClubIds[0],last.winner],[leagueClubIds[3],leagueClubIds[4]],[leagueClubIds[1],upper.winner],[leagueClubIds[2],leagueClubIds[5]]]);
    assert.deepEqual(rounds[4].teams,[rounds[0].winner,rounds[1].winner]);
    assert.deepEqual(rounds[5].teams,[rounds[2].winner,rounds[3].winner]);
    assert.equal(view.champion,leagueClubIds[0]);
    assert.equal(view.third,leagueClubIds[2]);
    assert.equal(games.length,27);
    assert.ok(view.series.every(s=>s.games.length===s.target));
    assert.ok(view.series.every(s=>s.games.every(({fixture},i)=>fixture.homeId===s.teams[i%2])));
    assert.equal(playoffBracket(leagueClubIds,"test",22000,[...games,games.at(-1)]).valid,false);
  }
});

test("old regular-season save, live postseason reload, lock on a scheduled day and stable history", () => {
  const old = finishedLeague(leagueClubIds[0],"test-postseason-4.1");
  const save = state => parseCampaign(JSON.stringify(state));
  assert.deepEqual(save(old),old);
  const entered = enterPostseason(old);
  assert.throws(()=>enterPostseason(entered),/dokončení základnej/);
  const due = advanceGameTime(entered,"event");
  assert.throws(()=>advanceGameTime(due,"day"),/povinný zápas/);
  if (!eliminated(postseasonView(due),due.clubId)) assert.throws(()=>finishPostseason(due),/vyradení/);
  let state = playoffDay(due);
  assert.deepEqual(save(state),state);
  const invalid = structuredClone(state);
  invalid.postseason.games[0].id = "incorrect:fixture";
  assert.equal(save(invalid),null);
  const duplicate = structuredClone(state);
  duplicate.postseason.games.push(duplicate.postseason.games[0]);
  assert.equal(save(duplicate),null);
  while (!postseasonView(state).champion) {
    if (eliminated(postseasonView(state),state.clubId)) {
      assert.equal(careerNextAction(state).kind,"eliminated");
      let manual = state;
      while (!postseasonView(manual).champion) manual = playoffDay(manual);
      const automatic = finishPostseason(state);
      assert.equal(automatic.revision,state.revision+1);
      assert.deepEqual({...manual,revision:0},{...automatic,revision:0});
      state = automatic;
    } else state = playoffDay(state);
  }
  assert.deepEqual(save(state),state);
  assert.equal(careerNextAction(state).kind,"season");
  assert.throws(()=>finishPostseason(state),/skončila/);
  assert.deepEqual(seasonHistory(save(state)),seasonHistory(state));
  assert.deepEqual(state.league,old.league);
  const games=clubSeasonGames(state),view=postseasonView(state),stats=clubSeasonMetrics(games,"postseason");
  assert.equal(stats.record.played,view.played.filter(({fixture})=>[fixture.homeId,fixture.awayId].includes(state.clubId)).length);
  assert.deepEqual(clubSeasonGames(save(state)),games);
  assert.equal(seasonJourney(state,games).postseason.status,view.champion===state.clubId?"Majster ligy":view.runnerUp===state.clubId?"Finalista ligy":view.third===state.clubId?"3. miesto":"Sezóna ukončená");
});
