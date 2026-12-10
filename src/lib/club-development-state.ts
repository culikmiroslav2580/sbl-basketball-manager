import { CLUB_UPGRADES, MAX_UPGRADE_LEVEL, upgradePrice, type ClubDevelopment, type CareerCondition } from "../data/club-upgrades";
import { isGameDay } from "./game-calendar";

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max;
export function isClubDevelopment(value: unknown): value is ClubDevelopment {
  if (!object(value) || value.version !== 1 || !Array.isArray(value.purchases) || !value.purchases.length || value.purchases.length > CLUB_UPGRADES.length * MAX_UPGRADE_LEVEL) return false;
  const levels: Record<string, number> = {};
  let previous = 0, previousDay = 0;
  return value.purchases.every(p => {
    if (!object(p) || !CLUB_UPGRADES.some(def => def.id === p.upgradeId) || typeof p.upgradeId !== "string" || !integer(p.level, 1, MAX_UPGRADE_LEVEL) || p.level !== (levels[p.upgradeId] ?? 0) + 1 || !integer(p.costEUR, 1) || !integer(p.energyCost, 1, 99) || !integer(p.teamEnergyBefore, 0, 99) || !integer(p.teamEnergyAfter, 0, 99) || p.teamEnergyAfter !== p.teamEnergyBefore - p.energyCost || !integer(p.purchasedAt, 0, 8640000000000000) || p.purchasedAt < previous || p.modelVersion !== "club-1.0") return false;
    if (p.gameDay !== undefined) {
      if (!isGameDay(p.gameDay) || p.gameDay < previousDay) return false;
      previousDay = p.gameDay;
    }
    const price = upgradePrice(p.upgradeId as ClubDevelopment["purchases"][number]["upgradeId"], p.level);
    if (p.costEUR !== price.costEUR || p.energyCost !== price.energyCost) return false;
    levels[p.upgradeId] = p.level; previous = p.purchasedAt; return true;
  });
}
export function isCareerCondition(value: unknown): value is CareerCondition {
  return object(value) && value.version === 1 && integer(value.teamEnergy, 0, 99) && integer(value.updatedAt, 0, 8640000000000000) && (value.kind === "upgrade" || value.kind === "match");
}
