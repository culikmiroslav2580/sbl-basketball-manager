import { MAX_UPGRADE_LEVEL, upgradePrice, type UpgradeId } from "../data/club-upgrades";
import type { CampaignCareer } from "./career-state";
import { upgradeLevel } from "./club-bonuses";
import { financialSummary } from "./players/economy";
import { energySnapshot } from "./simulation/energy";
export function assessUpgrade(career: CampaignCareer, id: UpgradeId, now: number) {
  const level = upgradeLevel(career.development, id), targetLevel = level + 1;
  const price = upgradePrice(id, targetLevel);
  const energy = energySnapshot(career, now), finance = financialSummary(career);
  const reasons: string[] = [];
  if (level >= MAX_UPGRADE_LEVEL) reasons.push("Dosiahol si maximálny stupeň.");
  if (!Number.isSafeInteger(now) || now < 0 || now > 8640000000000000 || energy.clockProblem) reasons.push("Čas zariadenia je neplatný alebo sa vrátil späť.");
  if (finance.cashEUR < price.costEUR) reasons.push("Nemáš dostatok hotovosti.");
  if (finance.uncommittedCashEUR < price.costEUR) reasons.push("Po nákupe by nezostala rezerva na zmluvné mzdy a prevádzku.");
  if (energy.team < price.energyCost) reasons.push("Tím nemá dostatok energie. Počkaj na regeneráciu.");
  return { level, targetLevel, ...price, energy, cashAfter: career.budgetEur - price.costEUR, energyAfter: energy.team - price.energyCost, allowed: reasons.length === 0, reasons };
}
export function purchaseUpgrade(career: CampaignCareer, id: UpgradeId, expectedLevel: number, now = Date.now()): CampaignCareer {
  const quote = assessUpgrade(career, id, now);
  if (quote.level !== expectedLevel) throw new Error("Stupeň vylepšenia sa zmenil. Otvor aktuálnu ponuku.");
  if (!quote.allowed) throw new Error(quote.reasons.join(" "));
  const receipt = { upgradeId: id, level: quote.targetLevel, costEUR: quote.costEUR, energyCost: quote.energyCost, teamEnergyBefore: quote.energy.team, teamEnergyAfter: quote.energyAfter, purchasedAt: now, modelVersion: "club-1.0" as const };
  return { ...career, revision: career.revision + 1, budgetEur: quote.cashAfter,
    contracts: career.contracts.map(contract => ({ ...contract, fitness: quote.energy.players[contract.playerId] })),
    development: { version: 1, purchases: [...(career.development?.purchases ?? []), receipt] },
    condition: { version: 1, teamEnergy: quote.energyAfter, updatedAt: now, kind: "upgrade" },
  };
}
