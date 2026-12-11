export const TRANSFERS = {
  valuationDays: 14, offerDays: 7, offerLifetime: 6, holdingDays: 49, returnDays: 42, listingLimit: 3,
  levy: .08, minDemand: .22, maxDemand: .62, minimumOfferFactor: .62, maximumOfferFactor: .91, resaleCap: 1.35,
  releaseMonths: 1, extensionMonths: 6, extensionWindow: 185, extensionFeeRate: .65, maxExtensions: 3,
  marketCloseDay: 250, aiMinRoster: 9, aiSales: 3,
} as const;
