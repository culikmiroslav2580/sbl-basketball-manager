import { TRANSFERS } from "../../data/transfers";
import { playerCatalog } from "../../data/players/catalog";
import { contractEnd, currentWage, type Payroll } from "../payroll";
import { currentProfile, instanceAttribute } from "./instances";
import { documentedPlayerAge, resolvePotential } from "./potential";
import { ATTRIBUTE_KEYS, type OwnedContract } from "./types";
import { playerWellbeing, unavailable } from "./wellbeing-state";

export const catalogById = new Map(playerCatalog.map(player => [player.id, player]));
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function playerValuation(club: { payroll?: Payroll; transferStartDay?: number }, contract: OwnedContract, day: number, refresh = false) {
  const source = catalogById.get(contract.playerId);
  const remaining = Math.max(0, contractEnd(club, contract, day) - day);
  if (!source) return { market: contract.signingFeeEUR, rights: 0, remaining, request: currentWage(club, contract, day) };
  const instance = contract.instance, profile = currentProfile(source, instance);
  const ovr = profile.overallRating;
  const gain = instance ? ATTRIBUTE_KEYS.reduce((sum, key, i) => sum + instanceAttribute(instance, key) - instance.base[i], 0) : 0;
  const potential = resolvePotential(source, instance);
  const age = documentedPlayerAge(source);
  const ratings = playerWellbeing(contract)[6];
  const mean = (index: 1 | 2, neutral: number) => (ratings.reduce((sum, value) => sum + value[index], neutral * 4)) / (ratings.length + 4);
  const score = mean(1, 50), minutes = mean(2, 18);
  const form = playerWellbeing(contract)[1];
  const quality = (ovr - source.overallRating) * .027 + gain * .0014
    + (potential[3] === 1 ? clamp(potential[2] - ovr, 0, 15) * .007 : 0)
    + (age === null ? 0 : clamp(27 - age, -10, 8) * .006)
    + (score - 50) * .003 + (minutes - 18) * .005 + (form - 50) * .0015;
  const estimate = Math.round(source.marketValueEUR * clamp(1 + quality - (unavailable(contract) ? .13 : 0), .65, 1.85));
  const recorded = refresh ? undefined : contract.market?.history.findLast(point => point[0] <= day);
  const market = recorded?.[1] ?? estimate;
  const rights = Math.round(market * clamp(remaining / 250, 0, 1));
  // The original catalogue wage already includes the captain premium.
  const request = Math.max(1, Math.round(source.monthlyWageEUR * clamp(1 + quality, .85, 1.5)));
  return { market, rights, remaining, request, interval: TRANSFERS.valuationDays };
}
