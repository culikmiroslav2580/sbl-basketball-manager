import { careerCatalog, resolveCatalogPlayer, type GenerationContext } from "./generation";
import { AGING, agingGroup } from "../../data/player-aging";
import { upgradeLevel } from "../club-bonuses";
import { coachingEffects } from "../coaching-effects";
import { isGameDay } from "../game-calendar";
import { careerPhase, playerAge, regression } from "./lifecycle-age";
import { instanceAttribute, instanceOverall, type PlayerInstance } from "./instances";
import { stableHash } from "./ratings";
import { gameForeignStatus } from "./roster";
import { ATTRIBUTE_KEYS, type OwnedContract, type Player } from "./types";
import { playerWellbeing } from "./wellbeing-state";
import { seasonStart } from "../competition/season-period";
import type { CampaignCareer } from "../career-state";
import type { Departure } from "./contract-history";

type Team = Pick<CampaignCareer, "contracts" | "departed" | "lifecycleStart" | "development" | "staff"> & GenerationContext;

export function startLifecycle(instance: PlayerInstance, day: number): PlayerInstance {
  return instance.lifecycle ? instance : { ...instance, lifecycle: {
    version: AGING.version, reviews: [[day, instanceOverall(instance), ATTRIBUTE_KEYS.map(() => 0)]],
  } };
}

function positionShift(key: typeof ATTRIBUTE_KEYS[number], player: Player) {
  if (key === "speed" && player.positions[0] === "PG") return -AGING.guardSpeedEarlier;
  if ((key === "interiorDefense" || key === "rebounding") && player.positions[0] === "C") return AGING.centerStrengthLater;
  return 0;
}

export function recruitLifecycle(instance: PlayerInstance, player: Player, day: number,
  team: Pick<CampaignCareer,"lifecycleStart" | "seasonOpening">) {
  const started = team.lifecycleStart;
  if (started === undefined) return instance;
  const aged = startLifecycle(instance, day);
  // Anchor the new instance at the last training camp, or the activation day if later.
  // Existing signed instances keep their individual reviews and improvements.
  const reference = Math.max(started, Math.min(seasonStart(team),day));
  const baseline = playerAge(player, started).age;
  const age = playerAge(player, reference).age;
  const [observation] = aged.lifecycle!.reviews;
  observation[2] = ATTRIBUTE_KEYS.map((key,index) => {
    const group = agingGroup(key);
    if (!group || age <= baseline) return 0;
    const shift = positionShift(key, player);
    const ordinary = Math.max(0,age - Math.max(baseline, group.decline + shift - 1));
    const additional = Math.max(0,age - Math.max(baseline, group.fast + shift - 1));
    return Math.min(group.cap, Math.max(0,instance.base[index] - group.floor), ordinary + additional);
  });
  observation[1] = instanceOverall(aged);
  return aged;
}

export function instanceAge(contract: OwnedContract, day: number) {
  const profile = resolveCatalogPlayer(contract.playerId);
  return contract.instance?.lifecycle && profile ? playerAge(profile, day).age : undefined;
}

export function healthYears(contract: OwnedContract, day: number) {
  return Math.min(AGING.health.capYears, Math.max(0, (instanceAge(contract, day) ?? 0) - AGING.health.decline));
}

export function annualLifecycle<T extends Team>(team: T, day: number): T {
  const protection = AGING.protection;
  const coaches = coachingEffects(team.staff);
  const relief = Math.min(protection.cap, upgradeLevel(team.development,"gym") * protection.gymPerLevel
    + coaches.fatigueDiscount * protection.coachWeight);
  return { ...team, lifecycleStart: team.lifecycleStart ?? day, contracts: team.contracts.map(row => {
    const source = resolveCatalogPlayer(row.playerId);
    if (!row.instance || !source) return row;
    const instance = startLifecycle(row.instance, day);
    const lifecycle = instance.lifecycle!;
    if (lifecycle.reviews.at(-1)![0] >= day) return { ...row, instance };
    const age = playerAge(source, day).age;
    const closeToSigning = lifecycle.reviews.length === 1 && day - lifecycle.reviews[0][0] < AGING.minimumReviewGap;
    const losses = ATTRIBUTE_KEYS.map((key, index) => {
      const current = regression(instance, index);
      const group = agingGroup(key);
      if (!group || closeToSigning) return current;
      const shift = positionShift(key, source);
      if (age < group.decline + shift) return current;
      const physical = group === AGING.groups.physical;
      const years = lifecycle.reviews.length;
      const reliefSlots = Math.round(relief * protection.timeShare * (age >= group.fast + shift ? 2 : 1));
      const saved = physical && (years + index) % protection.timeShare < reliefSlots;
      const decrease = Number(age >= group.fast + shift) + 1 - Number(saved);
      return Math.min(group.cap, current + Math.min(decrease, Math.max(0, instanceAttribute(instance,key) - group.floor)));
    });
    const updated = { ...instance, lifecycle: { ...lifecycle, reviews: [...lifecycle.reviews, [day, 1, losses] as [number, number, number[]]] } };
    updated.lifecycle.reviews.at(-1)![1] = instanceOverall(updated);
    return { ...row, instance: updated };
  }) };
}

export function reviewCareerLifecycle(career: CampaignCareer, day: number) {
  const reviewed = annualLifecycle(career, day);
  return career.world ? { ...reviewed, world: { ...career.world, clubs: career.world.clubs.map(team => annualLifecycle(team,day)) } } : reviewed;
}

export function retirementScore(row: OwnedContract, day: number) {
  const age = instanceAge(row, day);
  const instance = row.instance;
  const reviews = instance?.lifecycle?.reviews;
  const config = AGING.retirement;
  if (age === undefined || age < config.earliest || !instance || !reviews) return 0;
  const history = playerWellbeing(row)[6];
  const minutes = history.length ? history.reduce((sum, record) => sum + record[2], 0) / history.length : config.lowMinutes;
  const overall = instanceOverall(instance);
  const decline = Math.max(0, (reviews.at(-3)?.[1] ?? overall) - overall);
  const variation = stableHash(`retirement:v${AGING.version}:${row.playerId}:${row.generation ?? 0}`) % config.confidenceSpread;
  return (age - config.earliest) * config.yearsWeight + (99 - row.fitness) * config.fitnessWeight
    + Math.max(0, config.lowMinutes - minutes) * config.minutesWeight
    + Math.max(0, config.quality - overall) * config.qualityWeight + decline * config.declineWeight + variation;
}

export function retirementNotice(row: OwnedContract, day: number, end: number) {
  const state = row.instance?.lifecycle;
  if (!state || state.notice !== undefined || end - day < AGING.retirement.noticeDays
    || end - day > AGING.retirement.maximumWindow || retirementScore(row,day) < AGING.retirement.scoreToNotify) return row;
  return { ...row, instance: { ...row.instance!, lifecycle: { ...state, notice: day } } };
}

export const hasRetired = (team: { departed?: Departure[] } & GenerationContext, playerId: string) =>
  team.departed?.some(row => row.reason === "retired" && row.contract.playerId === playerId) ?? false;

/** Shared market capacity for this club. A future catalog can supply its replacement pool here. */
export function lifecyclePool(team: { departed?: Departure[] } & GenerationContext, players: readonly Player[] = careerCatalog(team), exclude?: string) {
  const retired = new Set(team.departed?.filter(row => row.reason === "retired").map(row => row.contract.playerId));
  let domestic = 0, other = 0;
  for (const player of players) {
    if (player.id === exclude || retired.has(player.id)) continue;
    if (gameForeignStatus(player) === "domestic") domestic++;
    else other++;
  }
  return { domestic, other };
}

export function retirementDecision(team: Team, row: OwnedContract, day: number) {
  const state = row.instance?.lifecycle;
  if (state?.notice === undefined || day - state.notice < AGING.retirement.noticeDays
    || retirementScore(row,day) < AGING.retirement.scoreToConfirm) return { row, retired: false };
  const remaining = lifecyclePool(team, careerCatalog(team), row.playerId);
  if (remaining.domestic >= AGING.retirement.reserveDomestic && remaining.other >= AGING.retirement.reserveOther) return { row, retired: true };
  return { row: { ...row, instance: { ...row.instance!, lifecycle: { ...state, deferred: day } } }, retired: false };
}

export function activeLifecycleNotice(row: OwnedContract) {
  return row.instance?.lifecycle?.notice !== undefined;
}

export function validLifecycleTeam(team: Team, day: number) {
  const start = team.lifecycleStart;
  if (start !== undefined && (!isGameDay(start) || start > day)) return false;
  const valid = (row: OwnedContract, ceiling: number) => {
    const state = row.instance?.lifecycle;
    return !state || start !== undefined && state.reviews.every(review => review[0] >= start && review[0] <= ceiling)
      && (state.notice === undefined || state.notice >= state.reviews[0][0] && state.notice <= ceiling)
      && (state.deferred === undefined || state.notice !== undefined && state.deferred >= state.notice && state.deferred === ceiling);
  };
  return team.contracts.every(row => valid(row,day) && !row.instance?.lifecycle?.deferred
    && (start === undefined || !row.instance || !!row.instance.lifecycle))
    && (team.departed ?? []).every(row => valid(row.contract,row.day));
}

export function lifecycleLabel(player: Player, day: number) {
  const { age, basis } = playerAge(player, day);
  return basis === "simulated" ? `${careerPhase(age)} · simulovaná fáza`
    : `${basis === "approximate" ? "Približne " : basis === "fictional" ? "Herný vek " : ""}${age} r. · ${careerPhase(age)}`;
}
