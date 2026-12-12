import { graduateAI } from "./ai-graduation";
import { aiAcademyDay } from "./ai-academy";
import { scoutDay } from "./ai-scouting";
import { careerCatalog } from "./players/generation";
import { expireStaff } from "./coaching-staff";
import { payClub } from "./payroll";
import { hireAIStaff } from "./ai-coaching";
import { clubs } from "../data/clubs";
import { CLUB_ECONOMY } from "../data/club-economy";
import type { CampaignCareer } from "./career-state";
import { createAI, prepareAI, type AIClub } from "./ai-manager";
import { preseasonSchedule } from "./competition/preseason";
import { MAX_ENERGY } from "./game-calendar";
import { recoveryRates } from "./simulation/energy";
import { resolveFixture, type Administrative } from "./simulation/fixture-result";
import { afterMatch, recoverPlayers } from "./players/wellbeing";
import { unavailable } from "./players/wellbeing-state";
import { WELLBEING } from "../data/player-wellbeing";
import { MATCH_ENGINE_VERSION } from "./simulation/engine";
import { aiTrainingPlan } from "./players/ai-training";
import { applyMatchDevelopment, trainContracts } from "./players/training";
import { matchTeam } from "./simulation/team";
import type { MatchPlayer } from "./simulation/types";

export type AILeagueResult = {
  id: string;
  homeScore: number;
  awayScore: number;
  duration: number;
  administrative?: Administrative;
  wellbeingVersion?: 1;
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

export function createWorld(career: Pick<CampaignCareer, "careerId" | "clubId" | "season" | "calendar" | "simulation" | "economyRules">): GameWorld {
  return { version: 1, startsAfterRound: career.simulation?.results.length ?? 0, games: [],
    clubs: clubs.filter(club => club.id !== career.clubId).map((club, index) =>
      createAI(career.careerId, club.id, career.season, index, career.calendar.day, career.economyRules)) };
}

export function runWorldDay(world: GameWorld, day: number, playing: ReadonlySet<string>): GameWorld {
  return { ...world, clubs: world.clubs.map(team => {
    const club = aiAcademyDay(hireAIStaff(scoutDay(expireStaff(payClub(team, day), day),day), day),day);
    const recovery = recoveryRates(club, playing.has(club.clubId));
    const contracts = recoverPlayers(club, day, recovery.player);
    const trained = trainContracts({ ...club, contracts }, day, playing.has(club.clubId), aiTrainingPlan(club, day));
    return prepareAI(graduateAI({ ...club, teamEnergy: Math.min(MAX_ENERGY, club.teamEnergy + recovery.team), contracts: trained }, day), day);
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

export function settleAI(club: AIClub, rows: MatchPlayer[], energy: number, won: boolean, home: boolean, day: number,
  fixtureId: string, administrative: boolean) {
  const fitness = applyMatchDevelopment(club.contracts, rows, day);
  const updated = { ...club, contracts: afterMatch({ ...club, contracts: fitness }, rows, day, fixtureId, won, administrative),
    teamEnergy: energy, budgetEur: club.budgetEur + matchNet(won, home) };
  const selected = new Set(updated.confirmedMatchday);
  return updated.contracts.some(contract => unavailable(contract) && selected.has(contract.playerId))
    ? prepareAI(updated, day) : updated;
}

export function playBackgroundGames(career: CampaignCareer, world: GameWorld, round: number) {
  const teams = new Map(world.clubs.map(team => [team.clubId, team]));
  const games = [...world.games];
  for (const fixture of preseasonSchedule(career.clubId, career.season)) {
    if (fixture.user || fixture.stage !== round || games.some(game => game.id === fixture.id)) continue;
    const home = prepareAI(teams.get(fixture.homeId)!, career.calendar.day);
    const away = prepareAI(teams.get(fixture.awayId)!, career.calendar.day);
    // A legacy scheduling stage can contain the bye round as well. Re-evaluate the rotation after any earlier match.
    const host = home.confirmedMatchday.length ? matchTeam(home, careerCatalog(home), true) : null;
    const guest = away.confirmedMatchday.length ? matchTeam(away, careerCatalog(away), false) : null;
    const result = resolveFixture(host, guest, `${career.careerId}:${fixture.id}:${MATCH_ENGINE_VERSION}`);
    const own = result.players, opponent = result.opponentPlayers ?? [];
    const won = result.ownScore > result.opponentScore;
    const administrative = !!result.administrative;
    teams.set(home.clubId, settleAI(home, own, administrative ? home.teamEnergy : host!.teamAfter(result.duration), won, true, career.calendar.day, fixture.id, administrative));
    teams.set(away.clubId, settleAI(away, opponent, administrative ? away.teamEnergy : guest!.teamAfter(result.duration), !won, false, career.calendar.day, fixture.id, administrative));
    games.push({ id: fixture.id, homeScore: result.ownScore, awayScore: result.opponentScore,
      duration: result.duration, wellbeingVersion: WELLBEING.version, ...(result.administrative ? { administrative: result.administrative } : {}),
      homePlayers: own.map(compactLine), awayPlayers: opponent.map(compactLine) });
  }
  return { ...world, clubs: Array.from(teams.values()), games };
}
