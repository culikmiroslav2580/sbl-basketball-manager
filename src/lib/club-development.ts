import { MAX_UPGRADE_LEVEL, upgradePrice, type UpgradeId } from "../data/club-upgrades";
import type { CampaignCareer } from "./career-state";
import { upgradeLevel } from "./club-bonuses";
import { financialSummary } from "./players/economy";
import { gameActionTime } from "./game-calendar";
import { energySnapshot } from "./simulation/energy";

type UpgradeClub = Parameters<typeof financialSummary>[0] & Pick<CampaignCareer, "calendar" | "condition" | "simulation" | "revision">;

export function assessUpgrade(career: UpgradeClub, id: UpgradeId) {
  const level = upgradeLevel(career.development, id), targetLevel = level + 1;
  const price = upgradePrice(id, targetLevel);
  const energy = energySnapshot(career), finance = financialSummary(career);
  const reasons: string[] = [];
  if (finance.unpaidWagesEUR > 0) reasons.push("Klub musí najskôr vyrovnať dlžné mzdy.");
  if (level >= MAX_UPGRADE_LEVEL) reasons.push("Dosiahol si maximálny stupeň.");
  if (finance.cashEUR < price.costEUR) reasons.push("Nemáš dostatok hotovosti.");
  if (finance.uncommittedCashEUR < price.costEUR) reasons.push("Po nákupe by nezostala rezerva na zmluvné mzdy a prevádzku.");
  if (energy.team < price.energyCost) reasons.push("Tím nemá dostatok energie. Posuň herný deň.");
  return { level, targetLevel, ...price, energy, cashAfter: career.budgetEur - price.costEUR, energyAfter: energy.team - price.energyCost, allowed: reasons.length === 0, reasons };
}
export function purchaseUpgrade<T extends UpgradeClub>(career: T, id: UpgradeId, expectedLevel: number): T {
  const quote = assessUpgrade(career, id);
  if (quote.level !== expectedLevel) throw new Error("Stupeň vylepšenia sa zmenil. Otvor aktuálnu ponuku.");
  if (!quote.allowed) throw new Error(quote.reasons.join(" "));
  const now = gameActionTime(career);
  const receipt = { upgradeId: id, level: quote.targetLevel, costEUR: quote.costEUR, energyCost: quote.energyCost, teamEnergyBefore: quote.energy.team, teamEnergyAfter: quote.energyAfter, purchasedAt: now, gameDay: career.calendar.day, modelVersion: "club-1.0" as const };
  return { ...career, revision: career.revision + 1, budgetEur: quote.cashAfter,
    calendar: { ...career.calendar, teamEnergy: quote.energyAfter },
    development: { version: 1, purchases: [...(career.development?.purchases ?? []), receipt] },
    condition: { version: 1, teamEnergy: quote.energyAfter, updatedAt: now, kind: "upgrade" },
  };
}
