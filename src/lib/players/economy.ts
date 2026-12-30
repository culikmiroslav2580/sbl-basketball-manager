import { exclusiveMarket, draftMarket, EXCLUSIVE_ROSTER_CAP, otherClubOwner, retiredInWorld, type MarketContext } from "./market-ownership";
import { generatedInCareer, resolveCatalogPlayer, resolveContractPlayer, type GenerationContext } from "./generation";
import { gameForeignStatus, MATCHDAY_RULES } from "./roster";
import { hasRetired } from "./lifecycle";
import type { SeasonPeriod } from "../competition/season-period";
import { type EconomyRuleState } from "../../data/economy-calibration";
import { playerSigningTerms } from "./domestic-value";
import { allContracts, canSignAgain, type Departure } from "./contract-history";
import { contractBudgetWage, payrollSummary, type Payroll } from "../payroll";
import { staffFinances, type CoachingStaff } from "../coaching-staff-state";
import type { ClubEconomy } from "../../data/club-economy";
import type { ClubDevelopment } from "../../data/club-upgrades";
import { PLAYER_PRICE_CONFIG } from "./pricing";
import type { OwnedContract, Player } from "./types";

export const ECONOMY_MODEL_VERSION = "sbl-economy-3.0";
export const ECONOMY_CONFIG = {
  captainWageMultiplier: PLAYER_PRICE_CONFIG.captainWage,
  captainMarketValueMultiplier: PLAYER_PRICE_CONFIG.captainValue,
  contractMonths: PLAYER_PRICE_CONFIG.contractMonths, annualWageBudgetShare: .32, operatingReserveEUR: 120000, lowAvailableEUR: 25000,
};

export { quotePlayer } from "./pricing";

export function financialSummary(career: EconomyRuleState & SeasonPeriod & { budgetEur: number; initialBudgetEur: number; contracts: OwnedContract[]; development?: ClubDevelopment; economy?: ClubEconomy; staff?: CoachingStaff; payroll?: Payroll; departed?: Departure[]; transferStartDay?: number; calendar?: { day: number } }) {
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

export function signingAssessment(career: Parameters<typeof financialSummary>[0] & GenerationContext & MarketContext, player: Player, terms?: { feeEUR?: number; wagePremium?: number }) {
  if (player.id.startsWith("gen1-") && generatedInCareer(career,player.id)) player = resolveCatalogPlayer(player.id)!;
  const current = financialSummary(career);
  const base = playerSigningTerms(career, player);
  const feeEUR = terms?.feeEUR ?? base.feeEUR;
  const monthlyWageEUR = Math.ceil(base.monthlyWageEUR * (100 + (terms?.wagePremium ?? 0)) / 100);
  const wagesEUR = monthlyWageEUR * player.contractMonths;
  const cashAfterEUR = current.cashEUR - feeEUR;
  const committedAfterEUR = current.committedWagesEUR + wagesEUR;
  const payrollAfterEUR = current.monthlyPayrollEUR + monthlyWageEUR;
  const reasons: string[] = [];
  if (player.id.startsWith("youth1:")) reasons.push("Odchovanci podpisujú prvú zmluvu cez vlastnú akadémiu.");
  if (player.id.startsWith("gen1-") && !generatedInCareer(career,player.id)) reasons.push("Talent nepatrí do hráčskeho trhu tejto kariéry.");
  if (exclusiveMarket(career)&&career.contracts.length>=EXCLUSIVE_ROSTER_CAP) reasons.push("Klub už má 12 hráčov pod zmluvou.");
  if (draftMarket(career)&&gameForeignStatus(player)!=="domestic"&&career.contracts.filter(row=>gameForeignStatus(resolveContractPlayer(row))!=="domestic").length>=MATCHDAY_RULES.maximumForeignPlayers) reasons.push("Klub už využíva všetkých šesť miest pre zahraničných hráčov.");
  if (career.contracts.some((c) => c.playerId === player.id)) reasons.push("Hráč už je na tvojej súpiske.");
  if (otherClubOwner(career,player.id)) reasons.push("Hráč má platnú zmluvu s iným klubom v tejto kariére.");
  if (retiredInWorld(career,player.id)) reasons.push("Hráč ukončil kariéru v tomto hernom svete.");
  if (hasRetired(career, player.id)) reasons.push("Hráč v tomto klube ukončil hernú kariéru.");
  else if (!canSignAgain(career, player.id, career.calendar?.day ?? career.payroll?.through)) reasons.push("Opätovný podpis je možný až po uplynutí ochrannej lehoty.");
  if (current.unpaidWagesEUR > 0) reasons.push("Klub musí najskôr vyrovnať dlžné mzdy.");
  if (cashAfterEUR < 0) reasons.push("Na podpisový poplatok nemáš dostatok hotovosti.");
  const freeAfterEUR = current.uncommittedCashEUR - feeEUR - wagesEUR;
  if (freeAfterEUR < 0) reasons.push("Po podpise nezostane rezerva na všetky zmluvné mzdy a prevádzku.");
  if (current.budgetedMonthlyPayrollEUR + monthlyWageEUR > current.monthlyWageCapacityEUR) reasons.push("Podpis by prekročil udržateľný mesačný mzdový strop.");
  return {
    allowed: reasons.length === 0, reasons, feeEUR, monthlyWageEUR, wagesEUR, totalCostEUR: feeEUR + wagesEUR,
    cashAfterEUR, committedAfterEUR, payrollAfterEUR,
    freeAfterEUR,
  };
}
