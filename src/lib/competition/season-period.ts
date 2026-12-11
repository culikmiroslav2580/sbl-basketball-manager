import { GAME_START_DAY, isGameDay } from "../game-calendar";
import type { SeasonOpening } from "./season-identity";

export type SeasonAccounting = {
  previousSeasonId: string; throughDay: number; sourceRevision: number; openingCashEUR: number;
};
export type SeasonPeriod = { seasonOpening?: SeasonOpening; seasonAccounting?: SeasonAccounting };
export const seasonStart = (team: SeasonPeriod) => team.seasonOpening?.startDay ?? GAME_START_DAY;
export const offseason = (team: SeasonPeriod, day: number) => !!team.seasonAccounting && day < seasonStart(team);
export function validPeriod(book: unknown, day: number, opening?: SeasonOpening): book is SeasonAccounting {
  if (!book || typeof book !== "object" || !opening || opening.ordinal < 2) return false;
  const { previousSeasonId, throughDay, sourceRevision, openingCashEUR } = book as SeasonAccounting;
  const year = opening.startYear - 1;
  return previousSeasonId === `${year}/${String(opening.startYear).slice(-2)}`
    && isGameDay(throughDay) && throughDay < opening.startDay && throughDay < day
    && Number.isSafeInteger(sourceRevision) && sourceRevision >= 0
    && Number.isSafeInteger(openingCashEUR) && openingCashEUR >= 0;
}
