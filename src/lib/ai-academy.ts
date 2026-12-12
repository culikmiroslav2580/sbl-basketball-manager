import { assessUpgrade, purchaseUpgrade } from "./club-development";
import type { AIClub, Archetype } from "./ai-manager";
import { financialSummary } from "./players/economy";
import { academyDay, academyLevel, operatingCost } from "./youth-academy";

const policy: Record<Archetype, [maxLevel: number, cashBuffer: number]> = {
  youth: [5, 40000],
  moneyball: [3, 90000],
  balanced: [2, 130000],
  defensive: [2, 160000],
  offensive: [2, 160000],
  star: [1, 200000],
  budget: [1, 250000],
};

export function aiAcademyDay(club: AIClub, day: number): AIClub {
  if (day % 14 === 0 && club.contracts.length >= 9) {
    const [maxLevel, buffer] = policy[club.manager.archetype];
    const level = academyLevel(club);
    if (level < maxLevel) {
      const prepared = {
        ...club,
        calendar: {
          day,
          teamEnergy: club.teamEnergy,
          version: 1 as const,
          matchDays: [],
        },
      };
      const quote = assessUpgrade(prepared, "academy");
      if (
        quote.allowed &&
        financialSummary(prepared).uncommittedCashEUR >=
          quote.costEUR + operatingCost(level + 1) + buffer
      ) {
        const { calendar, ...purchased } = purchaseUpgrade(
          prepared,
          "academy",
          level,
        );
        club = { ...purchased, teamEnergy: calendar.teamEnergy };
      }
    }
  }
  return academyDay(club, day);
}
