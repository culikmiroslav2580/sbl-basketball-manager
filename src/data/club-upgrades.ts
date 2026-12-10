import { WELLBEING } from "./player-wellbeing";
import { DEVELOPMENT_CONFIG } from "./player-development";

export const CLUB_UPGRADES = [
  { id: "arena", name: "Aréna", icon: "court", description: "Domáce prostredie, ktoré pomáha zakončeniu.", baseCost: 35000, energyCost: 18 },
  { id: "coaches", name: "Tréneri", icon: "tactics", description: "Lepšia organizácia a rozhodovanie na palubovke.", baseCost: 22000, energyCost: 12 },
  { id: "academy", name: "Akadémia", icon: "people", description: "Herný rozvoj vedenia lopty a tímovej spolupráce.", baseCost: 25000, energyCost: 15 },
  { id: "recovery", name: "Regenerácia", icon: "overview", description: "Viac energie pre hráčov aj tím pri posune herného dňa.", baseCost: 28000, energyCost: 16 },
  { id: "gym", name: "Posilňovňa", icon: "club", description: "Menšia spotreba energie pri zápasovej záťaži.", baseCost: 24000, energyCost: 14 },
  { id: "nutrition", name: "Strava a doprava", icon: "pin", description: "Nižší úbytok spoločnej tímovej energie po zápase.", baseCost: 12000, energyCost: 10 },
] as const;
export type UpgradeId = typeof CLUB_UPGRADES[number]["id"];
export const MAX_UPGRADE_LEVEL = 5;
export type UpgradePurchase = { upgradeId: UpgradeId; level: number; costEUR: number; energyCost: number; teamEnergyBefore: number; teamEnergyAfter: number; purchasedAt: number; gameDay?: number; modelVersion: "club-1.0" };
export type ClubDevelopment = { version: 1; purchases: UpgradePurchase[] };
export type CareerCondition = { version: 1; teamEnergy: number; updatedAt: number; kind: "upgrade" | "match" };
export function upgradePrice(id: UpgradeId, targetLevel: number) {
  const definition = CLUB_UPGRADES.find(item => item.id === id)!;
  return { costEUR: Math.round(definition.baseCost * 1.7 ** (targetLevel - 1) / 500) * 500, energyCost: definition.energyCost + (targetLevel - 1) * 2 };
}
export function upgradeEffects(id: UpgradeId, level: number): string[] {
  switch (id) {
    case "arena": return [`Šance za 2 a 3 body doma +${level} p. b.; stropy 70 % a 52 %. Trestné hody bez bonusu.`];
    case "coaches": return [`Prihrávky a basketbalové IQ v zápase +${level} bodov (maximum 99).`, `Tréningové XP +${Math.round(level * DEVELOPMENT_CONFIG.trainingXpPerCenterLevel * 100)} %.`];
    case "academy": return [`Vedenie lopty a tímová hra v zápase +${level} bodov (maximum 99).`];
    case "recovery": return [`Bonus +${level * 2} bodov energie denne pre hráčov aj tím.`,
      `Herné riziko zranenia −${Math.round(level * WELLBEING.injury.facilityProtection * 100)} %. Trvanie absencie −${Math.round(level * WELLBEING.injury.facilityHealing * 100)} % pred zaokrúhlením.`];
    case "gym": return [`Spotreba energie hráčov po zápase −${level * 3} %; výsledok sa zaokrúhľuje nahor.`, `Spotreba kondície pri tréningu −${Math.round(level * DEVELOPMENT_CONFIG.trainingEnergyReductionPerGymLevel * 100)} % pred zaokrúhlením na celé body.`];
    case "nutrition": return [`Spotreba tímovej energie po zápase −${level} bodov (minimum 0).`];
  }
}
export function upgradeDelta(id: UpgradeId): string {
  switch (id) {
    case "arena": return "+1 percentuálny bod domácej streleckej šance";
    case "coaches": return `+1 bod prihrávok a IQ v zápase a +${DEVELOPMENT_CONFIG.trainingXpPerCenterLevel * 100} p. b. tréningových XP`;
    case "academy": return "+1 bod vedenia lopty a tímovej hry v zápase";
    case "recovery": return "O 2 body viac pre tím aj každého hráča za herný deň";
    case "gym": return `Spotreba energie −3 p. b. po zápase a −${DEVELOPMENT_CONFIG.trainingEnergyReductionPerGymLevel * 100} p. b. pri tréningu`;
    case "nutrition": return "O 1 bod nižšia spotreba tímovej energie po zápase";
  }
}
