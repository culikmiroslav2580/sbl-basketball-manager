import { processMarketRound, recalculateMarketCatalog } from "../players/market-rounds";
import { settleNewMatch } from "../club-economy";
import { playerCatalog } from "../../data/players/catalog";
import { prepareAI } from "../ai-manager";
import { playBackgroundGames, settleAI } from "../game-world";
import { preseasonCompetition } from "../competition/preseason";
import { CLUB_ECONOMY } from "../../data/club-economy";
import { playLeagueRound, playPostseasonDay } from "../competition/league-play";
import { matchTeam } from "./team";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import { validateTactics } from "../tactics";
import { energySnapshot } from "./energy";
import { gameActionTime, gameDateLabel, nextScheduledMatch } from "../game-calendar";
import { MATCH_ENGINE_VERSION, simulateMatch } from "./engine";

export function matchReadiness(career: CampaignCareer, catalog: Player[]) {
  const energy = energySnapshot(career);
  const next = nextScheduledMatch(career);
  const errors: string[] = [];
  if (!next) errors.push(career.league ? "V tomto kole nemáš naplánovaný zápas." : "Prípravná séria je dokončená. Odohrané zápasy sa nedajú opakovať.");
  if (next && next.day !== career.calendar.day) errors.push(`Zápas je naplánovaný na ${gameDateLabel(next.day)}. Pokračuj v kalendári.`);
  const validation = career.tactics ? validateTactics(career.tactics, career, catalog) : null;
  if (!validation) errors.push("Najprv ulož platnú taktiku a rotácie.");
  else errors.push(...validation.errors);
  return { valid: errors.length === 0, errors, energy, fixture: next, validation };
}
/** Called only inside mutateCareer's existing write lock and revision guard. */
export function playNextMatch(career: CampaignCareer, expectedFixtureId: string, catalog: Player[]): CampaignCareer {
  if (career.postseason) return playPostseasonDay(career, expectedFixtureId, catalog);
  if (career.league) return playLeagueRound(career, expectedFixtureId, catalog);
  const ready = matchReadiness(career, catalog);
  if (!ready.fixture || ready.fixture.fixtureId !== expectedFixtureId) throw new Error("Zápas už bol odohraný alebo sa zmenil. Načítaj aktuálny program.");
  if (!ready.valid || !career.tactics || !ready.validation) throw new Error(ready.errors.join(" "));
  const { day, ...fixture } = ready.fixture;
  const now = gameActionTime(career);
  const host = matchTeam({ ...career, tactics: career.tactics, teamEnergy: ready.energy.team }, catalog, fixture.home);
  const rival = career.world?.clubs.find(club => club.clubId === fixture.opponentClubId);
  const opponent = rival && prepareAI(rival, day);
  const guest = opponent && matchTeam(opponent, playerCatalog, !fixture.home);
  const simulated = simulateMatch(host.participants, host.settings, `${career.careerId}:${fixture.fixtureId}:${MATCH_ENGINE_VERSION}`, host.bonuses, undefined, guest);
  const teamEnergyAfter = host.teamAfter(simulated.duration);
  const players = host.resultRows(simulated.players);
  const opponentPlayers = guest?.resultRows(simulated.opponentPlayers!);
  const result = {
    ...fixture, ...simulated, players, ...(guest ? { opponentPlayers, opponentSettings: guest.settings } : {}), settings: { ...career.tactics.settings },
    playedAt: now, availableAt: now + 1,
    engineVersion: MATCH_ENGINE_VERSION, catalogVersion: host.participants[0].player.catalogVersion,
    teamEnergyBefore: ready.energy.team, teamEnergyAfter,
  };
  let world = career.world;
  if (world && opponent && guest && opponentPlayers) {
    const played = settleAI(opponent, opponentPlayers, guest.teamAfter(simulated.duration), result.opponentScore > result.ownScore, !fixture.home);
    world = playBackgroundGames(career, { ...world, clubs: world.clubs.map(club => club.clubId === played.clubId ? played : club) }, fixture.round);
    if (fixture.round === career.calendar.matchDays.length) {
      const standings = preseasonCompetition(career.clubId, career.season, [...(career.simulation?.results ?? []), result], world.games).standings;
      world = { ...world, clubs: world.clubs.map(club => ({ ...club, budgetEur: club.budgetEur
        + CLUB_ECONOMY.placementEUR[standings.find(row => row.club.id === club.clubId)!.rank - 1] })) };
    }
  }
  const after = new Map(result.players.map(p => [p.playerId, p.energyAfter]));
  return {
    ...career, ...(world ? { world } : {}), calendar: { ...career.calendar, day, teamEnergy: teamEnergyAfter }, ...settleNewMatch({ ...career, world }, result), revision: career.revision + 1,
    playerMarket: processMarketRound(career.playerMarket, result.fixtureId, recalculateMarketCatalog(catalog), now),
    contracts: career.contracts.map(c => ({ ...c, fitness: after.get(c.playerId) ?? ready.energy.players[c.playerId] })),
    ...(career.condition ? { condition: { version: 1 as const, teamEnergy: teamEnergyAfter, updatedAt: now, kind: "match" as const } } : {}),
    simulation: { version: 1, energyUpdatedAt: now, nextMatchAt: result.availableAt, teamEnergy: teamEnergyAfter, results: [...(career.simulation?.results ?? []), result] },
  };
}
