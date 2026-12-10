export const PLAYER_ROLES = [
  { label: "Hviezda", minutes: 28, lastRank: 1 },
  { label: "Základná päťka", minutes: 22, lastRank: 5 },
  { label: "Rotácia", minutes: 12, lastRank: 9 },
  { label: "Náhradník", minutes: 5, lastRank: 11 },
  { label: "Rozvojový hráč", minutes: 0, lastRank: Infinity },
] as const;

export const INJURY_LEVELS = [
  { label: "Ľahké", days: [2, 5], weight: .78, returnDays: 2, recoveryRate: .85 },
  { label: "Stredné", days: [6, 12], weight: .18, returnDays: 3, recoveryRate: .7 },
  { label: "Vážne", days: [13, 25], weight: .04, returnDays: 5, recoveryRate: .55 },
] as const;

export const WELLBEING = {
  version: 1,
  neutral: 50,
  ratingLimit: 5,
  injuryHistoryLimit: 5,
  form: {
    idleGraceDays: 3, dailyDecay: 2, minutesPrior: 12, referenceMinutes: 30,
    weights: {
      PG: [1, 2.4, .65, 1.8, .8, 1.65],
      SG: [1.2, 1.7, .8, 1.7, .9, 1.5],
      SF: [1, 1.4, 1.1, 1.65, 1.3, 1.4],
      PF: [.9, 1.2, 1.5, 1.5, 1.7, 1.35],
      C: [.85, 1, 1.65, 1.4, 2, 1.4],
    },
    baseline: { PG: 22, SG: 22, SF: 23, PF: 23, C: 24 },
    freeThrowAttemptWeight: .44, efficiencyWeight: 1.5, qualityScale: 2.1, roleMinutesScale: .42, roleMinutesLimit: 8,
    newestWeight: 2,
  },
  morale: {
    dailyDecay: 1, resultImpact: 2, maxMinutesImpact: 5, minutesScale: .32,
    omittedGrace: 2, maxOmittedStreak: 8, maxOmittedImpact: 3, meaningfulChange: 3,
    minTarget: 24, maxTarget: 76, adjustmentRate: .22, minutesPace: 3,
  },
  performance: {
    formScale: .045, moraleScale: .035, cap: 3,
    attributes: ["twoPointShooting", "threePointShooting", "ballHandling", "passing",
      "perimeterDefense", "interiorDefense", "rebounding", "basketballIQ"],
    aiRotationWeight: 1.5,
  },
  load: { max: 100, dailyDecay: 12, facilityDecay: 1, matchPerMinute: .75, training: { low: 4, medium: 9, high: 22 }, extraRecovery: 6 },
  injury: {
    matchBase: .0038, trainingBase: { low: .00014, medium: .00024, high: .00058 },
    matchReferenceMinutes: 30, matchExposureCap: 1.5, fitnessThreshold: 92, fitnessRiskScale: .035,
    loadThreshold: 18, loadRiskScale: .018, returnRisk: .35,
    maxProbability: .025, facilityProtection: .09, facilityHealing: .07,
    minimumDays: 1, returningFitnessCap: 91,
  },
  ai: { restLoad: 57, lowMorale: 38, returnRotationPenalty: 10 },
  forfeitScore: 20,
} as const;
