import type { CampaignCareer } from "./career-state";
import { CURRENT_ECONOMY_RULES } from "../data/economy-calibration";

export function activateEconomyRules(career: CampaignCareer): CampaignCareer {
  if (career.economyRules) return career;
  const economyRules = CURRENT_ECONOMY_RULES;
  return { ...career, economyRules, ...(career.world ? { world: { ...career.world,
    clubs: career.world.clubs.map(team => ({ ...team, economyRules })) } } : {}) };
}
