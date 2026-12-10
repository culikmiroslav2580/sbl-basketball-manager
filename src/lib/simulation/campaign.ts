import { processMarketRound, recalculateMarketCatalog } from "../players/market-rounds";
import { settleNewMatch } from "../club-economy";
import { clubBonuses } from "../club-bonuses";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import { validateTactics } from "../tactics";
import { energySnapshot, MATCH_CONFIG, playerEnergyCost, teamEnergyCost } from "./energy";
import { gameActionTime, gameDateLabel, nextScheduledMatch } from "../game-calendar";
import { MATCH_ENGINE_VERSION, simulateMatch } from "./engine";

export function matchReadiness(career: CampaignCareer, catalog: Player[]) {
  const energy = energySnapshot(career);
  const next = nextScheduledMatch(career);
  const errors: string[] = [];
  if (!next) errors.push("Prípravná séria je dokončená. Odohrané zápasy sa nedajú opakovať.");
  if (next && next.day !== career.calendar.day) errors.push(`Zápas je naplánovaný na ${gameDateLabel(next.day)}. Pokračuj v kalendári.`);
  const validation = career.tactics ? validateTactics(career.tactics, career, catalog) : null;
  if (!validation) errors.push("Najprv ulož platnú taktiku a rotácie.");
  else errors.push(...validation.errors);
  return { valid: errors.length === 0, errors, energy, fixture: next, validation };
}
/** Called only inside mutateCareer's existing write lock and revision guard. */
export function playNextMatch(career: CampaignCareer, expectedFixtureId: string, catalog: Player[]): CampaignCareer {
  const ready = matchReadiness(career, catalog);
  if (!ready.fixture || ready.fixture.fixtureId !== expectedFixtureId) throw new Error("Zápas už bol odohraný alebo sa zmenil. Načítaj aktuálny program.");
  if (!ready.valid || !career.tactics || !ready.validation) throw new Error(ready.errors.join(" "));
  const { day, ...fixture } = ready.fixture;
  const now = gameActionTime(career);
  const fatigue = Math.ceil(Math.max(0, MATCH_CONFIG.teamFatigueThreshold - ready.energy.team) / 3);
  const participants = Object.entries(ready.validation.playerMinutes).filter(([, minutes]) => minutes > 0).map(([id, minutes]) => ({ player: catalog.find(p => p.id === id)!, minutes, energy: Math.max(1, ready.energy.players[id] - fatigue) }));
  const bonuses = clubBonuses(career);
  const simulated = simulateMatch(participants, career.tactics.settings, `${career.careerId}:${ready.fixture.fixtureId}:${MATCH_ENGINE_VERSION}`, { ...bonuses, home: ready.fixture.home });
  const teamEnergyAfter = Math.max(0, ready.energy.team - teamEnergyCost(career.tactics.settings, simulated.duration, bonuses.teamEnergyReduction));
  const players = simulated.players.map(row => {
    const actualEnergy = ready.energy.players[row.playerId];
    const player = participants.find(p => p.player.id === row.playerId)!.player;
    return { ...row, energyBefore: actualEnergy,
      energyAfter: Math.max(1, actualEnergy - playerEnergyCost(player, row.minutes, career.tactics!.settings, bonuses.playerEnergyReduction)) };
  });
  const result = {
    ...fixture, ...simulated, players, settings: { ...career.tactics.settings },
    playedAt: now, availableAt: now + 1,
    engineVersion: MATCH_ENGINE_VERSION, catalogVersion: participants[0].player.catalogVersion,
    teamEnergyBefore: ready.energy.team, teamEnergyAfter,
  };
  const after = new Map(result.players.map(p => [p.playerId, p.energyAfter]));
  return {
    ...career, calendar: { ...career.calendar, day, teamEnergy: teamEnergyAfter }, ...settleNewMatch(career, result), revision: career.revision + 1,
    playerMarket: processMarketRound(career.playerMarket, result.fixtureId, recalculateMarketCatalog(catalog), now),
    contracts: career.contracts.map(c => ({ ...c, fitness: after.get(c.playerId) ?? ready.energy.players[c.playerId] })),
    ...(career.condition ? { condition: { version: 1 as const, teamEnergy: teamEnergyAfter, updatedAt: now, kind: "match" as const } } : {}),
    simulation: { version: 1, energyUpdatedAt: now, nextMatchAt: result.availableAt, teamEnergy: teamEnergyAfter, results: [...(career.simulation?.results ?? []), result] },
  };
}
