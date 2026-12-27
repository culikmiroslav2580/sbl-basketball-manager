import { TACTICAL_ENGINE_VERSION } from "./engine-version";
import { validAdministrative } from "./fixture-result";
import { WELLBEING } from "../../data/player-wellbeing";
import { instanceOnDay } from "../players/contract-history";
import { validMatchEvents } from "./events";
import type { MatchResult } from "./types";
import { TACTICS_OPTIONS } from "../tactics";
import type { CampaignCareer } from "../career-state";
import { fixtureFor } from "./fixtures";
import type { SimulationState } from "./types";
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value: unknown, min = 0, max = 5000): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const time = (value: unknown): value is number => integer(value, 0, 8640000000000000);
const energy = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 99;
const text = (value: unknown): value is string => typeof value === "string" && value.length > 0;
function validBox(rows: unknown, score: number, duration: number, expected: (id: string) => string | undefined, live=false) {
  if (!Array.isArray(rows) || rows.length < 5 || rows.length > 12) return false;
  const ids = new Set<string>();
    let points = 0, plannedMinutes = 0, playedMinutes=0;
  for (const row of rows) {
      if (!object(row) || !text(row.playerId) || ids.has(row.playerId) || !text(row.fullName) || !integer(row.plannedMinutes, 1, 40) || (live ? row.rotationVersion!==1 || !integer(row.minutes,1,duration) || (duration===40&&row.minutes!==row.plannedMinutes) : row.rotationVersion!==undefined || row.minutes !== row.plannedMinutes * duration / 40)
        || !energy(row.energyBefore) || !energy(row.energyAfter) || row.energyAfter > row.energyBefore) return false;
      const keys = ["points", "twoMade", "twoAttempted", "threeMade", "threeAttempted", "freeMade", "freeAttempted", "rebounds", "assists", "turnovers", "steals", "blocks"];
      if (!keys.every(key => integer(row[key]))) return false;
      if (Number(row.twoMade) > Number(row.twoAttempted) || Number(row.threeMade) > Number(row.threeAttempted) || Number(row.freeMade) > Number(row.freeAttempted) || row.points !== Number(row.twoMade) * 2 + Number(row.threeMade) * 3 + Number(row.freeMade)) return false;
      if (row.instanceId !== undefined && row.instanceId !== expected(row.playerId)) return false;
      ids.add(row.playerId); points += Number(row.points); plannedMinutes += row.plannedMinutes; playedMinutes+=Number(row.minutes);
    }
  return points === score && plannedMinutes === 200 && playedMinutes===5*duration;
}
export function isSimulationState(value: unknown, career: Pick<CampaignCareer, "clubId" | "season"> & Partial<Pick<CampaignCareer, "careerId" | "calendar" | "world" | "contracts" | "departed" | "matchRules">>): value is SimulationState {
  if (!object(value) || value.version !== 1 || !time(value.energyUpdatedAt) || !time(value.nextMatchAt) || !integer(value.teamEnergy, 0, 99) || !Array.isArray(value.results) || !value.results.length || value.results.length > 20) return false;
  let previousAvailable = 0;
  for (let index = 0; index < value.results.length; index++) {
    const result = value.results[index];
    const fixture = fixtureFor(career, index + 1);
    if (!object(result) || !fixture || result.fixtureId !== fixture.fixtureId || result.round !== fixture.round || result.opponentClubId !== fixture.opponentClubId || result.home !== fixture.home
      || !time(result.playedAt) || !time(result.availableAt) || result.playedAt < previousAvailable || result.availableAt <= result.playedAt
      || !text(result.engineVersion) || !text(result.catalogVersion) || !integer(result.ownScore) || !integer(result.opponentScore) || result.ownScore === result.opponentScore
      || !integer(result.teamEnergyBefore, 0, 99) || !integer(result.teamEnergyAfter, 0, 99) || result.teamEnergyAfter > result.teamEnergyBefore
      || (result.wellbeingVersion !== undefined && result.wellbeingVersion !== WELLBEING.version)
      || !Array.isArray(result.periods) || !Array.isArray(result.players) || !object(result.settings)) return false;
    if((career.matchRules===2)!==(result.engineVersion===TACTICAL_ENGINE_VERSION))return false;
    const settings = result.settings;
    if (!Object.entries(TACTICS_OPTIONS).every(([key, options]) => options.some(option => option.value === settings[key]))) return false;
    if (result.administrative !== undefined) {
      if (result.wellbeingVersion !== WELLBEING.version || !validAdministrative(result.administrative, Number(result.ownScore), Number(result.opponentScore))
        || result.duration !== 0 || result.players.length || result.periods.length || result.events !== undefined
        || !Array.isArray(result.opponentPlayers) || result.opponentPlayers.length
        || result.teamEnergyBefore !== result.teamEnergyAfter) return false;
      previousAvailable = result.availableAt;
      continue;
    }
    if (result.periods.length < 4 || result.periods.length > 12 || result.duration !== 40 + (result.periods.length - 4) * 5) return false;
    let own = 0, opponent = 0;
    for (const period of result.periods) {
      if (!object(period) || !text(period.label) || !integer(period.own) || !integer(period.opponent)) return false;
      own += period.own; opponent += period.opponent;
    }
    if (own !== result.ownScore || opponent !== result.opponentScore) return false;
    const matchDay = career.calendar?.matchDays?.[index] ?? Math.floor(Number(result.playedAt) / 86_400_000);
    const identity = (club: string, playerId: string) => career.careerId
      ? instanceOnDay({ ...career, careerId: career.careerId }, club, playerId, matchDay) : undefined;
    if (!validBox(result.players, own, Number(result.duration), id => identity(career.clubId, id),result.engineVersion===TACTICAL_ENGINE_VERSION)) return false;
    if (result.opponentPlayers !== undefined) {
      if (!validBox(result.opponentPlayers, opponent, Number(result.duration), id => identity(fixture.opponentClubId, id),result.engineVersion===TACTICAL_ENGINE_VERSION)
        || !object(result.opponentSettings)) return false;
      const opponentSettings = result.opponentSettings;
      if (!Object.entries(TACTICS_OPTIONS).every(([key, options]) => options.some(option => option.value === opponentSettings[key]))) return false;
    }
    if (result.engineVersion!==TACTICAL_ENGINE_VERSION&&Array.isArray(result.events)&&result.events.some(e=>e&&["freeThrows3","andOneTwo","andOneThree","bonusThrows"].includes(e.kind))) return false;
    if (!validMatchEvents(result as unknown as MatchResult)) return false;
    previousAvailable = result.availableAt;
  }
  const last = value.results[value.results.length - 1];
  return value.energyUpdatedAt === last.playedAt && value.nextMatchAt === last.availableAt && value.teamEnergy === last.teamEnergyAfter;
}
