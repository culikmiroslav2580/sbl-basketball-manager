import type { AttributeKey } from "../lib/players/types";

/** Ages are virtual model inputs. Regression is charged at the annual review. */
export const AGING = {
  version: 1,
  simulatedAge: [22, 32],
  yearDays: 365.2425,
  phases: [24, 31, 35],
  groups: {
    physical: { attributes: ["speed", "stamina", "blocking"], peak: 26, decline: 30, fast: 35, cap: 19, floor: 42, learning: [.80, .48, .24] },
    technical: { attributes: ["ballHandling", "passing"], peak: 29, decline: 35, fast: 40, cap: 9, floor: 46, learning: [.94, .73, .43] },
    intelligence: { attributes: ["basketballIQ", "teamwork"], peak: 34, decline: 42, fast: 47, cap: 4, floor: 50, learning: [1.08, .95, .65] },
    defense: { attributes: ["perimeterDefense", "interiorDefense", "rebounding"], peak: 28, decline: 33, fast: 38, cap: 14, floor: 44, learning: [.90, .60, .30] },
    shooting: { attributes: ["twoPointShooting", "threePointShooting", "freeThrows"], peak: 31, decline: 36, fast: 41, cap: 9, floor: 46, learning: [1, .77, .44] },
  },
  youthLearning: 1.14,
  minimumReviewGap: 90,
  guardSpeedEarlier: 1,
  centerStrengthLater: 1,
  protection: { gymPerLevel: .04, timeShare: 4, coachWeight: 1.2, cap: .45 },
  health: { decline: 32, capYears: 12, recoveryPerYear: .012, riskPerYear: .025, fatiguePerYear: .019, returnAfter: 36,
    returnScale: .015, highAfter: 35, highFitness: 76 },
  retirement: { earliest: 33, noticeDays: 45, scoreToNotify: 31, scoreToConfirm: 33, yearsWeight: 6, fitnessWeight: .20,
    lowMinutes: 21, minutesWeight: .5, quality: 78, qualityWeight: .32, declineWeight: 2, confidenceSpread: 9,
    maximumWindow: 460, reserveDomestic: 18, reserveOther: 12 },
  market: { youthAge: 26, veteranAge: 32, veteranStep: .018, high: .06, floor: -.23, notice: .09 },
  recruiting: { window: 8, youth: 11, star: 4, moneyball: 5, budget: 6, other: 2 },
} as const;

export const AGING_GROUPS = Object.values(AGING.groups);
export const agingGroup = (key: AttributeKey) => AGING_GROUPS.find(group => (group.attributes as readonly AttributeKey[]).includes(key));
