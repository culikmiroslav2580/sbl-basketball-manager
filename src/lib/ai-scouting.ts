import { findScout, scouts } from "../data/scouts";
import type { AIClub } from "./ai-manager";
import { coachContractEnd } from "./coaching-staff-state";
import { financialSummary } from "./players/economy";
import { careerCatalog } from "./players/generation";
import { playerAge } from "./players/lifecycle-age";
import {
  activeScouts,
  completeReports,
  duration,
  hireScout,
  latest,
  levels,
  orderReport,
  visiblePlayer,
} from "./scouting";

export function scoutDay(team: AIClub, day: number) {
  let club = completeReports(team, day);
  if (!club.generation || day % 21 || club.contracts.length < 8) return club;
  const style = club.manager.archetype;
  const level =
    style === "budget" ? 0 : style === "star" || style === "youth" ? 2 : 1;
  const finance = financialSummary(club);
  if (
    finance.unpaidWagesEUR ||
    finance.uncommittedCashEUR <
      (style === "budget" ? 220000 : 30000) + levels[level].cost
  )
    return club;
  const candidates = careerCatalog(club).filter(
    (p) =>
      p.generated &&
      !latest(club, p.id) &&
      !club.contracts.some((c) => c.playerId === p.id),
  );
  const ranked = candidates
    .map((p) => {
      const view = visiblePlayer(club, p);
      const score =
        style === "youth"
          ? view.scoutRange![2] - 2 * playerAge(p, day).age
          : style === "moneyball"
            ? view.overallRating / Math.max(1, p.marketValueEUR)
            : view.overallRating;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score);
  if (!ranked.length || club.scouting?.tasks.some((t) => !t.report))
    return club;
  if (!activeScouts(club).length) {
    const s =
      scouts[
        style === "budget"
          ? 5
          : style === "youth"
            ? 20
            : style === "moneyball"
              ? 10
              : style === "star"
                ? 21
                : 11
      ];
    if (
      finance.staffMonthlyPayrollEUR + s.monthlyWageEUR >
      finance.staffMonthlyCapacityEUR
    )
      return club;
    club = hireScout(club, s.id, day);
  }
  const row = activeScouts(club)[0];
  return day + duration(club, findScout(row[0])!, level) < coachContractEnd(row)
    ? orderReport(club, ranked[0].p.id, row[0], level, day)
    : club;
}
