import { findStaff, scoutSlots } from "../data/scouts";
import { monthDay } from "./payroll";
import { COACHING, COACHING_POSITIONS, findCoach } from "../data/coaching-staff";

/** The signed terms also serve as the single fee receipt. */
export type CoachContract = [coachId: string, signingFeeEUR: number, monthlyWageEUR: number, months: number, signedDay: number];
export type CoachingStaff = { version: 1; hires: CoachContract[]; expired?: CoachContract[] };

export const coachContractEnd = (row: CoachContract) => monthDay(row[4], row[3], true);
export const allStaffContracts = (staff?: CoachingStaff) => [...(staff?.expired ?? []), ...(staff?.hires ?? [])];

export function staffFinances(staff: CoachingStaff | undefined, initialBudgetEur: number) {
  const hires = staff?.hires ?? [];
  return {
    staffSigningFeesEUR: allStaffContracts(staff).reduce((total, row) => total + row[1], 0),
    staffMonthlyPayrollEUR: hires.reduce((total, row) => total + row[2], 0),
    staffCommittedWagesEUR: hires.reduce((total, row) => total + row[2] * row[3], 0),
    staffMonthlyCapacityEUR: Math.floor(initialBudgetEur * COACHING.pricing.annualWageBudgetShare / 12),
  };
}

export function validStaff(value: unknown, initialBudgetEur: number, day: number): value is CoachingStaff {
  if (!value || typeof value !== "object") return false;
  const staff = value as CoachingStaff;
  if (staff.version !== COACHING.catalogVersion || !Array.isArray(staff.hires)
    || staff.hires.length > COACHING_POSITIONS.length + scoutSlots || (staff.expired !== undefined && !Array.isArray(staff.expired))
    || !allStaffContracts(staff).length) return false;
  const terms = new Map<string, number>();
  const rows = allStaffContracts(staff);
  if (!rows.every(row => {
    if (!Array.isArray(row) || row.length !== 5 || typeof row[0] !== "string") return false;
    const coach = findStaff(row[0]);
    return !!coach && row[1] === coach.signingFeeEUR && row[2] === coach.monthlyWageEUR
      && row[3] === coach.contractMonths && Number.isSafeInteger(row[4]) && row[4] >= 0 && row[4] <= day;
  })) return false;
  for (const row of rows.sort((a, b) => a[4] - b[4])) {
    const role = findCoach(row[0])?.role ?? row[0];
    if (!findCoach(row[0]) && [...terms].filter(([key,end])=>key.startsWith("scout-") && end>row[4]).length>=scoutSlots) return false;
    if ((terms.get(role) ?? 0) > row[4]) return false;
    terms.set(role, coachContractEnd(row));
  }
  const activeRoles = new Set(staff.hires.map(row => findCoach(row[0])?.role ?? row[0]));
  return activeRoles.size === staff.hires.length && (staff.expired ?? []).every(row => coachContractEnd(row) <= day)
    && staffFinances(staff, initialBudgetEur).staffMonthlyPayrollEUR <= staffFinances(undefined, initialBudgetEur).staffMonthlyCapacityEUR;
}
