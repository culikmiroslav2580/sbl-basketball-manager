export const COMMERCIAL = {
  initialFans: 800, minFans: 350, maxFans: 1800, initialReputation: 50, minReputation: 25, maxReputation: 85,
  initialForm: 50, formWeight: .2, neutralStar: 60, ratingThreshold: 65, stars: 3,
  capacity: 900, arenaSeats: 80, initialTicket: 7, minTicket: 3, maxTicket: 15,
  ticketReference: 7, elasticity: .115, fanDemand: .34, opponentDemand: 2, formDemand: 2,
  phaseDemand: { preparation: .85, league: 1, "play-in": 1.1, quarterfinal: 1.16, semifinal: 1.25, final: 1.45 },
  derbyDemand: 1.15, promotionDemand: 1.12, sportEvent: { win: 17, loss: -12, derby: 1.25, form: .24, star: .3,
    rank: 1.3, neutralRank: 6, arena: 2, promotion: 5, maxChange: 44, reputationStep: 1, eliteForm: 72, poorForm: 28 },
  merchandise: { minAttendance: 50, attendanceDemand: .055, fanDemand: .012, starDemand: .45, formDemand: .12,
    winDemand: 5, promoDemand: 1.26, retail: 14, unitCost: 8, overhead: 145, maxUnits: 120 },
  marketing: { cost: 2000, days: 28, cooldown: 35, aiMinCash: 120000, aiForm: 54 },
  offers: { rotation: 28, termPeriods: { guaranteed: 6, performance: 5, ambitious: 6 },
    main: { base: 1550, tier: 110, bonus: 1200 }, local: { base: 520, tier: 52, bonus: 410 },
    baseMultiplier: { guaranteed: 1, performance: .72, ambitious: .56 }, tierMinimum: 1, tierMaximum: 6,
    reputationFactor: .5, fanFactor: .35, formFactor: .15, fanScale: 20,
    winTarget: { guaranteed: 0, performance: 6, ambitious: 9 }, bonuses: { wins: 1, playoffs: .8, final: 2.6, title: 5.2 },
    lastSigningDay: 245, offerTierVariation: 1 },
  ai: {
    budget: { ticket: 8, weights: [1, .10, .02] }, star: { ticket: 10, weights: [.7, 1, .85] },
    moneyball: { ticket: 9, weights: [1, .88, .42] }, defensive: { ticket: 8, weights: [1, .68, .28] },
    offensive: { ticket: 10, weights: [.75, .9, .65] }, youth: { ticket: 7, weights: [1, .86, .38] },
    balanced: { ticket: 9, weights: [1, .74, .40] },
  },
} as const;

export const sponsorStyles = ["guaranteed", "performance", "ambitious"] as const;
export type SponsorStyle = typeof sponsorStyles[number];
export type SponsorSlot = "main" | "local";
export type SponsorBonus = "wins" | "playoffs" | "final" | "title";

export const sponsorCatalog = ([
  ["main", ["Virelton Energo", "Novastrum Optika", "Zoravex Mobilita", "Plynoris Nástroje", "Lumivra Technika", "Akvorel Servis",
    "Kovastel Systémy", "Nerivox Dáta", "Horalux Materiály", "Zelvaris Stavby", "Montavion Energia", "Quantavyr Logistika",
    "Ternavolt Batérie", "Solmira Optika", "Auronex Prenájom", "Veltrona Siete", "Cendavor Diagnostika", "Brevanta Transport"]],
  ["local", ["Medorík Pekáreň", "Kamenivá Dielňa", "Hrejovka Kaviareň", "Pavlora Bicykle", "Škoravka Bistro", "Ľadovír Nápoje",
    "Mlynorík Potraviny", "Kreslivá Tlač", "Kvetorík", "Bystravka Obuv", "Makovnír Dvor", "Hlinavár Keramika",
    "Strunavír Hudba", "Hroznovar Džúsy", "Vŕbovír Knihy", "Meďorík Remeslá", "Tvarolík Náradie", "Orieškový Kompas"]],
] as const).flatMap(([slot, names]) => names.map((name, index) => {
  const style = sponsorStyles[index % sponsorStyles.length], tier = Math.floor(index / sponsorStyles.length) + COMMERCIAL.offers.tierMinimum;
  const price = COMMERCIAL.offers[slot];
  const recurringEUR = Math.round((price.base + price.tier * tier) * COMMERCIAL.offers.baseMultiplier[style]);
  const baseBonus = price.bonus + price.tier * tier;
  const targets = COMMERCIAL.offers.bonuses;
  return { id: `fictional-v1-${slot}-${index + 1}`, slot, name, tier, style, recurringEUR,
    duration: COMMERCIAL.offers.rotation * COMMERCIAL.offers.termPeriods[style],
    winTarget: COMMERCIAL.offers.winTarget[style],
    bonuses: {
      wins: style === "guaranteed" ? 0 : Math.round(baseBonus * targets.wins),
      playoffs: style === "guaranteed" ? 0 : Math.round(baseBonus * targets.playoffs),
      final: style === "ambitious" ? Math.round(baseBonus * targets.final) : 0,
      title: style === "ambitious" ? Math.round(baseBonus * targets.title) : 0,
    } };
}));
export type Sponsor = typeof sponsorCatalog[number];
export const sponsorsById = new Map(sponsorCatalog.map(item => [item.id, item]));
