import { copyAcademy } from "../youth-academy";
import type { CampaignCareer } from "../career-state";
import type { OwnedContract } from "../players/types";
import { makeSnapshot } from "./career-transfer";

export function copyCareer(source: CampaignCareer, name: string, careerId = crypto.randomUUID()): CampaignCareer {
  function newId(id: string) {
    const [, ...parts] = JSON.parse(id);
    return JSON.stringify([careerId, ...parts]);
  }
  const rebind = (contract: OwnedContract): OwnedContract => contract.instance
    ? { ...contract, instance: { ...contract.instance, id: newId(contract.instance.id) } } : contract;
  const copy = {
    ...source, careerId, name, revision: source.seasonAccounting ? source.revision : 0, standingsSeed: source.standingsSeed ?? source.careerId,
    contracts: source.contracts.map(rebind),
    academy: copyAcademy(source.academy, careerId, source.clubId),
    departed: source.departed?.map(row => ({ ...row, contract: rebind(row.contract) })),
    world: source.world && { ...source.world, clubs: source.world.clubs.map(team => ({
      ...team, careerId, academy: copyAcademy(team.academy, careerId, team.clubId), contracts: team.contracts.map(rebind),
      departed: team.departed?.map(row => ({ ...row, contract: rebind(row.contract) })),
    })) },
    simulation: source.simulation && { ...source.simulation, results: source.simulation.results.map(game => ({
      ...game,
      players: game.players.map(row => row.instanceId ? { ...row, instanceId: newId(row.instanceId) } : row),
      opponentPlayers: game.opponentPlayers?.map(row => row.instanceId ? { ...row, instanceId: newId(row.instanceId) } : row),
      events: game.events?.map(event => event.instanceId ? { ...event, instanceId: newId(event.instanceId) } : event),
    })) },
  };
  return makeSnapshot(copy).career;
}
