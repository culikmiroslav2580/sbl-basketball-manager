export const ACADEMY = {
  version: 1,
  capacities: [4, 6, 8, 10, 12],
  operatingFees: [350, 600, 850, 1200, 1550],
  operatingDays: 28,
  ages: [15, 16, 17, 18],
  domesticShare: 0.83,
  exitAge: 20,
  readyAge: 18,
  readyOverall: 57,
  xpPerLevel: 0.035,
  trainingRecoveryRate: 0.75,
} as const;

export const GRADUATION = {
  contractMonths: 18,
  minimumWage: 220,
  baseWageRating: 50,
  wagePerOverall: 14,
  wagePerPotentialPoint: 4,
  signingBonus: 400,
  holdingDays: 112,
} as const;
