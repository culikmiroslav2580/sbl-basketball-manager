import { careerCatalog, withGenerated } from "../players/generation";
import { settleCommercialFixtures } from "../commercial";
import { processMarketRound, recalculateMarketCatalog } from "../players/market-rounds";
import { settleNewMatch } from "../club-economy";
import { prepareAI,scoutOpponent } from "../ai-manager";
import { playBackgroundGames, settleAI } from "../game-world";
import { preseasonCompetition } from "../competition/preseason";
import { CLUB_ECONOMY } from "../../data/club-economy";
import { applyMatchDevelopment } from "../players/training";
import { playLeagueRound, playPostseasonDay } from "../competition/league-play";
import { matchTeam } from "./team";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import { validateTactics } from "../tactics";
import { energySnapshot } from "./energy";
import { gameActionTime, gameDateLabel, nextScheduledMatch } from "../game-calendar";
import { afterMatch } from "../players/wellbeing";
import { cannotField } from "../players/roster";
import { unavailable } from "../players/wellbeing-state";
import { WELLBEING } from "../../data/player-wellbeing";
import { resolveFixture } from "./fixture-result";
import { engineVersionFor } from "./engine-version";

export function matchReadiness(career: CampaignCareer, catalog: Player[]) {
  catalog = withGenerated(career,catalog);
  const energy = energySnapshot(career);
  const next = nextScheduledMatch(career);
  const errors: string[] = [];
  if (!next) errors.push(career.league ? "V tomto kole nemáš naplánovaný zápas." : "Prípravná séria je dokončená. Odohrané zápasy sa nedajú opakovať.");
  if (next && next.day !== career.calendar.day) errors.push(`Zápas je naplánovaný na ${gameDateLabel(next.day)}. Pokračuj v kalendári.`);
  const validation = career.tactics ? validateTactics(career.tactics, career, catalog) : null;
  const injuryDefault = cannotField(career.contracts, catalog)
    && ((career.contracts.some(unavailable) && !cannotField(career.contracts, catalog, true))
      || !!career.seasonAccounting || (career.departed?.some(row => row.reason === "expired") ?? false));
  if (!injuryDefault) {
    if (!validation) errors.push("Najprv ulož platnú taktiku a rotácie.");
    else errors.push(...validation.errors);
  }
  return { valid: errors.length === 0, errors, energy, fixture: next, validation, injuryDefault };
}
/** Called only inside mutateCareer's existing write lock and revision guard. */
export function playNextMatch(career: CampaignCareer, expectedFixtureId: string, catalog: Player[]): CampaignCareer {
  catalog = withGenerated(career,catalog);
  if (career.postseason) return settleCommercialFixtures(career, playPostseasonDay(career, expectedFixtureId, catalog));
  if (career.league) return settleCommercialFixtures(career, playLeagueRound(career, expectedFixtureId, catalog));
  const ready = matchReadiness(career, catalog);
  if (!ready.fixture || ready.fixture.fixtureId !== expectedFixtureId) throw new Error("Zápas už bol odohraný alebo sa zmenil. Načítaj aktuálny program.");
  if (!ready.valid) throw new Error(ready.errors.join(" "));
  const { day, ...fixture } = ready.fixture;
  const now = gameActionTime(career);
  const host = ready.injuryDefault ? null : matchTeam({ ...career, tactics: career.tactics!, teamEnergy: ready.energy.team }, catalog, fixture.home);
  const rival = career.world?.clubs.find(club => club.clubId === fixture.opponentClubId);
  const opponent = rival && prepareAI(rival, day,career.matchRules===2?scoutOpponent(career,catalog):undefined);
  const guest = opponent ? opponent.confirmedMatchday.length ? matchTeam(opponent, careerCatalog(opponent), !fixture.home) : null : undefined;
  const { administrative, events, opponentPlayers, opponentSettings, ...simulated } = resolveFixture(host, guest,
    `${career.careerId}:${fixture.fixtureId}:${engineVersionFor(career)}`);
  const teamEnergyAfter = administrative ? ready.energy.team : host!.teamAfter(simulated.duration);
  const result = {
    ...fixture, ...simulated, ...(events ? { events } : {}), ...(opponentPlayers ? { opponentPlayers, opponentSettings: opponentSettings! } : {}),
    ...(administrative ? { administrative } : {}), wellbeingVersion: WELLBEING.version,
    playedAt: now, availableAt: now + 1,
    engineVersion: engineVersionFor(career), catalogVersion: host?.participants[0].player.catalogVersion ?? career.catalogVersion,
    teamEnergyBefore: ready.energy.team, teamEnergyAfter,
  };
  const contracts = applyMatchDevelopment(career.contracts, result.players, day);
  let world = career.world;
  if (world && opponent && opponentPlayers) {
    const played = settleAI(opponent, opponentPlayers, administrative ? opponent.teamEnergy : guest!.teamAfter(simulated.duration),
      result.opponentScore > result.ownScore, !fixture.home, day, fixture.fixtureId, !!administrative);
    world = playBackgroundGames(career, { ...world, clubs: world.clubs.map(club => club.clubId === played.clubId ? played : club) }, fixture.round);
    if (fixture.round === career.calendar.matchDays.length) {
      const standings = preseasonCompetition(career.clubId, career.season, [...(career.simulation?.results ?? []), result], world.games).standings;
      world = { ...world, clubs: world.clubs.map(club => ({ ...club, budgetEur: club.budgetEur
        + CLUB_ECONOMY.placementEUR[standings.find(row => row.club.id === club.clubId)!.rank - 1] })) };
    }
  }
  return settleCommercialFixtures(career, {
    ...career, ...(world ? { world } : {}), calendar: { ...career.calendar, day, teamEnergy: teamEnergyAfter }, ...settleNewMatch({ ...career, world }, result), revision: career.revision + 1,
    playerMarket: processMarketRound(career.playerMarket, result.fixtureId, recalculateMarketCatalog(catalog.filter(player=>!player.generated)), now),
    contracts: afterMatch({ ...career, contracts }, result.players, day, fixture.fixtureId, result.ownScore > result.opponentScore, !!administrative),
    ...(career.condition ? { condition: { version: 1 as const, teamEnergy: teamEnergyAfter, updatedAt: now, kind: "match" as const } } : {}),
    simulation: { version: 1, energyUpdatedAt: now, nextMatchAt: result.availableAt, teamEnergy: teamEnergyAfter, results: [...(career.simulation?.results ?? []), result] },
  });
}
