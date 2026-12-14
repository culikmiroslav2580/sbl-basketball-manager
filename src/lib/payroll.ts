import { allContracts, type Departure } from "./players/contract-history";
import type { CampaignCareer } from "./career-state";
import { allStaffContracts, type CoachingStaff } from "./coaching-staff-state";
import { isGameDay } from "./game-calendar";
import type { OwnedContract } from "./players/types";

const dayMs = 86_400_000;
type Payment = [day: number, players: number, staff: number];
export type Payroll = { version: 1; startDay: number; through: number; openingCashEUR: number; assumedPlayers?: string[]; payments: Payment[] };
type PayrollClub = { budgetEur: number; contracts: OwnedContract[]; departed?: Departure[]; staff?: CoachingStaff; payroll?: Payroll };
type Term = { start: number; months: number; rate: number; cutoff?: number; agreedDay?: number };
type Due = { day: number; amount: number };

function dateAt(day: number) { return new Date(day * dayMs); }

export function monthDay(day: number, months: number, anniversary: boolean) {
  const date = dateAt(day);
  const year = date.getUTCFullYear(), month = date.getUTCMonth() + months;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, anniversary ? Math.min(date.getUTCDate(), last) : 1) / dayMs;
}

export function contractualDay(value: string) {
  const day = Date.parse(value) / dayMs;
  // Timestamp-era records do not establish a virtual signing day.
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isGameDay(day) && dateAt(day).toISOString().slice(0, 10) === value
    ? day : undefined;
}

type Dates = { payroll?: Pick<Payroll, "startDay" | "assumedPlayers">; transferStartDay?: number };
export function playerTerms(club: Dates, row: OwnedContract, fallback: number): Term[] {
  const assumed = !row.generation && club.payroll?.assumedPlayers?.includes(row.playerId);
  const start = assumed ? fallback : contractualDay(row.signedAt) ?? fallback;
  const result: Term[] = [{ start, months: row.contractMonths, rate: row.monthlyWageEUR }];
  for (const extension of row.extensions ?? []) {
    const previous = result.at(-1)!;
    result.push({ start: monthDay(previous.start, previous.months, true), months: extension.months, rate: extension.wage, agreedDay: extension.day });
  }
  return result;
}

export function contractEnd(club: Dates, row: OwnedContract, day: number) {
  const term = playerTerms(club, row, club.payroll?.startDay ?? club.transferStartDay ?? day).at(-1)!;
  return monthDay(term.start, term.months, true);
}

export function currentWage(club: Dates, row: OwnedContract, day: number) {
  return playerTerms(club, row, club.payroll?.startDay ?? club.transferStartDay ?? day)
    .findLast(term => term.start <= day)?.rate ?? row.monthlyWageEUR;
}

export function contractBudgetWage(club: Dates, row: OwnedContract, day: number) {
  return Math.max(0, ...playerTerms(club, row, club.payroll?.startDay ?? club.transferStartDay ?? day)
    .filter(term => monthDay(term.start, term.months, true) > day).map(term => term.rate));
}

function terms(club: PayrollClub, startDay: number): [Term[], Term[]] {
  return [[...club.contracts.flatMap(row => playerTerms(club, row, startDay)), ...(club.departed ?? []).flatMap(row =>
    playerTerms(club, row.contract, startDay).map(term => ({ ...term, cutoff: row.day })))],
    allStaffContracts(club.staff).map(([, , rate, months, start]) => ({ start, months, rate }))];
}

export function wageSchedule({ start, months, rate, cutoff }: Term, startDay: number): Due[] {
  const schedule: Due[] = [];
  const expires = Math.min(monthDay(start, months, true), cutoff ?? Infinity);
  for (let month = 0; month < months; month++) {
    const from = monthDay(start, month, true), end = monthDay(start, month + 1, true);
    for (let left = Math.max(from, startDay); left < Math.min(end, expires);) {
      const nextMonth = monthDay(left, 1, false);
      const right = Math.min(end, nextMonth, expires);
      const accrued = (day: number) => Math.round(rate * (day - from) / (end - from));
      const amount = accrued(right) - accrued(left);
      // A contractual anniversary within a month accrues wages. Only the final
      // anniversary or the close of the calendar month triggers a payout.
      const day = Math.min(nextMonth, expires);
      if (amount > 0) schedule.push({ day, amount });
      left = right;
    }
  }
  return schedule;
}

const scheduleCache = new Map<string, Due[]>();
function schedules(groups: [Term[], Term[]], startDay: number) {
  return groups.map(group => group.flatMap(term => {
    const key = `${term.start}:${term.months}:${term.rate}:${term.cutoff ?? ""}:${startDay}`;
    let schedule = scheduleCache.get(key);
    if (!schedule) {
      schedule = wageSchedule(term, startDay);
      if (scheduleCache.size >= 4096) scheduleCache.clear();
      scheduleCache.set(key, schedule);
    }
    return schedule;
  }));
}

export function payrollSummary(club: PayrollClub, through = club.payroll?.through) {
  const book = club.payroll;
  if (!book || through === undefined) return null;
  const obligations = terms(club, book.startDay);
  const classified = schedules(obligations, book.startDay);
  const paid = [book.payments.reduce((sum, row) => sum + row[1], 0), book.payments.reduce((sum, row) => sum + row[2], 0)];
  const due = classified.map(rows => rows.reduce((sum, row) => sum + (row.day <= through ? row.amount : 0), 0));
  const remaining = classified.map((rows, index) => rows.reduce((sum, row) => sum + row.amount, 0) - paid[index]);
  const active = obligations.map(group => group.reduce((sum, term) =>
    sum + (term.start <= through && through < Math.min(monthDay(term.start, term.months, true), term.cutoff ?? Infinity) ? term.rate : 0), 0));
  const next = Math.min(...classified.flatMap(rows => rows.flatMap(row => row.day > through ? [row.day] : [])));
  const nextAmount = classified.flat().reduce((sum, row) => sum + (row.day === next ? row.amount : 0), 0);
  return { paid, remaining, arrears: due.map((amount, index) => amount - paid[index]), active, nextAmount, nextDay: Number.isFinite(next) ? next : null };
}

function openBook<T extends PayrollClub>(club: T, day: number): T {
  const assumedPlayers = club.contracts.filter(row => (contractualDay(row.signedAt) ?? day) > day).map(row => row.playerId);
  return { ...club, payroll: { version: 1, startDay: day, through: day, openingCashEUR: club.budgetEur,
    ...(assumedPlayers.length ? { assumedPlayers } : {}), payments: [] } };
}

export function initializeAccounting(career: CampaignCareer): CampaignCareer {
  if (career.payroll) return career;
  const day = career.calendar.day;
  const opened = openBook(career, day);
  return career.world ? { ...opened, world: { ...career.world, clubs: career.world.clubs.map(club => openBook(club, day)) } } : opened;
}

export function payClub<T extends PayrollClub>(club: T, day: number): T {
  const book = club.payroll;
  if (!book || day <= book.through) return club;
  if (day !== book.through + 1) throw new Error("Výplatné dni musia byť spracované postupne.");
  const { arrears } = payrollSummary(club, day)!;
  const players = Math.min(arrears[0], club.budgetEur);
  const staff = Math.min(arrears[1], club.budgetEur - players);
  return { ...club, budgetEur: club.budgetEur - players - staff, payroll: {
    ...book, through: day, payments: players || staff ? [...book.payments, [day, players, staff]] : book.payments,
  } };
}

export function paidWages(book?: Payroll) {
  return book?.payments.reduce((sum, [, players, staff]) => sum + players + staff, 0) ?? 0;
}

const money = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function validPayroll(club: PayrollClub, day: number, startDay?: number) {
  const book = club.payroll;
  if (book === undefined) return startDay === undefined;
  if (!book || book.version !== 1 || !isGameDay(book.startDay) || book.startDay > day || book.through !== day
    || (startDay !== undefined && startDay !== book.startDay)
    || !money(book.openingCashEUR) || !Array.isArray(book.payments) || book.payments.length > day - book.startDay) return false;
  const assumed = book.assumedPlayers;
  if (assumed !== undefined && (!Array.isArray(assumed) || new Set(assumed).size !== assumed.length
    || assumed.some(id => !allContracts(club).some(row => !row.generation && row.playerId === id && (contractualDay(row.signedAt) ?? 0) > book.startDay)))) return false;
  const obligations = terms(club, book.startDay);
  if (obligations.some(group => group.some(term => (term.agreedDay ?? term.start) > day || !Number.isSafeInteger(term.rate * Math.max(term.months, 31))))) return false;
  const ordered = schedules(obligations, book.startDay).map(rows => rows.sort((a, b) => a.day - b.day));
  let last = book.startDay;
  const allowed = [0, 0], paid = [0, 0], cursor = [0, 0];
  return book.payments.every(row => {
    if (!Array.isArray(row) || row.length !== 3 || !isGameDay(row[0]) || row[0] <= last || row[0] > day
      || !money(row[1]) || !money(row[2]) || !(row[1] || row[2])) return false;
    last = row[0];
    for (let i = 0; i < 2; i++) {
      const queue = ordered[i];
      while (queue[cursor[i]] && queue[cursor[i]].day <= last) allowed[i] += queue[cursor[i]++].amount;
      paid[i] += row[i + 1];
      if (!Number.isSafeInteger(paid[i]) || paid[i] > allowed[i]) return false;
    }
    return true;
  });
}
