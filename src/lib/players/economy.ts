import { ageOn, stableHash } from "./ratings";
import type { OwnedContract, Player, Position } from "./types";

export const ECONOMY_MODEL_VERSION = "sbl-economy-2.1";
export const ECONOMY_CONFIG = {
  captainWageMultiplier: 1.30, captainMarketValueMultiplier: 1.15,
  baseValueEUR: 8000, valueGrowth: 1.065, ratingAnchor: 45,
  potentialPremium: .012, monthlyWageShare: .035, minimumMonthlyWageEUR: 300,
  contractMonths: 12, annualWageBudgetShare: .32, operatingReserveEUR: 120000,
  positionPremium: { PG: 1.06, SG: 1, SF: 1, PF: 1, C: 1.04 } as Record<Position, number>,
};

export function quotePlayer(input: { overallRating: number; potential: number; birthDate: string | null; positions: Position[]; id?: string; pricingAdjustment?: { valueEUR: number; wageEUR: number }; captain?: { selected: boolean } }) {
  const age = ageOn(input.birthDate);
  const ageFactor = age === null ? 1 : age < 24 ? 1.1 : age > 32 ? .85 : 1;
  const positionFactor = Math.max(...(input.positions.length ? input.positions : ["SF" as const]).map((p) => ECONOMY_CONFIG.positionPremium[p]));
  const value = ECONOMY_CONFIG.baseValueEUR * ECONOMY_CONFIG.valueGrowth ** (input.overallRating - ECONOMY_CONFIG.ratingAnchor)
    * ageFactor * positionFactor * (age === null ? 1 : 1 + Math.max(0, input.potential - input.overallRating) * ECONOMY_CONFIG.potentialPremium);
  // Identity variation is fictional negotiating demand. Rounding happens BEFORE captain premiums.
  const identityFactor = input.id ? .96 + (stableHash(`price:${input.id}`) % 801) / 10000 : 1;
  const baseMarketValueEUR = Math.max(1500, Math.round(value * identityFactor)) + (input.pricingAdjustment?.valueEUR ?? 0);
  const baseMonthlyWageEUR = Math.max(ECONOMY_CONFIG.minimumMonthlyWageEUR, Math.round(baseMarketValueEUR * ECONOMY_CONFIG.monthlyWageShare / 100) * 100) + (input.pricingAdjustment?.wageEUR ?? 0);
  const marketValueEUR = Math.round(baseMarketValueEUR * (input.captain?.selected ? ECONOMY_CONFIG.captainMarketValueMultiplier : 1));
  const monthlyWageEUR = Math.round(baseMonthlyWageEUR * (input.captain?.selected ? ECONOMY_CONFIG.captainWageMultiplier : 1));
  return { baseMarketValueEUR, baseMonthlyWageEUR, marketValueEUR, monthlyWageEUR, valuationProvisional: age === null, contractMonths: ECONOMY_CONFIG.contractMonths };
}

export function financialSummary(career: { budgetEur: number; initialBudgetEur: number; contracts: OwnedContract[] }) {
  const monthlyPayrollEUR = career.contracts.reduce((sum, c) => sum + c.monthlyWageEUR, 0);
  const committedWagesEUR = career.contracts.reduce((sum, c) => sum + c.monthlyWageEUR * c.contractMonths, 0);
  const monthlyWageCapacityEUR = Math.floor(career.initialBudgetEur * ECONOMY_CONFIG.annualWageBudgetShare / 12);
  return {
    cashEUR: career.budgetEur, monthlyPayrollEUR, committedWagesEUR, monthlyWageCapacityEUR,
    operatingReserveEUR: ECONOMY_CONFIG.operatingReserveEUR,
    uncommittedCashEUR: career.budgetEur - committedWagesEUR - ECONOMY_CONFIG.operatingReserveEUR,
    totalSigningFeesEUR: career.contracts.reduce((sum, c) => sum + c.signingFeeEUR, 0),
  };
}

export function signingAssessment(career: Parameters<typeof financialSummary>[0], player: Player) {
  const current = financialSummary(career);
  const feeEUR = player.marketValueEUR;
  const wagesEUR = player.monthlyWageEUR * player.contractMonths;
  const cashAfterEUR = current.cashEUR - feeEUR;
  const committedAfterEUR = current.committedWagesEUR + wagesEUR;
  const payrollAfterEUR = current.monthlyPayrollEUR + player.monthlyWageEUR;
  const reasons: string[] = [];
  if (career.contracts.some((c) => c.playerId === player.id)) reasons.push("Hráč už je na tvojej súpiske.");
  if (cashAfterEUR < 0) reasons.push("Na podpisový poplatok nemáš dostatok hotovosti.");
  if (cashAfterEUR - committedAfterEUR < ECONOMY_CONFIG.operatingReserveEUR) reasons.push("Po podpise nezostane rezerva na všetky zmluvné mzdy a prevádzku.");
  if (payrollAfterEUR > current.monthlyWageCapacityEUR) reasons.push("Podpis by prekročil udržateľný mesačný mzdový strop.");
  return {
    allowed: reasons.length === 0, reasons, feeEUR, wagesEUR, totalCostEUR: feeEUR + wagesEUR,
    cashAfterEUR, committedAfterEUR, payrollAfterEUR,
    freeAfterEUR: cashAfterEUR - committedAfterEUR - ECONOMY_CONFIG.operatingReserveEUR,
  };
}
