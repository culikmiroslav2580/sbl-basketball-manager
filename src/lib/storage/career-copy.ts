import type { CampaignCareer } from "../career-state";
import { instanceId } from "../players/instances";
import type { OwnedContract } from "../players/types";
import { makeSnapshot } from "./career-transfer";

export function copyCareer(source: CampaignCareer, name: string, careerId = crypto.randomUUID()): CampaignCareer {
  const rebind = (contracts: OwnedContract[], clubId: string) => contracts.map(contract => contract.instance
    ? { ...contract, instance: { ...contract.instance, id: instanceId(careerId, clubId, contract.playerId) } }
    : contract);
  const copy = {
    ...source, careerId, name, revision: 0, standingsSeed: source.standingsSeed ?? source.careerId,
    contracts: rebind(source.contracts, source.clubId),
    world: source.world && { ...source.world, clubs: source.world.clubs.map(team => ({
      ...team, careerId, contracts: rebind(team.contracts, team.clubId),
    })) },
    simulation: source.simulation && { ...source.simulation, results: source.simulation.results.map(game => ({
      ...game,
      players: game.players.map(row => row.instanceId ? { ...row, instanceId: instanceId(careerId, source.clubId, row.playerId) } : row),
      opponentPlayers: game.opponentPlayers?.map(row => row.instanceId ? { ...row, instanceId: instanceId(careerId, game.opponentClubId, row.playerId) } : row),
      events: game.events?.map(event => event.instanceId && event.playerId ? { ...event,
        instanceId: instanceId(careerId, event.side === "own" ? source.clubId : game.opponentClubId, event.playerId) } : event),
    })) },
  };
  return makeSnapshot(copy).career;
}
