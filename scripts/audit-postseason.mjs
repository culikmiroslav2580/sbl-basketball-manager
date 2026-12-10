import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { load, playLeague, preparedCareer, preseason, repairInjuryLineup } from "./audit-league-season.mjs";
const { leagueClubIds } = load("../src/lib/competition/league-rules.ts");
const { enterLeague } = load("../src/lib/competition/league-state.ts");
const { enterPostseason, postseasonView, postseasonDayId, eliminated } = load("../src/lib/competition/postseason.ts");
const { finishPostseason } = load("../src/lib/competition/postseason-actions.ts");
const { advanceGameTime } = load("../src/lib/daily-events.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { seasonHistory } = load("../src/lib/competition/season-history.ts");
const { competitionIncome } = load("../src/lib/competition/league-validation.ts");
const { playerStatistics } = load("../src/lib/competition/statistics.ts");

export function finishedLeague(club,seed) {
  let career = enterLeague(preseason(preparedCareer(club,seed)));
  for (let round=0; round<33; round++) career = playLeague(career);
  return career;
}
export function playoffDay(career) {
  const fixtures = postseasonView(career).pending;
  const own = fixtures.find(f => [f.homeId,f.awayId].includes(career.clubId));
  if (career.calendar.day < fixtures[0].day) career = advanceGameTime(career,"event");
  return playNextMatch(repairInjuryLineup(career),own?.id ?? postseasonDayId(fixtures[0]),playerCatalog);
}
function audit(count) {
  const sizes = {}, series = {}, types = {}, outcomes = new Set();
  let total=0, home=0, points=0, net=0, aiContinued=0, times=0;
  const size = (label,state) => {
    const raw = JSON.stringify(state), bytes = Buffer.byteLength(raw);
    assert.deepEqual(parseCampaign(raw),state);
    const bucket = sizes[label] ??= {sum:0,max:0};
    bucket.sum += bytes;
    bucket.max = Math.max(bytes,bucket.max);
  };
  for (let i=0;i<count;i++) {
    const club = leagueClubIds[i%11];
    const old = finishedLeague(club,`sbl-playoffs-4.1:${i}`);
    size("regular",old);
    const start = performance.now();
    let state = enterPostseason(old), previousStage;
    assert.deepEqual(state.world,old.world);
    assert.deepEqual(state.contracts,old.contracts);
    while (!postseasonView(state).champion) {
      const current = postseasonView(state);
      if (current.pending[0].stage !== previousStage) {
        if (previousStage) size(previousStage,state);
        previousStage = current.pending[0].stage;
      }
      const next = playoffDay(state);
      if (eliminated(current,club) && (i%10===0 || current.rank.get(club)===11)) {
        const finished = finishPostseason(state);
        assert.equal(finished.revision,state.revision+1);
        assert.ok(postseasonView(finished).champion);
        assert.equal(finished.budgetEur,state.budgetEur);
        aiContinued++;
      }
      state = next;
    }
    times += performance.now()-start;
    size("final",state);
    const view = postseasonView(state), record = seasonHistory(state);
    assert.deepEqual(state.league,old.league);
    assert.equal(record.champion,view.series.at(-1).winner);
    assert.equal(new Set(record.awards.map(a=>a.id)).size,5);
    assert.deepEqual(seasonHistory(parseCampaign(JSON.stringify(state))),record);
    const [upper,lower,last,...rounds] = view.series;
    const quarter = rounds.slice(0,4);
    assert.deepEqual(quarter.map(s=>s.teams.map(t=>view.rank.get(t))),[[1,view.rank.get(last.winner)],[4,5],[2,view.rank.get(upper.winner)],[3,6]]);
    outcomes.add([upper,lower,last].map(s=>s.teams.indexOf(s.winner)).join(""));
    assert.equal(new Set(view.played.map(p=>p.fixture.id)).size,view.played.length);
    const appearances = new Set();
    for (const {fixture,game} of view.played) {
      for (const id of [fixture.homeId,fixture.awayId]) {
        const key = fixture.day+":"+id;
        assert.ok(!appearances.has(key)); appearances.add(key);
      }
      total++; home += Number(game.homeScore>game.awayScore); points += game.homeScore+game.awayScore;
    }
    for (const row of view.series) {
      const bucket = series[row.stage] ??= {series:0,games:0,upsets:0};
      bucket.series++; bucket.games+=row.games.length; bucket.upsets+=Number(row.winner===row.teams[1]);
      assert.equal(Math.max(...row.wins),row.target);
      assert.equal(row.games.length,row.wins[0]+row.wins[1]);
      assert.equal(row.winner,row.games.at(-1).game.homeScore>row.games.at(-1).game.awayScore ? row.games.at(-1).fixture.homeId : row.games.at(-1).fixture.awayId);
    }
    for (const team of state.world.clubs) {
      const bucket = types[team.manager.archetype] ??= {seasons:0,titles:0,finals:0};
      bucket.seasons++; bucket.titles+=Number(team.clubId===view.champion);
      bucket.finals+=Number([view.champion,view.runnerUp].includes(team.clubId));
    }
    const income = competitionIncome(view.played.map(({fixture,game})=>({...fixture,...game})));
    for (const team of state.world.clubs) assert.equal(team.budgetEur, old.world.clubs.find(t=>t.clubId===team.clubId).budgetEur+(income.get(team.clubId) ?? 0));
    assert.equal(state.budgetEur,old.budgetEur+(income.get(club) ?? 0));
    net += income.get(club) ?? 0;
    const rows = [...playerStatistics(state,"play-in"),...playerStatistics(state,"playoffs")];
    assert.equal(rows.reduce((sum,row)=>sum+row.points,0),view.played.reduce((sum,{game})=>sum+game.homeScore+game.awayScore,0));
    assert.ok(rows.every(row=>JSON.parse(row.id)[1]===row.clubId));
  }
  return {count,total,homeRate:home/total,points:points/(2*total),meanUserNet:net/count,meanPostseasonMs:times/count,aiContinued,
    outcomes:[...outcomes].sort(),series,types,sizes:Object.fromEntries(Object.entries(sizes).map(([k,v])=>[k,{mean:Math.round(v.sum/count),max:v.max}]))};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(audit(Number(process.argv[2] ?? 110)),null,2));
