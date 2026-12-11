import { COACHING, coachCatalog, findCoach, type CoachingRole } from "../data/coaching-staff";
import type { AIClub, Archetype } from "./ai-manager";
import { assessCoach, hireCoach } from "./coaching-staff";
import { offseason, seasonStart } from "./competition/season-period";

const policy: Record<Archetype, { priorities: readonly CoachingRole[]; quality: number; buffer: number }> = {
  star: { priorities: ["head", "shooting", "physio", "fitness"], quality: 87, buffer: 35000 },
  moneyball: { priorities: ["fitness", "shooting", "defense", "physio"], quality: 69, buffer: 60000 },
  youth: { priorities: ["youth", "fitness", "physio", "head"], quality: 87, buffer: 45000 },
  defensive: { priorities: ["defense", "physio", "fitness", "head"], quality: 80, buffer: 55000 },
  offensive: { priorities: ["shooting", "head", "fitness", "physio"], quality: 80, buffer: 55000 },
  balanced: { priorities: ["head", "physio", "shooting", "defense", "fitness", "youth"], quality: 64, buffer: 65000 },
  budget: { priorities: ["fitness", "physio", "head"], quality: 44, buffer: 180000 },
};

export function hireAIStaff(club: AIClub, day: number) {
  const offset = offseason(club, day) ? day - club.seasonAccounting!.throughDay : day - seasonStart(club);
  if (offset < COACHING.ai.firstDay || offset > COACHING.ai.lastDay
    || (offset - COACHING.ai.firstDay) % COACHING.ai.decisionInterval !== 0) return club;
  const { priorities, quality, buffer } = policy[club.manager.archetype];
  const occupied = new Set(club.staff?.hires.map(([id]) => findCoach(id)?.role));
  for (const role of priorities) {
    if (occupied.has(role)) continue;
    const candidates = coachCatalog.filter(coach => coach.role === role && coach.quality <= quality).reverse();
    const available = candidates.find(coach => {
      const offer = assessCoach(club, coach);
      return offer.allowed && offer.freeAfterEUR >= buffer;
    });
    if (available) return hireCoach(club, available.id, day);
  }
  return club;
}
