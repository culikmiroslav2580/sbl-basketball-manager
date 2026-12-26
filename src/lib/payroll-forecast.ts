import type { CampaignCareer } from "./career-state";
import { initializeAccounting, payrollSummary } from "./payroll";

export const FORECAST_DAYS = [30, 60, 90] as const;

/** Cash scenario for existing contractual wages only; no simulated income or new expenses. */
export function payrollForecast(career: CampaignCareer) {
  const state = initializeAccounting(career);
  const current = payrollSummary(state)!;
  return FORECAST_DAYS.map(days => {
    const day = career.calendar.day + days;
    const projected = payrollSummary(state, day)!;
    const playerEUR = Math.max(0, projected.arrears[0]);
    const staffEUR = Math.max(0, projected.arrears[1]);
    const totalEUR = playerEUR + staffEUR;
    return {
      days, day, playerEUR, staffEUR, totalEUR,
      existingArrearsEUR: current.arrears.reduce((sum, amount) => sum + amount, 0),
      cashAfterEUR: career.budgetEur - totalEUR,
      shortfallEUR: Math.max(0, totalEUR - career.budgetEur),
    };
  });
}
