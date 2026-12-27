import type { MatchEvent, MatchResult } from "./types";
/** Validate additive replay data without requiring it on pre-existing saved matches. */
export function validMatchEvents(result: Pick<MatchResult, "events" | "players" | "opponentPlayers" | "periods" | "ownScore" | "opponentScore">) {
  if (result.events === undefined) return true;
  if (!Array.isArray(result.events) || !result.events.length || result.events.length > 1000) return false;
  let own = 0, opponent = 0, previousPeriod = 0, previousSeconds = 0;
  const totals = result.periods.map(() => ({own:0,opponent:0}));
  const playerPoints = new Map(result.players.map(player => [player.instanceId ?? player.playerId, 0]));
  const opponentPoints = new Map(result.opponentPlayers?.map(player => [player.instanceId ?? player.playerId, 0]));
  for (const event of result.events) {
    if (!event || typeof event !== "object" || !Number.isInteger(event.period) || event.period < 0 || event.period >= totals.length || event.period < previousPeriod || event.period > previousPeriod+1 || !Number.isInteger(event.elapsedSeconds) || event.elapsedSeconds < 0 || event.elapsedSeconds > (event.period < 4 ? 600 : 300) || (event.period === previousPeriod && event.elapsedSeconds < previousSeconds) || !["own","opponent"].includes(event.side)) return false;
    if (event.period > previousPeriod && previousSeconds !== (previousPeriod < 4 ? 600 : 300)) return false;
    const allowed: Record<MatchEvent["kind"], readonly number[]> = { turnover:[0], freeThrows:[0,1,2], two:[2], three:[3], putback:[2], miss:[0], decider:[1],freeThrows3:[0,1,2,3],andOneTwo:[2,3],andOneThree:[3,4],bonusThrows:[0,1,2] };
    if (!Object.hasOwn(allowed,event.kind) || !allowed[event.kind].includes(event.points)) return false;
    const rows = event.side === "own" ? result.players : result.opponentPlayers;
    if (rows) {
      const row = rows.find(row => row.playerId === event.playerId && row.instanceId === event.instanceId);
      if (!row) return false;
      const points = event.side === "own" ? playerPoints : opponentPoints;
      const actor = row.instanceId ?? row.playerId;
      points.set(actor, points.get(actor)! + event.points);
    } else if (event.playerId !== undefined || event.instanceId !== undefined) return false;
    if (event.side === "own") { own+=event.points; totals[event.period].own+=event.points; }
    else { opponent+=event.points; totals[event.period].opponent+=event.points; }
    if (event.ownScore !== own || event.opponentScore !== opponent) return false;
    previousPeriod=event.period;previousSeconds=event.elapsedSeconds;
  }
  return previousPeriod === result.periods.length-1 && previousSeconds === (previousPeriod < 4 ? 600 : 300) && own===result.ownScore && opponent===result.opponentScore && totals.every((total,index)=>total.own===result.periods[index].own&&total.opponent===result.periods[index].opponent) && result.players.every(player=>playerPoints.get(player.instanceId ?? player.playerId)===player.points)
    && (result.opponentPlayers?.every(player => opponentPoints.get(player.instanceId ?? player.playerId) === player.points) ?? true);
}
export function eventDescription(event: MatchEvent, result: Pick<MatchResult,"players"|"opponentPlayers">, ownName: string, opponentName: string) {
  const own = event.side === "own";
  const club = own ? ownName : opponentName;
  const row = (own ? result.players : result.opponentPlayers)?.find(player => player.playerId === event.playerId && player.instanceId === event.instanceId);
  const actor = row ? (result.opponentPlayers ? `${row.fullName} · ${club}` : row.fullName) : club;
  const action:Record<MatchEvent["kind"],string>={turnover:"strata lopty",freeThrows:`trestné hody, ${event.points} z 2`,two:"úspešná streľba za dva body",three:"úspešná trojka",putback:"úspešné zakončenie po útočnom doskoku",miss:"útok bez bodov",decider:"rozhodujúci trestný hod po limite predĺžení",freeThrows3:`trestné hody, ${event.points} z 3`,andOneTwo:`dvojka s faulom, ${event.points} bodov`,andOneThree:`trojka s faulom, ${event.points} body`,bonusThrows:`trestné hody po tímovom faule, ${event.points} z 2`};
  return `${actor}: ${action[event.kind]}.`;
}
