import { AGING } from "../../data/player-aging";
import { healthYears, instanceAge } from "./lifecycle";
import { learningFactor, playerAge } from "./lifecycle-age";
import { offseason, seasonStart } from "../competition/season-period";
import { COACHING } from "../../data/coaching-staff";
import { resolveCatalogPlayer, resolveContractPlayer } from "./generation";
import { coachingEffects, combineCoaching } from "../coaching-effects";
import { isDocumentedYoung, potentialCostFactor, resolvePotential } from "./potential";
import { DEVELOPMENT_CONFIG as config, TRAINABLE_ATTRIBUTES, TRAINING_INTENSITIES, TRAINING_PLANS,
  type TrainingAttribute } from "../../data/player-development";
import type { CampaignCareer } from "../career-state";
import { upgradeLevel } from "../club-bonuses";
import { MAX_ENERGY } from "../game-calendar";
import type { MatchPlayer } from "../simulation/types";
import { instanceAttribute, instanceOverall, type PlayerInstance } from "./instances";
import { afterTraining, restPlayer } from "./wellbeing";
import { returning, unavailable } from "./wellbeing-state";
import { emptyTraining, validAssignment, type DevelopmentMilestone, type ProgressSource, type TrainingAssignment } from "./training-state";
import { ATTRIBUTE_KEYS, type OwnedContract, type Player } from "./types";


type Award = { xp: number; attributes: readonly TrainingAttribute[] };

function credit(instance: PlayerInstance, playerId: string, day: number, source: ProgressSource, awards: readonly Award[], profile = resolveCatalogPlayer(playerId)) {
  const prior = instance.development;
  const training = prior?.training ?? emptyTraining();
  const attributes = { ...prior?.attributes };
  const progress = { ...training.progress };
  let gained = 0;
  let earned = 0;
  for (const award of awards) {
    const units = Math.round(award.xp * config.xpPrecision);
    if (!units) continue;
    earned += units;
    // Keep distribution exact, including the remainder when splitting hundredths.
    const share = Math.floor(units / award.attributes.length);
    const remainder = units % award.attributes.length;
    award.attributes.forEach((key, index) => {
      progress[key] = (progress[key] ?? 0) + share + Number(index < remainder);
    });
  }
  if (!earned) return instance;
  const potential = resolvePotential(profile, instance);
  const costFactor = potentialCostFactor(potential, instanceOverall(instance));
  const age = instance.lifecycle && profile ? playerAge(profile, day).age : undefined;
  for (const [index, key] of TRAINABLE_ATTRIBUTES.entries()) {
    const bank = progress[key] ?? 0;
    if (!bank) continue;
    const value = instanceAttribute(instance, key);
    if (value >= config.attributeCap) {
      delete progress[key];
      continue;
    }
    const increase = attributes[key] ?? value - instance.base[ATTRIBUTE_KEYS.indexOf(key)];
    const { base, ratingFloor, ratingDivisor, perImprovement } = config.cost;
    const cost = config.xpPrecision * Math.ceil((base + Math.max(0, value - ratingFloor) ** 2 / ratingDivisor
      + Math.max(0, increase) * perImprovement) * costFactor / (age === undefined ? 1 : learningFactor(age, key)));
    if (bank < cost) continue;
    attributes[key] = increase + 1;
    if (bank === cost || value + 1 === config.attributeCap) delete progress[key];
    else progress[key] = bank - cost;
    gained |= 1 << index;
  }
  const updated = { ...instance, potential, development: { ...prior, attributes } };
  const milestones: DevelopmentMilestone[] = gained
    ? [...training.milestones.slice(1 - config.historyLimit), [day, source === "match" ? 1 : 0, instanceOverall(updated), gained]]
    : training.milestones;
  return { ...updated, development: { ...updated.development, training: { ...training, progress, milestones,
    trainingXp: training.trainingXp + (source === "training" ? earned : 0),
    matchXp: training.matchXp + (source === "match" ? earned : 0),
  } } };
}

export function assignTraining(career: CampaignCareer, playerIds: readonly string[], assignment: TrainingAssignment | null): CampaignCareer {
  if (assignment !== null && !validAssignment(assignment)) throw new Error("Neplatný tréningový plán.");
  const ids = new Set(playerIds);
  if (!ids.size || [...ids].some(id => !career.contracts.some(c => c.playerId === id && c.instance)))
    throw new Error("Vyber hráčov zo svojej súpisky.");
  const contracts = career.contracts.map(contract => {
    const instance = contract.instance;
    if (!ids.has(contract.playerId) || !instance) return contract;
    const { assignment: previous, ...training } = instance.development?.training ?? emptyTraining();
    if (previous?.plan === assignment?.plan && previous?.intensity === assignment?.intensity) return contract;
    return { ...contract, instance: { ...instance, development: { ...instance.development,
      training: assignment ? { ...training, assignment: { ...assignment } } : training,
    } } };
  });
  return { ...career, contracts, revision: career.revision + 1 };
}

export function trainingFacilities(development: CampaignCareer["development"]) {
  return {
    xpBonus: upgradeLevel(development, "coaches") * config.trainingXpPerCenterLevel,
    energyDiscount: upgradeLevel(development, "gym") * config.trainingEnergyReductionPerGymLevel,
  };
}

export function trainContracts(
  team: Pick<CampaignCareer, "contracts" | "development" | "staff" | "seasonOpening" | "seasonAccounting">,
  day: number,
  matchDay: boolean,
  choose = (contract: OwnedContract) => contract.instance?.development?.training?.assignment,
  youthProgram?: { profiles: ReadonlyMap<string, Player>; xpBonus: number },
) {
  if (day > seasonStart(team) + config.seasonTrainingDays) return team.contracts;
  // Epoch day zero was Thursday.
  const summer = offseason(team, day);
  const weekday = (day + 4) % 7;
  const scheduled = !matchDay && (summer ? weekday === 1 || weekday === 4 : config.weekdays.includes(weekday));
  const facility = trainingFacilities(team.development);
  const coaches = coachingEffects(team.staff);
  const effects = COACHING.effects;
  const energyDiscount = combineCoaching(facility.energyDiscount, coaches.fatigueDiscount, effects.totalFatigueDiscount);
  return team.contracts.map(contract => {
    if (!contract.instance) return contract;
    const assignment = choose(contract);
    if (!assignment) return contract;
    if (assignment.plan === "recovery") {
      if (unavailable(contract)) return restPlayer(contract);
      const fitness = Math.min(MAX_ENERGY, contract.fitness + config.recoveryFitness);
      return restPlayer(fitness === contract.fitness ? contract : { ...contract, fitness });
    }
    if (!scheduled || unavailable(contract)) return contract;
    const health = AGING.health;
    const profile = youthProgram?.profiles.get(contract.playerId) ?? resolveContractPlayer(contract);
    const age = (youthProgram || contract.academyOrigin) && profile ? playerAge(profile, day).age : instanceAge(contract, day);
    const intensity = summer || returning(contract, day) ? "low"
      : assignment.intensity === "high" && age !== undefined && age >= health.highAfter && contract.fitness < health.highFitness ? "medium" : assignment.intensity;
    const effort = TRAINING_INTENSITIES[intensity];
    const fitness = contract.fitness - Math.round(effort.energy * (1 - energyDiscount) * (1 + healthYears(contract, day) * health.fatiguePerYear));
    if (fitness < config.minPostWorkoutFitness) return contract;
    const youth = (age === undefined ? isDocumentedYoung(profile) : age < AGING.phases[0]) ? coaches.youthXP : 0;
    const generalBonus = combineCoaching(youthProgram?.xpBonus ?? facility.xpBonus, youth, effects.totalTrainingXP);
    const xp = effort.xp * (1 + generalBonus);
    const specialization = assignment.plan === "balanced" ? 0 : config.specialistShare;
    const awards: Award[] = [{ xp: xp * (1 - specialization), attributes: TRAINABLE_ATTRIBUTES }];
    if (specialization) {
      const specific = assignment.plan === "shooting" ? coaches.shootingXP
        : assignment.plan === "defense" || assignment.plan === "rebounding" ? coaches.defenseXP : 0;
      const bonus = combineCoaching(generalBonus, specific, effects.totalTrainingXP);
      awards.push({ xp: effort.xp * (1 + bonus) * specialization, attributes: TRAINING_PLANS[assignment.plan].attributes });
    }
    return afterTraining({ ...contract, fitness, instance: credit(contract.instance, contract.playerId, day, "training", awards, profile) },
      intensity, day, team.development, coaches);
  });
}

export function applyMatchDevelopment(contracts: OwnedContract[], players: readonly MatchPlayer[], day: number) {
  const lines = new Map(players.map(row => [row.playerId, row]));
  const rules = config.match;
  return contracts.map(contract => {
    const row = lines.get(contract.playerId);
    if (!row || row.minutes <= 0) return contract;
    const instance = contract.instance;
    if (!instance || row.instanceId !== instance.id) return { ...contract, fitness: row.energyAfter };
    const { shooting, playmaking, defense, rebounding } = rules.performance;
    const awards: Award[] = [
      { xp: Math.min(row.minutes, rules.minutesCap) * rules.minuteRate, attributes: TRAINABLE_ATTRIBUTES },
      { xp: Math.min(shooting.cap, row.points * shooting.perStat), attributes: TRAINING_PLANS.shooting.attributes },
      { xp: Math.min(playmaking.cap, Math.max(0, row.assists * playmaking.perStat - row.turnovers * playmaking.turnoverPenalty)),
        attributes: TRAINING_PLANS.playmaking.attributes },
      { xp: Math.min(defense.cap, (row.steals + row.blocks) * defense.perStat), attributes: TRAINING_PLANS.defense.attributes },
      { xp: Math.min(rebounding.cap, row.rebounds * rebounding.perStat), attributes: TRAINING_PLANS.rebounding.attributes },
    ];
    return { ...contract, fitness: row.energyAfter, instance: credit(instance, contract.playerId, day, "match", awards, resolveContractPlayer(contract)) };
  });
}
