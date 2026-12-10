import { processMarketRound, recalculateMarketCatalog } from "../players/market-rounds";
import { settleNewMatch } from "../club-economy";
import { clubBonuses } from "../club-bonuses";
import type { CampaignCareer } from "../career-state";
import type { Player } from "../players/types";
import { validateTactics } from "../tactics";
import { energySnapshot, MATCH_CONFIG, teamEnergyCost } from "./energy";
import { fixtureFor } from "./fixtures";
import { MATCH_ENGINE_VERSION, simulateMatch } from "./engine";

export function matchReadiness(career: CampaignCareer, catalog: Player[], now: number) {
  const energy = energySnapshot(career, now);
  const next = fixtureFor(career, (career.simulation?.results.length ?? 0) + 1);
  const errors: string[] = [];
  if (!Number.isSafeInteger(now) || now < 0 || now > 8640000000000000 || energy.clockProblem) errors.push("Čas zariadenia je neplatný alebo je pred posledným zápasom. Skontroluj hodiny a počkaj na pôvodný čas.");
  if (!next) errors.push("Prípravná séria je dokončená. Odohrané zápasy sa nedajú opakovať.");
  if (now < energy.cooldownUntil) errors.push("Tím ešte odpočíva. Medzi zápasmi musí uplynúť aspoň 30 minút reálneho času.");
  if (energy.team < MATCH_CONFIG.minimumTeamEnergy) errors.push(`Tím potrebuje aspoň ${MATCH_CONFIG.minimumTeamEnergy} bodov energie. Počkaj na regeneráciu.`);
  const validation = career.tactics ? validateTactics(career.tactics, career, catalog) : null;
  if (!validation) errors.push("Najprv ulož platnú taktiku a rotácie.");
  else {
    errors.push(...validation.errors);
    for (const [id, minutes] of Object.entries(validation.playerMinutes)) {
      if (minutes > 0 && (energy.players[id] ?? 0) < MATCH_CONFIG.minimumPlayerEnergy) errors.push(`${career.contracts.find(c => c.playerId === id)?.fullName ?? id}: potrebuje aspoň ${MATCH_CONFIG.minimumPlayerEnergy} bodov energie alebo zníž jeho minúty na nulu.`);
    }
  }
  return { valid: errors.length === 0, errors, energy, fixture: next, validation };
}
/** Called only inside mutateCareer's existing write lock and revision guard. */
export function playNextMatch(career: CampaignCareer, expectedFixtureId: string, catalog: Player[], now = Date.now()): CampaignCareer {
  const ready = matchReadiness(career, catalog, now);
  if (!ready.fixture || ready.fixture.fixtureId !== expectedFixtureId) throw new Error("Zápas už bol odohraný alebo sa zmenil. Načítaj aktuálny program.");
  if (!ready.valid || !career.tactics || !ready.validation) throw new Error(ready.errors.join(" "));
  const participants = Object.entries(ready.validation.playerMinutes).filter(([, minutes]) => minutes > 0).map(([id, minutes]) => ({ player: catalog.find(p => p.id === id)!, minutes, energy: ready.energy.players[id] }));
  const bonuses = clubBonuses(career);
  const simulated = simulateMatch(participants, career.tactics.settings, `${career.careerId}:${ready.fixture.fixtureId}:${MATCH_ENGINE_VERSION}`, { ...bonuses, home: ready.fixture.home });
  const teamEnergyAfter = Math.max(0, ready.energy.team - teamEnergyCost(career.tactics.settings, simulated.duration, bonuses.teamEnergyReduction));
  const result = {
    ...ready.fixture, ...simulated, settings: { ...career.tactics.settings },
    playedAt: now, availableAt: now + MATCH_CONFIG.cooldownMs,
    engineVersion: MATCH_ENGINE_VERSION, catalogVersion: participants[0].player.catalogVersion,
    teamEnergyBefore: ready.energy.team, teamEnergyAfter,
  };
  const after = new Map(result.players.map(p => [p.playerId, p.energyAfter]));
  return {
    ...career, ...settleNewMatch(career, result), revision: career.revision + 1,
    playerMarket: processMarketRound(career.playerMarket, result.fixtureId, recalculateMarketCatalog(catalog), now),
    contracts: career.contracts.map(c => ({ ...c, fitness: after.get(c.playerId) ?? ready.energy.players[c.playerId] })),
    ...(career.condition ? { condition: { version: 1 as const, teamEnergy: teamEnergyAfter, updatedAt: now, kind: "match" as const } } : {}),
    simulation: { version: 1, energyUpdatedAt: now, nextMatchAt: result.availableAt, teamEnergy: teamEnergyAfter, results: [...(career.simulation?.results ?? []), result] },
  };
}
