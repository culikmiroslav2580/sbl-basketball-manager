import { resolvePotential } from "./players/potential";
import type { CampaignCareer } from "./career-state";
import type { AttributeKey, Player } from "./players/types";
import { clubBonuses } from "./club-bonuses";
import { MAX_UPGRADE_LEVEL, type UpgradeId } from "../data/club-upgrades";

export const DEVELOPMENT_ATTRIBUTES = {
  coaches: ["passing", "basketballIQ"], academy: ["ballHandling", "teamwork"],
} as const satisfies Partial<Record<UpgradeId, readonly AttributeKey[]>>;

/** Pre-fatigue GAME values only; neither factual data nor permanent OVR changes. */
export function developmentProfiles(career: CampaignCareer, catalog: readonly Player[], area: "coaches" | "academy") {
  const bonus = clubBonuses(career)[area === "coaches" ? "coaching" : "academy"];
  return career.contracts.map(contract => {
    const player = catalog.find(item => item.id === contract.playerId);
    if (!player) return { id: contract.playerId, name: contract.fullName, player: null, potential: null, ratings: [], focus: null };
    const ratings = DEVELOPMENT_ATTRIBUTES[area].map(key => ({
      key, base: player.attributes[key].value, current: Math.min(99, player.attributes[key].value + bonus),
      next: Math.min(99, player.attributes[key].value + Math.min(MAX_UPGRADE_LEVEL, bonus + 1)),
      basis: player.attributes[key].basis,
    }));
    const focus = [...ratings].sort((a,b) => a.base - b.base || a.key.localeCompare(b.key))[0].key;
    return { id: player.id, name: player.fullName, player, potential: resolvePotential(player, contract.instance), ratings, focus };
  });
}
