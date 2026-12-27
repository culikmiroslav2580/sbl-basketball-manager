import assert from "node:assert/strict";
import test from "node:test";
import { load, playLeague, preparedCareer, preseason } from "../scripts/audit-league-season.mjs";

const { leagueClubIds, leagueStandings, leagueFixtures, qualification } = load("../src/lib/competition/league-rules.ts");
const { enterLeague, leagueScores, nextLeagueRound, seasonPhase } = load("../src/lib/competition/league-state.ts");
const { advanceGameTime, processGameDay } = load("../src/lib/daily-events.ts");
const { playNextMatch } = load("../src/lib/simulation/campaign.ts");
const { calendarDay } = load("../src/lib/game-calendar.ts");
const { matchNet } = load("../src/lib/game-world.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { parseCampaign } = load("../src/lib/career-state.ts");
const { leaderboard, playerStatistics } = load("../src/lib/competition/statistics.ts");
const { careerNextAction } = load("../src/lib/career-next-action.ts");
const { matchPreview } = load("../src/lib/match-preview.ts");
const { clubSeasonGames, clubSeasonMetrics, seasonJourney } = load("../src/lib/competition/club-season-analytics.ts");
const { byeId } = load("../src/lib/competition/league-play.ts");
const [a,b,c,d] = leagueClubIds;
const season = "2026/27";
const saved = career => parseCampaign(JSON.stringify(career));

let completedPreseason;
function prepared() {
  completedPreseason ??= preseason(preparedCareer(a, "league-regressions"));
  return completedPreseason;
}

test("league schedule pairs every club three times and balances home, away and byes", () => {
  const seeds = [...leagueClubIds].reverse();
  const start = 21000;
  const fixtures = leagueFixtures(season, start, seeds);
  assert.deepEqual(fixtures, leagueFixtures(season, start, seeds));
  assert.deepEqual(leagueFixtures(season, start), fixtures.slice(0, 110));
  assert.notDeepEqual(fixtures.slice(110), leagueFixtures(season, start, leagueClubIds).slice(110));
  assert.equal(new Set(fixtures.map(fixture => fixture.id)).size, 165);
  for (const id of leagueClubIds) {
    const home = fixtures.filter(fixture => fixture.homeId === id);
    const away = fixtures.filter(fixture => fixture.awayId === id);
    assert.equal(home.length, 15);
    assert.equal(away.length, 15);
    assert.equal(new Set([...home,...away].map(fixture => fixture.day)).size, 30);
    for (const other of leagueClubIds.filter(club => club !== id)) {
      assert.equal(home.filter(fixture => fixture.awayId === other && fixture.stage === "first").length, 1);
      assert.equal(away.filter(fixture => fixture.homeId === other && fixture.stage === "first").length, 1);
      assert.equal([...home,...away].filter(fixture => fixture.stage === "final" && [fixture.homeId,fixture.awayId].includes(other)).length, 1);
    }
  }
  for (let round = 1; round <= 33; round++) {
    const games = fixtures.filter(fixture => fixture.round === round);
    assert.equal(games.length, 5);
    assert.ok(games.every(fixture => fixture.day === start + (round - 1) * 3));
  }
});

test("FIBA mini-table decides a three-club tie and reapplies head-to-head to a subgroup", () => {
  const make = tuples => tuples.map(([homeId,awayId,homeScore,awayScore]) => ({homeId,awayId,homeScore,awayScore}));
  const first = make([[a,b,100,55],[a,c,100,85],[b,c,90,85],[b,d,75,80],[a,d,120,75],[c,d,65,55]]);
  assert.deepEqual(leagueStandings(first,"test").slice(0,4).map(row => row.clubId), [a,c,b,d]);
  const second = make([[a,b,80,70],[b,c,110,100],[c,a,100,80],[a,d,80,70],[b,d,70,100],[c,d,75,100],[b,d,81,73],[c,d,82,73]]);
  assert.deepEqual(leagueStandings(second,"test").filter(row => [a,b,c].includes(row.clubId)).map(row => row.clubId), [b,c,a]);
  // All three have one win. A and B have an identical mini-table difference of +5.
  const subgroup = make([[a,b,90,75],[b,c,95,75],[c,a,90,80]]);
  assert.deepEqual(leagueStandings(subgroup,"test").slice(0,3).map(row => row.clubId), [a,b,c]);
  assert.deepEqual([6,7,10,11].map(qualification), ["playoffs-ready","play-in-ready","play-in-ready","completed"]);
});

test("promotion from old completed preparation is additive and the prize cannot be claimed again", () => {
  const old = prepared();
  assert.deepEqual(saved(old), old);
  assert.equal(careerNextAction(old).kind, "league");
  assert.equal(careerNextAction({...old,economy:undefined}).kind,"prize");
  assert.throws(() => enterLeague(preparedCareer(a,"unfinished")), /dokončení prípravy/);
  assert.throws(() => enterLeague({ ...old, economy: undefined }), /odmenu/);
  const entered = enterLeague(old);
  assert.deepEqual(saved(entered), entered);
  const { league, revision, ...rest } = entered;
  assert.deepEqual(rest, Object.fromEntries(Object.entries(old).filter(([key]) => key !== "revision")));
  assert.equal(revision, old.revision + 1);
  assert.equal(league.startDay, old.calendar.day + 3);
  assert.equal(seasonPhase(entered), "first");
  assert.deepEqual(leagueScores(entered), []);
  assert.throws(() => enterLeague(entered), /dokončení prípravy/);
});

test("complete league persists independent results with virtual recovery and immutable prep history", () => {
  let career = enterLeague(prepared());
  const bye = advanceGameTime(career, "event");
  assert.equal(calendarDay(bye, bye.calendar.day).bye, 1);
  assert.equal(careerNextAction(bye).kind,"bye");
  assert.equal(careerNextAction(bye).command.fixtureId,byeId(bye.league.competitionId,1));
  assert.equal(processGameDay(bye, bye.calendar.day), bye);
  assert.ok(bye.calendar.teamEnergy >= career.calendar.teamEnergy);
  assert.throws(() => advanceGameTime(bye, "day"), /povinný zápas/);
  const id = byeId(career.league.competitionId, 1);
  career = playNextMatch(bye, id, playerCatalog);
  assert.equal(career.budgetEur, bye.budgetEur);
  assert.deepEqual(career.contracts, bye.contracts);
  assert.throws(() => playNextMatch(career, id, playerCatalog), /dnes nehrá/);
  for (let round = 2; round <= 33; round++) {
    const before = career;
    career = playLeague(career);
    const result = leagueScores(career).find(game => game.round === round && [game.homeId,game.awayId].includes(a));
    const home = result?.homeId === a;
    const won = home ? result.homeScore > result.awayScore : result?.awayScore > result?.homeScore;
    assert.equal(career.budgetEur, before.budgetEur + (result ? matchNet(won, home) : 0));
    if (round === 22) {
      assert.equal(seasonPhase(career), "final");
      assert.equal(nextLeagueRound(career)[0].round, 23);
      assert.deepEqual(career.league.finalSeeds, leagueStandings(leagueScores(career), career.careerId).map(row => row.clubId));
      assert.equal(saved({ ...career, league: {...career.league, finalSeeds: [...career.league.finalSeeds].reverse()} }), null);
      assert.deepEqual(saved(career), career);
    }
  }
  assert.equal(careerNextAction(career).kind,"postseason");
  const preview=matchPreview(career,b);
  assert.equal(preview.own.played,30);
  assert.equal(preview.opponent.played,30);
  assert.equal(preview.headToHead.length,3);
  assert.equal(preview.own.rank,leagueStandings(leagueScores(career),career.careerId).find(row=>row.clubId===a).rank);
  assert.ok(["playoffs-ready","play-in-ready","completed"].includes(seasonPhase(career)));
  assert.deepEqual(saved(career), career);
  assert.deepEqual(career.economy, prepared().economy);
  assert.deepEqual(career.simulation, prepared().simulation);
  assert.equal(career.league.games.filter(game => game.replay).length, 30);
  const corrupted = structuredClone(career);
  corrupted.league.games[0].id = corrupted.league.games[1].id;
  assert.equal(saved(corrupted), null);
  const corruptEvent = structuredClone(career);
  corruptEvent.league.games.find(game => game.replay).replay.events[0][5] = 100;
  assert.equal(saved(corruptEvent), null);
  const games=clubSeasonGames(career),stats=clubSeasonMetrics(games,"league"),journey=seasonJourney(career,games);
  assert.equal(games.length,50);
  assert.equal(stats.record.played,30);
  assert.equal(stats.home.played,15);assert.equal(stats.away.played,15);
  assert.equal(journey.regularRank,preview.own.rank);assert.equal(journey.regularComplete,true);
  assert.equal(journey.preparation.played,20);assert.equal(stats.form.length,10);
  assert.deepEqual(clubSeasonGames(saved(career)),games);
  const league = playerStatistics(career,"league");
  const overall = playerStatistics(career,"all");
  assert.equal(new Set(league.map(row => row.id)).size, league.length);
  const common = league.find(row => league.some(other => other.playerId === row.playerId && other.clubId !== row.clubId));
  assert.ok(common);
  assert.equal(common.games, 30);
  assert.ok(overall.find(row => row.id === common.id).games > common.games);
  assert.deepEqual(leaderboard([{ ...common, games: 14 }], "points", new Map([[common.clubId, 30]])), []);
});
