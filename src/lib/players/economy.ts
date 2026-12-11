import { allContracts, canSignAgain, type Departure } from "./contract-history";
import { contractBudgetWage, payrollSummary, type Payroll } from "../payroll";
import { staffFinances, type CoachingStaff } from "../coaching-staff-state";
import type { ClubEconomy } from "../../data/club-economy";
import type { ClubDevelopment } from "../../data/club-upgrades";
import { bandQuote, monthlyFromWeekly, PLAYER_PRICE_CONFIG } from "./pricing";
import type { OwnedContract, Player, Position } from "./types";

export const ECONOMY_MODEL_VERSION = "sbl-economy-3.0";
export const ECONOMY_CONFIG = {
  captainWageMultiplier: PLAYER_PRICE_CONFIG.captainWage,
  captainMarketValueMultiplier: PLAYER_PRICE_CONFIG.captainValue,
  contractMonths: 12, annualWageBudgetShare: .32, operatingReserveEUR: 120000, lowAvailableEUR: 25000,
};

export function quotePlayer(input: { overallRating: number; potential: number | null; birthDate: string | null; positions: Position[]; id?: string; pricingAdjustment?: { valueEUR: number; wageEUR: number }; captain?: { selected: boolean } }) {
  const quote = bandQuote(input.overallRating, input.captain?.selected ?? false);
  return { ...quote, marketValueEUR: quote.transferValue, monthlyWageEUR: monthlyFromWeekly(quote.weeklyWage), baseMonthlyWageEUR: monthlyFromWeekly(quote.baseWeeklyWageEUR), valuationProvisional: input.birthDate === null, contractMonths: ECONOMY_CONFIG.contractMonths };
}

export function financialSummary(career: { budgetEur: number; initialBudgetEur: number; contracts: OwnedContract[]; development?: ClubDevelopment; economy?: ClubEconomy; staff?: CoachingStaff; payroll?: Payroll; departed?: Departure[]; transferStartDay?: number; calendar?: { day: number } }) {
  const payroll = payrollSummary(career);
  const monthlyPayrollEUR = payroll?.active[0] ?? career.contracts.reduce((sum, c) => sum + c.monthlyWageEUR, 0);
  const committedWagesEUR = payroll?.remaining[0] ?? career.contracts.reduce((sum, c) => sum + c.monthlyWageEUR * c.contractMonths, 0);
  const monthlyWageCapacityEUR = Math.floor(career.initialBudgetEur * ECONOMY_CONFIG.annualWageBudgetShare / 12);
  const staff = staffFinances(career.staff, career.initialBudgetEur);
  return {
    ...staff,
    staffMonthlyPayrollEUR: payroll?.active[1] ?? staff.staffMonthlyPayrollEUR,
    staffCommittedWagesEUR: payroll?.remaining[1] ?? staff.staffCommittedWagesEUR,
    unpaidWagesEUR: payroll?.arrears.reduce((sum, amount) => sum + amount, 0) ?? 0,
    nextPayDay: payroll?.nextDay ?? null,
    nextPayrollEUR: payroll?.nextAmount ?? 0,
    matchRevenueEUR: career.economy?.settlements.reduce((sum, receipt) => sum + receipt.resultAwardEUR + receipt.appearanceEUR, 0) ?? 0,
    matchCostsEUR: career.economy?.settlements.reduce((sum, receipt) => sum + receipt.operatingCostEUR, 0) ?? 0,
    placementRevenueEUR: career.economy?.placement?.amountEUR ?? 0,
    budgetedMonthlyPayrollEUR: career.payroll ? career.contracts.reduce((sum, row) => sum + contractBudgetWage(career, row, career.payroll!.through), 0) : monthlyPayrollEUR,
    cashEUR: career.budgetEur, monthlyPayrollEUR, committedWagesEUR, monthlyWageCapacityEUR,
    operatingReserveEUR: ECONOMY_CONFIG.operatingReserveEUR,
    uncommittedCashEUR: career.budgetEur - committedWagesEUR - (payroll?.remaining[1] ?? staff.staffCommittedWagesEUR) - ECONOMY_CONFIG.operatingReserveEUR,
    totalUpgradeCostsEUR: career.development?.purchases.reduce((sum, purchase) => sum + purchase.costEUR, 0) ?? 0,
    totalSigningFeesEUR: allContracts(career).reduce((sum, c) => sum + c.signingFeeEUR, 0),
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
  if (!canSignAgain(career, player.id, career.calendar?.day ?? career.payroll?.through)) reasons.push("Opätovný podpis je možný až po uplynutí ochrannej lehoty.");
  if (current.unpaidWagesEUR > 0) reasons.push("Klub musí najskôr vyrovnať dlžné mzdy.");
  if (cashAfterEUR < 0) reasons.push("Na podpisový poplatok nemáš dostatok hotovosti.");
  const freeAfterEUR = current.uncommittedCashEUR - feeEUR - wagesEUR;
  if (freeAfterEUR < 0) reasons.push("Po podpise nezostane rezerva na všetky zmluvné mzdy a prevádzku.");
  if (current.budgetedMonthlyPayrollEUR + player.monthlyWageEUR > current.monthlyWageCapacityEUR) reasons.push("Podpis by prekročil udržateľný mesačný mzdový strop.");
  return {
    allowed: reasons.length === 0, reasons, feeEUR, wagesEUR, totalCostEUR: feeEUR + wagesEUR,
    cashAfterEUR, committedAfterEUR, payrollAfterEUR,
    freeAfterEUR,
  };
}
