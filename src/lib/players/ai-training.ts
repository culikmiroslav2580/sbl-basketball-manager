import { AGING } from "../../data/player-aging";
import { instanceAge } from "./lifecycle";
import { WELLBEING } from "../../data/player-wellbeing";
import { playerWellbeing, returning, unavailable } from "./wellbeing-state";
import { playerCatalog } from "../../data/players/catalog";
import { DEFAULT_TRAINING, DEVELOPMENT_CONFIG, type TrainingPlan } from "../../data/player-development";
import type { AIClub } from "../ai-manager";
import { GAME_START_DAY as gameStart } from "../game-calendar";
import { instanceAttribute } from "./instances";
import { isDocumentedYoung } from "./potential";
import type { TrainingAssignment } from "./training-state";
import type { OwnedContract } from "./types";

const profiles = new Map(playerCatalog.map(player => [player.id, player]));
const ai = DEVELOPMENT_CONFIG.ai;

export function isDocumentedYouth(playerId: string) {
  return isDocumentedYoung(profiles.get(playerId));
}

export function aiTrainingPlan(club: AIClub, day = gameStart) {
  const starters = new Set(Object.values(club.tactics.starters));
  return (contract: OwnedContract): TrainingAssignment => {
    const instance = contract.instance;
    if (!instance || unavailable(contract) || returning(contract, day) || contract.fitness < ai.recoveryBelow
      || playerWellbeing(contract)[3] >= WELLBEING.ai.restLoad || playerWellbeing(contract)[2] < WELLBEING.ai.lowMorale) return { plan: "recovery", intensity: "low" };
    const age = instanceAge(contract, day);
    if (age !== undefined && age >= AGING.health.highAfter && contract.fitness < AGING.health.highFitness) return { plan: "recovery", intensity: "low" };
    const young = age === undefined ? isDocumentedYouth(contract.playerId) : age < AGING.phases[0];
    const starter = starters.has(contract.playerId);
    const attribute = (key: Parameters<typeof instanceAttribute>[1]) => instanceAttribute(instance, key);
    switch (club.manager.archetype) {
      case "star": return { plan: "balanced", intensity: starter ? "high" : "low" };
      case "defensive": return { plan: attribute("rebounding") < attribute("perimeterDefense") ? "rebounding" : "defense", intensity: "medium" };
      case "offensive": {
        const shooting = (attribute("twoPointShooting") + attribute("threePointShooting")) / 2;
        const creation = (attribute("ballHandling") + attribute("passing")) / 2;
        return { plan: creation + ai.offensivePlaymakingGap < shooting ? "playmaking" : "shooting", intensity: "medium" };
      }
      case "moneyball": {
        const options: [TrainingPlan, number][] = [["playmaking", attribute("ballHandling")], ["defense", attribute("perimeterDefense")],
          ["rebounding", attribute("rebounding")], ["shooting", attribute("twoPointShooting")]];
        const weakest = options.reduce((a, b) => a[1] <= b[1] ? a : b);
        return { plan: weakest[0], intensity: "medium" };
      }
      case "youth": return { plan: "balanced", intensity: young ? "high" : "medium" };
      case "budget": return { plan: "balanced", intensity: starter ? "medium" : "low" };
      case "balanced": return DEFAULT_TRAINING;
    }
  };
}
