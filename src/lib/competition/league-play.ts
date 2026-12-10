import { playerCatalog } from "../../data/players/catalog";
import { prepareAI, type OpponentScout } from "../ai-manager";
import type { CampaignCareer } from "../career-state";
import { matchNet, settleAI } from "../game-world";
import { currentProfile, instanceId } from "../players/instances";
import type { Player } from "../players/types";
import { matchTeam, type TeamInput } from "../simulation/team";
import { MATCH_ENGINE_VERSION, simulateMatch } from "../simulation/engine";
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
  if (league.engineVersion !== MATCH_ENGINE_VERSION) throw new Error("Verzia ligového zápasového enginu nie je dostupná.");
  const userFixture = fixtures.find(f => f.homeId === career.clubId || f.awayId === career.clubId);
  if ((userFixture?.id ?? byeId(league.competitionId, league.nextRound)) !== expected) throw new Error("Ligové kolo sa už zmenilo.");
  if (userFixture) {
    const ready = matchReadiness(career, catalog);
    if (!ready.valid) throw new Error(ready.errors.join(" "));
  }
  const teams = new Map(world.clubs.map(team => [team.clubId, team]));
  const user = career.tactics ? { ...career, tactics: career.tactics, teamEnergy: career.calendar.teamEnergy } : null;
  let contracts = career.contracts, teamEnergy = career.calendar.teamEnergy, income = 0;
  const rows: LeagueGame[] = [];
  for (const fixture of fixtures) {
    const home = teams.get(fixture.homeId), away = teams.get(fixture.awayId);
    const homeTeam = home ?? user!, awayTeam = away ?? user!;
    const preparedHome = home && prepareAI(home, fixture.day, scout(awayTeam, away ? playerCatalog : catalog));
    const preparedAway = away && prepareAI(away, fixture.day, scout(homeTeam, home ? playerCatalog : catalog));
    const host = matchTeam(preparedHome ?? homeTeam, home ? playerCatalog : catalog, true);
    const guest = matchTeam(preparedAway ?? awayTeam, away ? playerCatalog : catalog, false);
    const isUser = fixture === userFixture, userHome = fixture.homeId === career.clubId;
    // Keep own/opponent perspective for the existing match center and playback controls.
    const flip = isUser && !userHome;
    const first = flip ? guest : host, second = flip ? host : guest;
    const result = simulateMatch(first.participants, first.settings, `${career.careerId}:${fixture.id}:${league.engineVersion}`,
      first.bonuses, undefined, second);
    const ownRows = first.resultRows(result.players), otherRows = second.resultRows(result.opponentPlayers!);
    const homeRows = flip ? otherRows : ownRows, awayRows = flip ? ownRows : otherRows;
    const homeScore = flip ? result.opponentScore : result.ownScore, awayScore = flip ? result.ownScore : result.opponentScore;
    const homeWin = homeScore > awayScore;
    rows.push({ id: fixture.id, homeScore, awayScore, duration: result.duration, home: homeRows.map(line), away: awayRows.map(line),
      ...(isUser ? { replay: {
        events: result.events.map(event => [event.period, event.elapsedSeconds, event.side === "own" ? 0 : 1,
          eventKinds.indexOf(event.kind), event.points, (event.side === "own" ? ownRows : otherRows).findIndex(p => p.playerId === event.playerId)] as ReplayEvent),
        ownSettings: first.settings, opponentSettings: second.settings, teamEnergyBefore: teamEnergy, teamEnergyAfter: first.teamAfter(result.duration),
      } } : {}) });
    if (preparedHome) teams.set(preparedHome.clubId, settleAI(preparedHome, homeRows, host.teamAfter(result.duration), homeWin, true));
    if (preparedAway) teams.set(preparedAway.clubId, settleAI(preparedAway, awayRows, guest.teamAfter(result.duration), !homeWin, false));
    if (isUser) {
      const byId = new Map(ownRows.map(row => [row.playerId, row.energyAfter]));
      contracts = contracts.map(contract => ({ ...contract, fitness: byId.get(contract.playerId) ?? contract.fitness }));
      teamEnergy = first.teamAfter(result.duration);
      income = matchNet(userHome ? homeWin : !homeWin, userHome);
    }
  }
  const updated = { ...league, nextRound: league.nextRound + 1, games: [...league.games, ...rows] };
  if (league.nextRound === firstRounds) {
    updated.finalSeeds = leagueStandings(leagueScores(career, updated), career.careerId).map(row => row.clubId);
  }
  return { ...career, league: updated, revision: career.revision + 1, contracts, budgetEur: career.budgetEur + income,
    calendar: { ...career.calendar, teamEnergy }, world: { ...world, clubs: [...teams.values()] } };
}
export function byeId(competition: string, round: number) { return `${competition}:bye:${round}`; }

export function leagueMatchReports(career: CampaignCareer) {
  const league = career.league;
  if (!league) return [];
  return leagueFixtures(career.season, league.startDay, league.finalSeeds).slice(0, league.games.length).flatMap((fixture, index) => {
    const report = leagueMatchReport(career, fixture, league.games[index]);
    return report ? [{ ...report, day: fixture.day }] : [];
  });
}

export function leagueMatchReport(career: CampaignCareer, fixture: LeagueFixture, game: LeagueGame) {
  const replay = game.replay;
  if (!replay) return null;
  const home = fixture.homeId === career.clubId;
  const opponentClubId = home ? fixture.awayId : fixture.homeId;
  const rows = (items: LeagueGame["home"], clubId: string) => items.map(item => {
    const [playerId, plannedMinutes, points, assists, rebounds, steals, blocks, turnovers,
      twoMade,twoAttempted,threeMade,threeAttempted,freeMade,freeAttempted,energyBefore,energyAfter] = item;
    return { playerId, instanceId: instanceId(career.careerId, clubId, playerId),
      fullName: playerCatalog.find(player => player.id === playerId)?.fullName ?? playerId,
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
  return { fixtureId: fixture.id, opponentClubId, home, round: fixture.round, playedAt: fixture.day * 86400000,
    availableAt: fixture.day * 86400000 + 1, engineVersion: career.league!.engineVersion,
    catalogVersion: career.catalogVersion, duration: game.duration, ownScore, opponentScore, events, periods, players, opponentPlayers,
    settings: replay.ownSettings, opponentSettings: replay.opponentSettings, teamEnergyBefore: replay.teamEnergyBefore,
    teamEnergyAfter: replay.teamEnergyAfter };
}
