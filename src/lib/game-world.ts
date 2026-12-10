import { clubs } from "../data/clubs";
import { playerCatalog } from "../data/players/catalog";
import { CLUB_ECONOMY } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { createAI, prepareAI, type AIClub } from "./ai-manager";
import { preseasonSchedule } from "./competition/preseason";
import { MAX_ENERGY } from "./game-calendar";
import { recoveryRates } from "./simulation/energy";
import { simulateMatch, MATCH_ENGINE_VERSION } from "./simulation/engine";
import { aiTrainingPlan } from "./players/ai-training";
import { applyMatchDevelopment, trainContracts } from "./players/training";
import { matchTeam } from "./simulation/team";
import type { MatchPlayer } from "./simulation/types";

export type AILeagueResult = {
  id: string;
  homeScore: number;
  awayScore: number;
  duration: number;
  homePlayers: CompactLine[];
  awayPlayers: CompactLine[];
};
export type CompactLine = [string, number, number, number, number, number, number, number];
export type GameWorld = {
  version: 1;
  startsAfterRound: number;
  clubs: AIClub[];
  games: AILeagueResult[];
};

export function createWorld(career: Pick<CampaignCareer, "careerId" | "clubId" | "season" | "calendar" | "simulation">): GameWorld {
  return { version: 1, startsAfterRound: career.simulation?.results.length ?? 0, games: [],
    clubs: clubs.filter(club => club.id !== career.clubId).map((club, index) =>
      createAI(career.careerId, club.id, career.season, index, career.calendar.day)) };
}

export function runWorldDay(world: GameWorld, day: number, playing: ReadonlySet<string>): GameWorld {
  return { ...world, clubs: world.clubs.map(club => {
    const recovery = recoveryRates(club);
    const contracts = club.contracts.map(c => ({ ...c, fitness: Math.min(MAX_ENERGY, c.fitness + recovery.player) }));
    const trained = trainContracts({ ...club, contracts }, day, playing.has(club.clubId), aiTrainingPlan(club));
    return prepareAI({ ...club, teamEnergy: Math.min(MAX_ENERGY, club.teamEnergy + recovery.team), contracts: trained }, day);
  }) };
}

export const compactLine = (row: MatchPlayer): CompactLine =>
  [row.playerId, row.minutes, row.points, row.assists, row.rebounds, row.steals, row.blocks, row.turnovers];

/** Histories are a projection of authoritative match rows, so totals cannot drift from results. */
export function aiPlayerHistory(career: CampaignCareer, clubId: string, playerId: string) {
  const fixtures = new Map(preseasonSchedule(career.clubId, career.season).map(game => [game.id, game]));
  const background = (career.world?.games ?? []).flatMap(game => {
    const fixture = fixtures.get(game.id)!;
    const rows = fixture.homeId === clubId ? game.homePlayers : fixture.awayId === clubId ? game.awayPlayers : [];
    const line = rows.find(row => row[0] === playerId);
    return line ? [{ fixtureId: game.id, round: fixture.stage, line }] : [];
  });
  const againstUser = (career.simulation?.results ?? []).flatMap(game => {
    const row = game.opponentClubId === clubId && game.opponentPlayers?.find(row => row.playerId === playerId);
    return row ? [{ fixtureId: game.fixtureId, round: game.round, line: compactLine(row) }] : [];
  });
  return [...background, ...againstUser].sort((a, b) => a.round - b.round || a.fixtureId.localeCompare(b.fixtureId));
}

export function matchNet(won: boolean, home: boolean) {
  return CLUB_ECONOMY.appearanceEUR + (won ? CLUB_ECONOMY.winEUR : CLUB_ECONOMY.lossEUR)
    - (home ? CLUB_ECONOMY.homeCostEUR : CLUB_ECONOMY.awayCostEUR);
}

export function settleAI(club: AIClub, rows: MatchPlayer[], energy: number, won: boolean, home: boolean, day: number) {
  return { ...club, contracts: applyMatchDevelopment(club.contracts, rows, day), teamEnergy: energy,
    budgetEur: club.budgetEur + matchNet(won, home) };
}

export function playBackgroundGames(career: CampaignCareer, world: GameWorld, round: number) {
  const teams = new Map(world.clubs.map(team => [team.clubId, team]));
  const games = [...world.games];
  for (const fixture of preseasonSchedule(career.clubId, career.season)) {
    if (fixture.user || fixture.stage !== round || games.some(game => game.id === fixture.id)) continue;
    const home = prepareAI(teams.get(fixture.homeId)!, career.calendar.day);
    const away = prepareAI(teams.get(fixture.awayId)!, career.calendar.day);
    // A legacy scheduling stage can contain the bye round as well. Re-evaluate the rotation after any earlier match.
    const host = matchTeam(home, playerCatalog, true);
    const guest = matchTeam(away, playerCatalog, false);
    const result = simulateMatch(host.participants, host.settings, `${career.careerId}:${fixture.id}:${MATCH_ENGINE_VERSION}`, host.bonuses, undefined, guest);
    const own = host.resultRows(result.players), opponent = guest.resultRows(result.opponentPlayers!);
    const won = result.ownScore > result.opponentScore;
    teams.set(home.clubId, settleAI(home, own, host.teamAfter(result.duration), won, true, career.calendar.day));
    teams.set(away.clubId, settleAI(away, opponent, guest.teamAfter(result.duration), !won, false, career.calendar.day));
    games.push({ id: fixture.id, homeScore: result.ownScore, awayScore: result.opponentScore,
      duration: result.duration, homePlayers: own.map(compactLine), awayPlayers: opponent.map(compactLine) });
  }
  return { ...world, clubs: Array.from(teams.values()), games };
}
