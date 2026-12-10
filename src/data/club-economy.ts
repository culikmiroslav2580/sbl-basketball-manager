/** Fictional game-balance amounts, never actual league prize money or club costs. */
export const CLUB_ECONOMY = {
  version:"club-economy-1.0" as const,
  appearanceEUR:1500,winEUR:8000,lossEUR:2500,homeCostEUR:3500,awayCostEUR:2000,
  placementEUR:[150000,110000,85000,65000,50000,40000,32000,26000,22000,18000,15000] as readonly number[],
};
export type MatchSettlement={fixtureId:string;round:number;settledAt:number;resultAwardEUR:number;appearanceEUR:number;operatingCostEUR:number;netEUR:number};
export type PlacementSettlement={competitionId:string;rank:number;amountEUR:number;settledAt:number};
export type ClubEconomy={version:1;modelVersion:typeof CLUB_ECONOMY.version;startsAtRound:number;settlements:MatchSettlement[];placement?:PlacementSettlement};
