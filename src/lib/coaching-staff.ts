import { COACHING, type Coach, findCoach } from "../data/coaching-staff";
import { financialSummary } from "./players/economy";
import { isGameDay } from "./game-calendar";
import type { CoachContract, CoachingStaff } from "./coaching-staff-state";

type StaffClub = Parameters<typeof financialSummary>[0] & { revision: number };

export function assessCoach(club: Parameters<typeof financialSummary>[0], coach: Coach) {
  const finance = financialSummary(club);
  const commitment = coach.monthlyWageEUR * coach.contractMonths;
  const freeAfterEUR = finance.uncommittedCashEUR - coach.signingFeeEUR - commitment;
  const reasons: string[] = [];
  if (finance.unpaidWagesEUR > 0) reasons.push("Klub musí najskôr vyrovnať dlžné mzdy.");
  if (club.staff?.hires.some(([id]) => findCoach(id)?.role === coach.role)) reasons.push("Táto pozícia je už obsadená.");
  if (finance.staffMonthlyPayrollEUR + coach.monthlyWageEUR > finance.staffMonthlyCapacityEUR)
    reasons.push("Podpis by prekročil samostatný mzdový strop personálu.");
  if (freeAfterEUR < 0) reasons.push("Po podpise by hotovosť nepokryla zmluvné mzdy a prevádzkovú rezervu.");
  return { allowed: reasons.length === 0, reasons, freeAfterEUR, commitment };
}

export function hireCoach<T extends StaffClub>(club: T, coachId: string, day: number): T {
  if (!isGameDay(day) || day < (club.staff?.hires.at(-1)?.[4] ?? 0)) throw new Error("Neplatný deň podpisu.");
  const coach = findCoach(coachId);
  if (!coach) throw new Error("Tréner nie je v katalógu.");
  const quote = assessCoach(club, coach);
  if (!quote.allowed) throw new Error(quote.reasons.join(" "));
  const contract: CoachContract = [coach.id, coach.signingFeeEUR, coach.monthlyWageEUR, coach.contractMonths, day];
  const staff: CoachingStaff = { version: COACHING.catalogVersion, hires: [...(club.staff?.hires ?? []), contract] };
  return { ...club, staff, budgetEur: club.budgetEur - coach.signingFeeEUR, revision: club.revision + 1 };
}
