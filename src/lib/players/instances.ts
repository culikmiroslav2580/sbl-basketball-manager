import { ATTRIBUTE_KEYS, type AttributeKey, type OwnedContract, type Player } from "./types";
import { DEVELOPMENT_CONFIG } from "../../data/player-development";
import { validTraining, type TrainingState } from "./training-state";
import { estimatePotential, validPotential, type Potential } from "./potential";
import { validWellbeing, type Wellbeing } from "./wellbeing-state";
import { regression, validLifecycle, type PlayerLifecycle } from "./lifecycle-age";
import type { MatchPlayer } from "../simulation/types";

export type PlayerInstance = {
  version: 1;
  id: string;
  sourceVersion: string;
  baseOVR: number;
  base: number[];
  wellbeing?: Wellbeing;
  lifecycle?: PlayerLifecycle;
  potential?: Potential;
  development?: {
    attributes?: Partial<Record<AttributeKey, number>>;
    training?: TrainingState;
    xp?: number;
    form?: number;
    potential?: number;
    plan?: string;
    history?: { day: number; attribute: AttributeKey; delta: number }[];
  };
};

export function instanceId(careerId: string, clubId: string, playerId: string, generation?: number) {
  return JSON.stringify(generation ? [careerId, clubId, playerId, generation] : [careerId, clubId, playerId]);
}

export function createInstance(careerId: string, clubId: string, player: Player, generation?: number): PlayerInstance {
  return { version: 1, id: instanceId(careerId, clubId, player.id, generation), sourceVersion: player.catalogVersion,
    baseOVR: player.overallRating, potential: estimatePotential(player, player.overallRating), base: ATTRIBUTE_KEYS.map(key => player.attributes[key].value) };
}

const weights = [3, 3, 1, 4, 1, 4, 5, 2, 1, 1, 1, 1, 1, 0];
export function instanceAttribute(instance: PlayerInstance, key: AttributeKey) {
  const index = ATTRIBUTE_KEYS.indexOf(key);
  const base = instance.base[index];
  return Math.max(1, Math.min(DEVELOPMENT_CONFIG.attributeCap, base + (instance.development?.attributes?.[key] ?? 0) - regression(instance, index)));
}

export function instanceOverall(instance: PlayerInstance) {
  const contribution = ATTRIBUTE_KEYS.reduce((sum, key, index) =>
    sum + (instanceAttribute(instance, key) - instance.base[index]) * weights[index], 0);
  return Math.max(1, Math.min(DEVELOPMENT_CONFIG.attributeCap, instance.baseOVR + Math.round(contribution / 28)));
}

export function currentProfile(player: Player, instance?: PlayerInstance) {
  if (!instance) return player;
  const attributes = { ...player.attributes };
  for (const key of ATTRIBUTE_KEYS) attributes[key] = { ...attributes[key], value: instanceAttribute(instance, key) };
  const overallRating = instanceOverall(instance);
  return { ...player, attributes, overallRating, overall: overallRating };
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const bounded = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

export function validInstance(value: unknown, expected: string): value is PlayerInstance {
  if (!record(value) || value.version !== 1 || value.id !== expected || typeof value.sourceVersion !== "string"
    || !bounded(value.baseOVR, 1, 99) || !Array.isArray(value.base) || value.base.length !== ATTRIBUTE_KEYS.length
    || !value.base.every(n => bounded(n, 1, 99)) || value.lifecycle !== undefined && !validLifecycle(value.lifecycle)
    || value.potential !== undefined && !validPotential(value.potential, value.baseOVR as number)) return false;
  const lifecycle = value.lifecycle as PlayerLifecycle | undefined;
  if (value.wellbeing !== undefined && !validWellbeing(value.wellbeing, lifecycle?.reviews[0][0])) return false;
  const d = value.development;
  if (d === undefined) return true;
  return record(d) && (d.attributes === undefined || record(d.attributes) && Object.entries(d.attributes)
    .every(([key, n]) => ATTRIBUTE_KEYS.includes(key as AttributeKey) && bounded(n, -98, 98 + (lifecycle?.reviews.at(-1)?.[2][ATTRIBUTE_KEYS.indexOf(key as AttributeKey)] ?? 0))))
    && (d.training === undefined || validTraining(d.training))
    && (d.xp === undefined || bounded(d.xp, 0, Number.MAX_SAFE_INTEGER))
    && (d.form === undefined || bounded(d.form, 1, 99))
    && (d.potential === undefined || bounded(d.potential, 1, 99))
    && (d.plan === undefined || typeof d.plan === "string")
    && (d.history === undefined || Array.isArray(d.history) && d.history.every(row => record(row)
      && bounded(row.day, 0, Number.MAX_SAFE_INTEGER) && ATTRIBUTE_KEYS.includes(row.attribute as AttributeKey) && bounded(row.delta, -98, 98)));
}

export function instanceHistory(contract: OwnedContract, games: readonly { fixtureId: string; players: MatchPlayer[] }[]) {
  return games.flatMap(game => {
    const line = game.players.find(row => row.playerId === contract.playerId && (!row.instanceId ? !contract.generation : row.instanceId === contract.instance?.id));
    return line ? [{ fixtureId: game.fixtureId, ...line }] : [];
  });
}
