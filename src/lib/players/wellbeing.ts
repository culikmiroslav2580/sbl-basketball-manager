import { recordPlayingTime, playingTimeStatus } from "./playing-time";
import type { GenerationContext } from "./generation";
import { AGING } from "../../data/player-aging";
import { healthYears, instanceAge } from "./lifecycle";
import { COACHING } from "../../data/coaching-staff";
import { coachingEffects, combineCoaching } from "../coaching-effects";
import type { CoachingStaff } from "../coaching-staff-state";
import { INJURY_LEVELS, PLAYER_ROLES, WELLBEING as rules } from "../../data/player-wellbeing";
import type { ClubDevelopment } from "../../data/club-upgrades";
import type { TrainingIntensity } from "../../data/player-development";
import { upgradeLevel } from "../club-bonuses";
import { MAX_ENERGY, MAX_GAME_DAY } from "../game-calendar";
import type { MatchPlayer } from "../simulation/types";
import type { TacticsPlan } from "../tactics";
import { stableHash } from "./ratings";
import { POSITIONS, type AttributeKey, type OwnedContract, type Player, type Position } from "./types";
import { latestInjury, playerWellbeing, returning, unavailable, type Injury, type Rating, type Severity, type Wellbeing } from "./wellbeing-state";

export type WellbeingTeam = { contracts: OwnedContract[]; development?: ClubDevelopment; staff?: CoachingStaff };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const towardsNeutral = (value: number, rate: number) => value + clamp(rules.neutral - value, -rate, rate);
function draw(seed: string) {
  let bits = stableHash(seed);
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

export function playerRoles(contracts: readonly OwnedContract[]) {
  const ranked = [...contracts].sort((a, b) => (b.instance?.baseOVR ?? 0) - (a.instance?.baseOVR ?? 0)
    || a.playerId.localeCompare(b.playerId));
  return new Map(ranked.map((contract, index) => [contract.playerId, PLAYER_ROLES.findIndex(role => index < role.lastRank)]));
}

function withWellbeing(contract: OwnedContract, state: Wellbeing): OwnedContract {
  return contract.instance ? { ...contract, instance: { ...contract.instance, wellbeing: state } } : contract;
}

export function recoverPlayers(team: WellbeingTeam, day: number, playerRecovery: number) {
  const level = upgradeLevel(team.development, "recovery");
  const coaches = coachingEffects(team.staff);
  return team.contracts.map(contract => {
    const injury = latestInjury(contract);
    const stillInjured = unavailable(contract) && (!injury || day < injury[1]);
    const returnDay = !stillInjured && returning(contract, day);
    const cap = returnDay ? rules.injury.returningFitnessCap : MAX_ENERGY;
    const rate = stillInjured && injury ? INJURY_LEVELS[injury[2]].recoveryRate : 1;
    const reduction = Math.round(playerRecovery * rate * healthYears(contract, day) * AGING.health.recoveryPerYear);
    const fitness = Math.min(MAX_ENERGY, contract.fitness + Math.floor(playerRecovery * rate) - reduction);
    const updated = { ...contract, fitness: Math.max(contract.fitness, Math.min(cap, fitness)),
      injuryStatus: stillInjured ? "injured" as const : "healthy" as const };
    const prior = contract.instance?.wellbeing;
    if (!prior) return updated;
    const [, form, morale, load, omissions, reason, ratings, injuries, latestMinutes] = prior;
    const restingForm = day - (ratings.at(-1)?.[0] ?? 0) > rules.form.idleGraceDays;
    return withWellbeing(updated, [1, restingForm ? towardsNeutral(form, rules.form.dailyDecay) : form,
      towardsNeutral(morale, rules.morale.dailyDecay + (morale < rules.neutral ? coaches.moraleRecovery : 0)), Math.max(0, load - rules.load.dailyDecay - level * rules.load.facilityDecay),
      omissions, reason, ratings, injuries, latestMinutes]);
  });
}

function exposure(contract: OwnedContract, day: number, token: string, level: number, amount: number, baseRisk: number, source: Injury[3], coaches: ReturnType<typeof coachingEffects>) {
  if (!contract.instance || unavailable(contract)) return contract;
  const [version, form, morale, load, omissions, reason, ratings, injuries, latestMinutes] = playerWellbeing(contract);
  const nextLoad = Math.min(rules.load.max, load + Math.round(amount));
  const injury = rules.injury;
  const risk = baseRisk * (1 + healthYears(contract,day) * AGING.health.riskPerYear) * (1 + Math.max(0, injury.fitnessThreshold - contract.fitness) * injury.fitnessRiskScale
    + Math.max(0, nextLoad - injury.loadThreshold) * injury.loadRiskScale + (returning(contract, day) ? injury.returnRisk : 0))
    * (1 - combineCoaching(level * injury.facilityProtection, coaches.injuryProtection, COACHING.effects.totalProtection));
  const seed = `wellbeing-v${rules.version}:${contract.instance.id}:${day}:${token}`;
  if (day >= MAX_GAME_DAY || draw(`${seed}:risk`) >= Math.min(injury.maxProbability, risk))
    return withWellbeing(contract, [version, form, morale, nextLoad, omissions, reason, ratings, injuries, latestMinutes]);
  const roll = draw(`${seed}:severity`);
  const severity: Severity = roll < INJURY_LEVELS[0].weight ? 0
    : roll < INJURY_LEVELS[0].weight + INJURY_LEVELS[1].weight ? 1 : 2;
  const [minimum, maximum] = INJURY_LEVELS[severity].days;
  const days = minimum + Math.floor(draw(`${seed}:duration`) * (maximum - minimum + 1));
  const absence = Math.max(injury.minimumDays, Math.round(days * (1 + Math.max(0, Math.min(AGING.health.capYears, (instanceAge(contract,day) ?? 0) - AGING.health.returnAfter)) * AGING.health.returnScale) * (1 - combineCoaching(level * injury.facilityHealing, coaches.healing, COACHING.effects.totalHealing))));
  const entry: Injury = [day, Math.min(MAX_GAME_DAY, day + absence), severity, source, 0];
  return withWellbeing({ ...contract, injuryStatus: "injured" }, [version, form, morale, nextLoad, omissions, reason,
    ratings, [...injuries.slice(1 - rules.injuryHistoryLimit), entry], latestMinutes]);
}

export function afterTraining(contract: OwnedContract, intensity: TrainingIntensity, day: number, development?: ClubDevelopment, coaches = coachingEffects()) {
  return exposure(contract, day, "training", upgradeLevel(development, "recovery"), rules.load.training[intensity],
    rules.injury.trainingBase[intensity], 0, coaches);
}

export function restPlayer(contract: OwnedContract) {
  const prior = contract.instance?.wellbeing;
  if (!prior || !prior[3]) return contract;
  const state: Wellbeing = [...prior];
  state[3] = Math.max(0, state[3] - rules.load.extraRecovery);
  return withWellbeing(contract, state);
}

function ratingsFor(row: MatchPlayer, day: number, role: number, position: Position): Rating {
  const { weights, baseline, referenceMinutes, minutesPrior, freeThrowAttemptWeight, efficiencyWeight, qualityScale, roleMinutesScale, roleMinutesLimit } = rules.form;
  const [points, assists, rebounds, steals, blocks, turnovers] = weights[position];
  const shots = row.twoAttempted + row.threeAttempted + freeThrowAttemptWeight * row.freeAttempted;
  const efficiency = (row.points - shots) * efficiencyWeight;
  const production = row.points * points + row.assists * assists + row.rebounds * rebounds
    + row.steals * steals + row.blocks * blocks - row.turnovers * turnovers + efficiency;
  const quality = qualityScale * (production * referenceMinutes - baseline[position] * row.minutes) / (row.minutes + minutesPrior);
  const participation = clamp((row.minutes - PLAYER_ROLES[role].minutes) * roleMinutesScale, -roleMinutesLimit, roleMinutesLimit);
  const score = Math.round(clamp(rules.neutral + quality + participation, 0, 100));
  const reason = quality >= roleMinutesLimit ? 1 : quality <= -roleMinutesLimit ? 2 : participation < -roleMinutesLimit / 2 ? 3 : 0;
  return [day, score, Math.max(1, Math.round(row.minutes)), role, reason];
}

export function afterMatch(
  team: WellbeingTeam & GenerationContext & { confirmedMatchday: string[]; tactics?: TacticsPlan },
  rows: readonly MatchPlayer[], day: number, fixtureId: string, won: boolean, administrative: boolean,
) {
  const roleById = playerRoles(team.contracts);
  const lines = new Map(rows.map(row => [row.playerId, row]));
  const nominated = new Set(team.confirmedMatchday);
  const rotation = new Map(team.tactics?.rotation.map(row => [row.playerId, row.minutes]));
  const level = upgradeLevel(team.development, "recovery");
  const coaches = coachingEffects(team.staff);
  return team.contracts.map(contract => {
    if (!contract.instance) return contract;
    const [version, form, morale, load, omissions, previousReason, ratings, injuries, latestMinutes] = playerWellbeing(contract);
    if (unavailable(contract)) {
      if (!injuries.length) return contract;
      const last = injuries.at(-1)!;
      return withWellbeing(contract, [version, form, morale, load, omissions, previousReason, ratings,
        [...injuries.slice(0, -1), [last[0], last[1], last[2], last[3], last[4] + 1]], latestMinutes]);
    }
    if (administrative) return contract;
    const candidate = lines.get(contract.playerId);
    const row = candidate?.instanceId === contract.instance.id ? candidate : undefined;
    const role = roleById.get(contract.playerId)!;
    const expected = PLAYER_ROLES[role].minutes;
    const minutes = row?.minutes ?? 0;
    const selection = nominated.has(contract.playerId);
    const streak = selection ? 0 : Math.min(rules.morale.maxOmittedStreak, omissions + 1);
    const playing = clamp((minutes - expected) * rules.morale.minutesScale, -rules.morale.maxMinutesImpact, rules.morale.maxMinutesImpact);
    const omission = expected > 0 ? Math.min(rules.morale.maxOmittedImpact, Math.max(0, streak - rules.morale.omittedGrace)) : 0;
    const result = won ? rules.morale.resultImpact : -rules.morale.resultImpact * (1 - coaches.lossBuffer);
    const momentum = playing + result - omission;
    const target = clamp(rules.neutral + momentum * rules.morale.minutesPace, rules.morale.minTarget, rules.morale.maxTarget);
    const nextMorale = Math.round(morale + (target - morale) * rules.morale.adjustmentRate);
    const reason = omission > 0 ? 5 : Math.abs(nextMorale - morale) < rules.morale.meaningfulChange ? previousReason
      : playing <= -rules.morale.meaningfulChange ? 4 : playing >= rules.morale.meaningfulChange ? 3
        : result > 0 ? 1 : 2;
    const minutesByPosition = rotation.get(contract.playerId);
    const position = minutesByPosition ? POSITIONS.reduce((a, b) => minutesByPosition[b] > minutesByPosition[a] ? b : a) : "SF";
    const history = row ? [...ratings.slice(1 - rules.ratingLimit), ratingsFor(row, day, role, position)] : ratings;
    const extra = rules.form.newestWeight - 1;
    const nextForm = row ? Math.round((history.reduce((sum, entry) => sum + entry[1], 0) + history.at(-1)![1] * extra)
      / (history.length + extra)) : form;
    const tracked=team.generation?.version===3?recordPlayingTime(contract,day,fixtureId,minutes,expected):contract;
    const updated = withWellbeing(tracked, [version, nextForm, nextMorale, load, streak, reason, history, injuries, Math.round(minutes)]);
    if (!row) return updated;
    const risk = rules.injury.matchBase * Math.min(rules.injury.matchExposureCap, minutes / rules.injury.matchReferenceMinutes);
    return exposure(updated, day, fixtureId, level, minutes * rules.load.matchPerMinute, risk, 1, coaches);
  });
}

export function performanceModifier(contract: OwnedContract) {
  const [, form, morale] = playerWellbeing(contract);
  const satisfaction=playingTimeStatus(contract);
  const frustration=satisfaction?Math.max(0,55-satisfaction.score)*.035:0;
  return clamp((form - rules.neutral) * rules.performance.formScale + (morale - rules.neutral) * rules.performance.moraleScale-frustration,
    -rules.performance.cap, rules.performance.cap);
}

export function effectiveMatchProfile(profile: Player, contract: OwnedContract) {
  const modifier = Math.round(performanceModifier(contract));
  if (!modifier) return profile;
  const attributes = { ...profile.attributes };
  for (const key of rules.performance.attributes as readonly AttributeKey[])
    attributes[key] = { ...attributes[key], value: clamp(attributes[key].value + modifier, 1, 99) };
  return { ...profile, attributes };
}
