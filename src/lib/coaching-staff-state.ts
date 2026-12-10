import { COACHING, COACHING_POSITIONS, findCoach } from "../data/coaching-staff";

/** The signed terms also serve as the single fee receipt. */
export type CoachContract = [coachId: string, signingFeeEUR: number, monthlyWageEUR: number, months: number, signedDay: number];
export type CoachingStaff = { version: 1; hires: CoachContract[] };

export function staffFinances(staff: CoachingStaff | undefined, initialBudgetEur: number) {
  const hires = staff?.hires ?? [];
  return {
    staffSigningFeesEUR: hires.reduce((total, row) => total + row[1], 0),
    staffMonthlyPayrollEUR: hires.reduce((total, row) => total + row[2], 0),
    staffCommittedWagesEUR: hires.reduce((total, row) => total + row[2] * row[3], 0),
    staffMonthlyCapacityEUR: Math.floor(initialBudgetEur * COACHING.pricing.annualWageBudgetShare / 12),
  };
}

export function validStaff(value: unknown, initialBudgetEur: number, day: number): value is CoachingStaff {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== COACHING.catalogVersion
    || !("hires" in value) || !Array.isArray(value.hires) || value.hires.length < 1 || value.hires.length > COACHING_POSITIONS.length) return false;
  const roles = new Set<string>();
  let lastDay = 0;
  let payroll = 0;
  for (const row of value.hires) {
    if (!Array.isArray(row) || row.length !== 5 || typeof row[0] !== "string") return false;
    const coach = findCoach(row[0]);
    if (!coach || roles.has(coach.role) || row[1] !== coach.signingFeeEUR || row[2] !== coach.monthlyWageEUR
      || row[3] !== coach.contractMonths || !Number.isSafeInteger(row[4]) || row[4] < lastDay || row[4] > day) return false;
    roles.add(coach.role);
    lastDay = row[4];
    payroll += row[2];
  }
  return payroll <= staffFinances(undefined, initialBudgetEur).staffMonthlyCapacityEUR;
}
