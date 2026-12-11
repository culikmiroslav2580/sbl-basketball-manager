export const CURRENT_ECONOMY_RULES = 2 as const;
export type EconomyRules = typeof CURRENT_ECONOMY_RULES;
export type EconomyRuleState = { economyRules?: EconomyRules };

export const MARKET_RULES = {
  1: { levy: .08, offerMin: .62, offerMax: .91, resaleCap: 1.35, rightsDays: 250, demandBase: .22,
    demandCap: .62, demandDivisor: 180000, ovrGain: .027, attributeGain: .0014,
    valueMin: .65, valueMax: 1.85 },
  2: { levy: .06, offerMin: .74, offerMax: 1.02, resaleCap: 2.15, rightsDays: 155, demandBase: .20,
    demandCap: .58, demandDivisor: 200000, ovrGain: .105, attributeGain: .0145,
    valueMin: .65, valueMax: 2.4 },
} as const;

export const ECONOMY_CALIBRATION = {
  listedHoldingCap: .98,
  developmentCap: 180,
  domestic: { signing: .05, wages: 0, rights: .15, qualityFloor: 60, qualityRange: 18, thinPositionPool: 8, positionRelief: .7 },
  valuation: { potential: .007, age: .006, performance: .003, minutes: .005, form: .0015, injured: .13,
    neutralSamples: 4, contextFloor: -.15, contextCeiling: .12, wageFromGrowth: .25, wageMin: .85, wageMax: 1.5 },
  ticket: { fanNeutral: 800, fanScale: .000035, formNeutral: 50, formScale: .00036,
    derbyDiscount: .006, postseasonDiscount: .007, minimumElasticity: .081, maximumElasticity: .153 },
  ai: { reviewWeeks: 3, protectedMinutes: 21, starOVR: 80, youthUpside: .65, youthRealization: .57, youthMinGain: 24,
    moneyballPotential: .28, budgetWageMonths: 3, saleFloor: .46, rotationGain: .7, highValueReserve: .86 },
} as const;

export const marketRules = (state: EconomyRuleState) => MARKET_RULES[state.economyRules ?? 1];
