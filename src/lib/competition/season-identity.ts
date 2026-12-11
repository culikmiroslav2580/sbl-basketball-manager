import type { CampaignCareer } from "../career-state";
import { GAME_START_DAY, isGameDay } from "../game-calendar";

export type SeasonOpening = { ordinal: number; startYear: number; endYear: number; startDay: number };
export type SeasonIdentity = SeasonOpening & {
  seasonId: string; endDay: number | null; status: "active" | "completed";
  competition: { league: number; postseason: number }; economy: 1 | 2;
};

export function validSeasonOpening(value: unknown): value is SeasonOpening {
  if (!value || typeof value !== "object") return false;
  const opening = value as SeasonOpening;
  return Number.isSafeInteger(opening.ordinal) && opening.ordinal > 0
    && Number.isInteger(opening.startYear) && opening.startYear >= 2026 && opening.startYear < 9999
    && opening.endYear === opening.startYear + 1 && isGameDay(opening.startDay);
}

export function careerSeason(career: CampaignCareer, endDay: number | null = null): SeasonIdentity {
  const year = Number(/^(\d{4})\//.exec(career.season)?.[1]) || new Date(GAME_START_DAY * 86400000).getUTCFullYear();
  const opening = career.seasonOpening ?? { ordinal: 1, startYear: year, endYear: year + 1, startDay: GAME_START_DAY };
  return { ...opening, seasonId: career.season, endDay, status: endDay === null ? "active" : "completed",
    competition: { league: career.league?.version ?? 1, postseason: career.postseason?.version ?? 1 },
    economy: career.economyRules ?? 1 };
}
