import { careerRosterCatalog, careerPlayerName } from "../players/generation";
import { instanceOnDay } from "../players/contract-history";
import { prepareAI, type OpponentScout } from "../ai-manager";
import type { CampaignCareer } from "../career-state";
import { matchNet, settleAI } from "../game-world";
import { currentProfile } from "../players/instances";
import { applyMatchDevelopment } from "../players/training";
import type { Player } from "../players/types";
import { emptyTactics } from "../tactics";
import { matchTeam, type TeamInput } from "../simulation/team";
import { WELLBEING } from "../../data/player-wellbeing";
import { afterMatch } from "../players/wellbeing";
import { resolveFixture, reverseAdministrative } from "../simulation/fixture-result";
import { engineVersionFor } from "../simulation/engine-version";
import { type PlayoffFixture, postseasonDayId, postseasonView } from "./postseason";
import { matchReadiness } from "../simulation/campaign";
import { firstRounds, leagueFixtures, leagueStandings, type LeagueFixture } from "./league-rules";
import { eventKinds, leagueScores, line, nextLeagueRound, type LeagueGame, type ReplayEvent } from "./league-state";

function scout(team: TeamInput, catalog: Player[]): OpponentScout {
  const members = team.contracts.filter(c => team.confirmedMatchday.includes(c.playerId)).flatMap(c => {
    const source = catalog.find(player => player.id === c.playerId);
    return source ? [currentProfile(source, c.instance)] : [];
  });
  const mean = (metric: (p: Player) => number) => members.length ? members.reduce((sum, p) => sum + metric(p), 0) / members.length : 60;
  return { shootingGap: mean(p => p.attributes.threePointShooting.value - p.attributes.twoPointShooting.value),
    attack: mean(p => (p.attributes.ballHandling.value + p.attributes.passing.value) / 2),
    defense: mean(p => p.attributes.perimeterDefense.value), overall: mean(p => p.overallRating) };
}

export function playLeagueRound(career: CampaignCareer, expected: string, catalog: Player[]) {
  const league = career.league, world = career.world;
  const fixtures = nextLeagueRound(career);
  if (!league || !world || !fixtures.length || fixtures[0].day !== career.calendar.day)
    throw new Error("Ligové kolo sa dnes nehrá.");
  const userFixture = fixtures.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
  if ((userFixture?.id ?? byeId(league.competitionId, league.nextRound)) !== expected) throw new Error("Ligové kolo sa už zmenilo.");
  const { state, rows } = playBatch(career, fixtures, catalog);
  const updated = { ...league, nextRound: league.nextRound + 1, games: [...league.games, ...rows] };
  if (league.nextRound === firstRounds) {
    updated.finalSeeds = leagueStandings(leagueScores(career, updated), career.standingsSeed ?? career.careerId).map(row => row.clubId);
  }
  return { ...state, league: updated };
}

export function playPostseasonDay(career: CampaignCareer, expected: string, catalog: Player[]) {
  const view = postseasonView(career);
  const fixtures = view?.pending ?? [];
  if (!career.postseason || !fixtures.length || fixtures[0].day !== career.calendar.day)
    throw new Error("Dnes nie je termín vyraďovacích zápasov.");
  const own = fixtures.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
  if ((own?.id ?? postseasonDayId(fixtures[0])) !== expected) throw new Error("Termín sa už zmenil.");
  const { state, rows } = playBatch(career, fixtures, catalog, fixture => {
    const series = view!.series.find(row => row.id === (fixture as PlayoffFixture).seriesId)!;
    return series.wins[0] === series.wins[1] ? undefined : series.teams[series.wins[0] < series.wins[1] ? 0 : 1];
  });
  return { ...state, postseason: { ...career.postseason, games: [...career.postseason.games, ...rows] } };
}

type Fixture = Pick<LeagueFixture,"id"|"day"|"round"|"homeId"|"awayId">;
function playBatch(career: CampaignCareer, fixtures: Fixture[], catalog: Player[], trailing?: (fixture: Fixture) => string | undefined) {
  const league = career.league!, world = career.world!;
  if (league.engineVersion !== engineVersionFor(career)) throw new Error("Verzia ligového zápasového enginu nie je dostupná.");
  const userFixture = fixtures.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
  const ready = userFixture ? matchReadiness(career, catalog) : null;
  if (ready && !ready.valid) throw new Error(ready.errors.join(" "));
  const teams = new Map(world.clubs.map(team => [team.clubId, team]));
  const user = { ...career, tactics: career.tactics!, teamEnergy: career.calendar.teamEnergy };
  let contracts = career.contracts, teamEnergy = career.calendar.teamEnergy, income = 0;
  const rows: LeagueGame[] = [];
  for (const fixture of fixtures) {
    const home = teams.get(fixture.homeId), away = teams.get(fixture.awayId);
    const homeTeam = home ?? user!, awayTeam = away ?? user!;
    const preparedHome = home && prepareAI(home, fixture.day, { ...scout(awayTeam, away ? careerRosterCatalog(away) : catalog), trailing: trailing?.(fixture) === home.clubId });
    const preparedAway = away && prepareAI(away, fixture.day, { ...scout(homeTeam, home ? careerRosterCatalog(home) : catalog), trailing: trailing?.(fixture) === away.clubId });
    const host = (home ? !!preparedHome?.confirmedMatchday.length : !ready?.injuryDefault) ? matchTeam(preparedHome ?? homeTeam, home ? careerRosterCatalog(home) : catalog, true) : null;
    const guest = (away ? !!preparedAway?.confirmedMatchday.length : !ready?.injuryDefault) ? matchTeam(preparedAway ?? awayTeam, away ? careerRosterCatalog(away) : catalog, false) : null;
    const isUser = fixture === userFixture, userHome = fixture.homeId === career.clubId;
    // Keep own/opponent perspective for the existing match center and playback controls.
    const flip = isUser && !userHome;
    const first = flip ? guest : host, second = flip ? host : guest;
    const result = resolveFixture(first, second, `${career.careerId}:${fixture.id}:${league.engineVersion}`);
    const ownRows = result.players, otherRows = result.opponentPlayers ?? [];
    const homeRows = flip ? otherRows : ownRows, awayRows = flip ? ownRows : otherRows;
    const homeScore = flip ? result.opponentScore : result.ownScore, awayScore = flip ? result.ownScore : result.opponentScore;
    const homeWin = homeScore > awayScore;
    const administrative = result.administrative && (flip ? reverseAdministrative(result.administrative) : result.administrative);
    rows.push({ id: fixture.id, homeScore, awayScore, duration: result.duration, wellbeingVersion: WELLBEING.version,
      ...(administrative ? { administrative } : {}), home: homeRows.map(line), away: awayRows.map(line),
      ...(isUser && !administrative ? { replay: {
        events: result.events!.map(event => [event.period, event.elapsedSeconds, event.side === "own" ? 0 : 1,
          eventKinds.indexOf(event.kind), event.points, (event.side === "own" ? ownRows : otherRows).findIndex(p => p.playerId === event.playerId)] as ReplayEvent),
        ownSettings: first!.settings, opponentSettings: second!.settings, teamEnergyBefore: teamEnergy, teamEnergyAfter: first!.teamAfter(result.duration),
      } } : {}) });
    if (preparedHome) teams.set(preparedHome.clubId, settleAI(preparedHome, homeRows, administrative ? preparedHome.teamEnergy : host!.teamAfter(result.duration),
      homeWin, true, fixture.day, fixture.id, !!administrative));
    if (preparedAway) teams.set(preparedAway.clubId, settleAI(preparedAway, awayRows, administrative ? preparedAway.teamEnergy : guest!.teamAfter(result.duration),
      !homeWin, false, fixture.day, fixture.id, !!administrative));
    if (isUser) {
      contracts = applyMatchDevelopment(contracts, ownRows, fixture.day);
      contracts = afterMatch({ ...career, contracts }, ownRows, fixture.day, fixture.id, userHome ? homeWin : !homeWin, !!administrative);
      if (!administrative) teamEnergy = first!.teamAfter(result.duration);
      income = matchNet(userHome ? homeWin : !homeWin, userHome);
    }
  }
  return { rows, state: { ...career, revision: career.revision + 1, contracts, budgetEur: career.budgetEur + income,
    calendar: { ...career.calendar, teamEnergy }, world: { ...world, clubs: [...teams.values()] } } };
}
export function byeId(competition: string, round: number) { return `${competition}:bye:${round}`; }

export function leagueMatchReports(career: CampaignCareer) {
  const league = career.league;
  if (!league) return [];
  const regular = leagueFixtures(career.season, league.startDay, league.finalSeeds).slice(0, league.games.length)
    .map((fixture,index) => ({ fixture, game: league.games[index] }));
  return [...regular, ...(postseasonView(career)?.played ?? [])].flatMap(({fixture,game}) => {
    const report = leagueMatchReport(career, fixture, game);
    return report ? [{ ...report, day: fixture.day }] : [];
  });
}

export function leagueMatchReport(career: CampaignCareer, fixture: Fixture, game: LeagueGame, historicalNames?: Record<string, string>) {
  const replay = game.replay;
  const home = fixture.homeId === career.clubId;
  if (!home && fixture.awayId !== career.clubId) return null;
  const opponentClubId = home ? fixture.awayId : fixture.homeId;
  const wellbeing = game.wellbeingVersion ? { wellbeingVersion: game.wellbeingVersion } : {};
  if (game.administrative) return {
    ...wellbeing, fixtureId: fixture.id, opponentClubId, home, round: fixture.round, playedAt: fixture.day * 86400000,
    availableAt: fixture.day * 86400000 + 1, engineVersion: career.league!.engineVersion, catalogVersion: career.catalogVersion,
    duration: 0, ownScore: home ? game.homeScore : game.awayScore, opponentScore: home ? game.awayScore : game.homeScore,
    administrative: home ? game.administrative : reverseAdministrative(game.administrative), periods: [], players: [], opponentPlayers: [],
    settings: emptyTactics().settings, opponentSettings: emptyTactics().settings, teamEnergyBefore: 0, teamEnergyAfter: 0,
  };
  if (!replay) return null;
  const rows = (items: LeagueGame["home"], clubId: string) => items.map(item => {
    const [playerId, plannedMinutes, points, assists, rebounds, steals, blocks, turnovers,
      twoMade,twoAttempted,threeMade,threeAttempted,freeMade,freeAttempted,energyBefore,energyAfter] = item;
    const instanceId = instanceOnDay(career, clubId, playerId, fixture.day);
    return { playerId, instanceId,
      fullName: historicalNames?.[instanceId] ?? careerPlayerName(career,playerId),
      plannedMinutes, minutes: plannedMinutes * game.duration / 40,
      points, assists, rebounds, steals, blocks, turnovers, twoMade,twoAttempted,threeMade,threeAttempted,freeMade,freeAttempted,energyBefore,energyAfter };
  });
  const players = rows(home ? game.home : game.away, career.clubId);
  const opponentPlayers = rows(home ? game.away : game.home, opponentClubId);
  let ownScore = 0, opponentScore = 0;
  const periods = Array.from({ length: 4 + (game.duration - 40) / 5 }, (_, i) =>
    ({ label: i < 4 ? `${i + 1}. štvrtina` : `P${i - 3}`, own: 0, opponent: 0 }));
  const events = replay.events.map(([period, elapsedSeconds, side, kind, points, actor]) => {
    if (side === 0) { ownScore += points; periods[period].own += points; }
    else { opponentScore += points; periods[period].opponent += points; }
    const row = (side === 0 ? players : opponentPlayers)[actor];
    return { period, elapsedSeconds, side: side === 0 ? "own" as const : "opponent" as const,
      kind: eventKinds[kind], points, ownScore, opponentScore, playerId: row.playerId, instanceId: row.instanceId };
  });
  return { ...wellbeing, fixtureId: fixture.id, opponentClubId, home, round: fixture.round, playedAt: fixture.day * 86400000,
    availableAt: fixture.day * 86400000 + 1, engineVersion: career.league!.engineVersion,
    catalogVersion: career.catalogVersion, duration: game.duration, ownScore, opponentScore, events, periods, players, opponentPlayers,
    settings: replay.ownSettings, opponentSettings: replay.opponentSettings, teamEnergyBefore: replay.teamEnergyBefore,
    teamEnergyAfter: replay.teamEnergyAfter };
}
