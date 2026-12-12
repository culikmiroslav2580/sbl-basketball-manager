import { stableHash } from "../lib/players/ratings";

export const COACHING_ROLES = {
  head: { name: "Hlavný tréner", title: "Head Coach", specialty: "Príprava mužstva", skills: ["Herná príprava", "Vedenie tímu"],
    effect: "Viac tímovej energie pri vstupe do zápasového dňa a miernejšia reakcia morálky na prehru.", price: 1.12, callSign: "Atlas" },
  shooting: { name: "Tréner streľby", title: "Shooting Coach", specialty: "Strelecká technika", skills: ["Technika streľby", "Metodika nácviku"],
    effect: "Viac XP v streleckej časti tréningu.", price: 1, callSign: "Prizma" },
  defense: { name: "Tréner obrany", title: "Defensive Coach", specialty: "Obrana a doskok", skills: ["Obranná technika", "Metodika nácviku"],
    effect: "Viac XP v obrannej a doskokovej časti tréningu.", price: 1, callSign: "Bastion" },
  fitness: { name: "Kondičný tréner", title: "Fitness Coach", specialty: "Riadenie záťaže", skills: ["Kondičná príprava", "Dávkovanie záťaže"],
    effect: "Nižšia spotreba kondície pri tréningu.", price: .95, callSign: "Tempo" },
  physio: { name: "Fyzioterapeut", title: "Physiotherapist", specialty: "Regenerácia a návrat", skills: ["Regenerácia", "Rekonvalescencia"],
    effect: "Lepšia denná obnova kondície, nižšie herné riziko a kratšia absencia.", price: 1.06, callSign: "Relé" },
  youth: { name: "Tréner rozvoja mladých", title: "Youth Development Coach", specialty: "Individuálny rozvoj do 23 rokov", skills: ["Individuálny rozvoj", "Mentoring"],
    effect: "Viac tréningových XP vo vývojovej fáze do 23 rokov podľa doloženého veku alebo simulovanej fázy.", price: .94, callSign: "Horizont" },
} as const;

export type CoachingRole = keyof typeof COACHING_ROLES;
export const COACHING_POSITIONS = Object.keys(COACHING_ROLES) as CoachingRole[];

export const COACHING = {
  catalogVersion: 1,
  qualities: [34, 39, 44, 49, 54, 59, 64, 69, 74, 80, 87, 94],
  pricing: { feeBase: 650, feeCurve: .92, wageBase: 105, wageCurve: .134, startingQuality: 30,
    feeStep: 50, wageStep: 5, contractMonths: 12, annualWageBudgetShare: .10 },
  effects: {
    qualityFloor: 30, qualitySpan: 69, minStrength: .23, shootingXP: .20, defenseXP: .20,
    youthXP: .17, fitnessDiscount: .25, physioRecovery: 4, physioProtection: .23, physioHealing: .24,
    headPreparation: 4, headLossBuffer: .50, headNeutralRecovery: 2,
    totalTrainingXP: .34, totalFatigueDiscount: .35, totalProtection: .55, totalHealing: .48,
    totalPersonalRecoveryBonus: 13,
  },
  ai: { firstDay: 70, lastDay: 150, decisionInterval: 8 },
} as const;

export type Coach = {
  id: string;
  name: string;
  role: CoachingRole;
  quality: number;
  attributes: readonly [number, number];
  signingFeeEUR: number;
  monthlyWageEUR: number;
  contractMonths: number;
};

export function coachQuote(role: CoachingRole, quality: number) {
  const p = COACHING.pricing;
  const curve = Math.max(0, quality - p.startingQuality) ** 2;
  const specialty = COACHING_ROLES[role].price;
  return {
    signingFeeEUR: Math.round((p.feeBase + curve * p.feeCurve) * specialty / p.feeStep) * p.feeStep,
    monthlyWageEUR: Math.round((p.wageBase + curve * p.wageCurve) * specialty / p.wageStep) * p.wageStep,
    contractMonths: p.contractMonths,
  };
}

/** Fixed IDs and fictional callsigns. No coach in this catalog represents a real person. */
export const coachCatalog: readonly Coach[] = COACHING_POSITIONS.flatMap(role =>
  COACHING.qualities.map((quality, index) => {
    const serial = String(index + 1).padStart(2, "0");
    const id = `sim-coach-v1-${role}-${serial}`;
    const variation = stableHash(id) % 13 - 6;
    const attribute = (value: number) => Math.max(1, Math.min(99, value));
    return { id, name: `${COACHING_ROLES[role].callSign} ${serial}`, role, quality,
      attributes: [attribute(quality + variation), attribute(quality - Math.round(variation / 2))] as const,
      ...coachQuote(role, quality) };
  }));

const byId = new Map(coachCatalog.map(coach => [coach.id, coach]));
export const findCoach = (id: string) => byId.get(id);
