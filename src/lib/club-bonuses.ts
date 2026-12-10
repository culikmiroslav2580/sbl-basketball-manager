import type { ClubDevelopment, UpgradeId } from "../data/club-upgrades";
export function upgradeLevel(development: ClubDevelopment | undefined, id: UpgradeId) {
  return development?.purchases.filter(purchase => purchase.upgradeId === id).at(-1)?.level ?? 0;
}
export function clubBonuses(career: { development?: ClubDevelopment }) {
  const level = (id: UpgradeId) => upgradeLevel(career.development, id);
  return { homeShootingBonus: level("arena") * .01, coaching: level("coaches"), academy: level("academy"), dailyRecoveryBonus: level("recovery") * 2, playerEnergyReduction: level("gym") * .03, teamEnergyReduction: level("nutrition") };
}
