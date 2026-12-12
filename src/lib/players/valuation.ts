import { resolveCatalogPlayer } from "./generation";
import { AGING } from "../../data/player-aging";
import { playerAge } from "./lifecycle-age";
import { ECONOMY_CALIBRATION, marketRules, type EconomyRuleState } from "../../data/economy-calibration";
import { domesticScarcity } from "./domestic-value";
import { TRANSFERS } from "../../data/transfers";
import { playerCatalog } from "../../data/players/catalog";
import { contractEnd, currentWage, type Payroll } from "../payroll";
import { currentProfile, instanceAttribute } from "./instances";
import { documentedPlayerAge, resolvePotential } from "./potential";
import { ATTRIBUTE_KEYS, type OwnedContract } from "./types";
import { playerWellbeing, unavailable } from "./wellbeing-state";

export const catalogById = new Map(playerCatalog.map(player => [player.id, player]));
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function playerValuation(club: EconomyRuleState & { payroll?: Payroll; transferStartDay?: number }, contract: OwnedContract, day: number, refresh = false) {
  const source = resolveCatalogPlayer(contract.playerId);
  const remaining = Math.max(0, contractEnd(club, contract, day) - day);
  const rules = marketRules(club);
  const config = ECONOMY_CALIBRATION.valuation;
  if (!source) return { development: 0, market: contract.signingFeeEUR, rights: 0, remaining, request: currentWage(club, contract, day) };
  const instance = contract.instance, profile = currentProfile(source, instance);
  const ovr = profile.overallRating;
  const gain = instance ? ATTRIBUTE_KEYS.reduce((sum, key, i) => sum + instanceAttribute(instance, key) - instance.base[i], 0) : 0;
  const potential = resolvePotential(source, instance);
  const aging = instance?.lifecycle;
  const age = aging ? playerAge(source, day).age : documentedPlayerAge(source);
  const ratings = playerWellbeing(contract)[6];
  const mean = (index: 1 | 2, neutral: number) => (ratings.reduce((sum, value) => sum + value[index], neutral * config.neutralSamples)) / (ratings.length + config.neutralSamples);
  const score = mean(1, 50), minutes = mean(2, 18);
  const form = playerWellbeing(contract)[1];
  const growth = (ovr - (club.economyRules ? instance?.baseOVR ?? source.overallRating : source.overallRating)) * rules.ovrGain + gain * rules.attributeGain;
  const development = Math.round(clamp(growth * 100, 0, ECONOMY_CALIBRATION.developmentCap));
  const context = (potential[3] === 1 ? clamp(potential[2] - ovr, 0, 15) * config.potential : 0)
    + (age === null ? 0 : clamp(27 - age, -10, 8) * config.age)
    + (score - 50) * config.performance + (minutes - 18) * config.minutes + (form - 50) * config.form;
  const quality = growth + (club.economyRules ? clamp(context, config.contextFloor, config.contextCeiling) : context);
  const model = AGING.market;
  const lifecycleMarket = aging && age !== null ? clamp((model.youthAge - age) * config.age, 0, model.high)
    - clamp((age - model.veteranAge) * model.veteranStep, 0, -model.floor) - (aging.notice === undefined ? 0 : model.notice) : 0;
  const estimate = Math.round(source.marketValueEUR * clamp(1 + quality + lifecycleMarket - (unavailable(contract) ? config.injured : 0), rules.valueMin, rules.valueMax));
  const recorded = refresh ? undefined : contract.market?.history.findLast(point => point[0] <= day);
  const market = recorded?.[1] ?? estimate;
  const premium = club.economyRules ? domesticScarcity(source) * ECONOMY_CALIBRATION.domestic.rights : 0;
  const rights = Math.round(market * (1 + premium) * clamp(remaining / rules.rightsDays, 0, 1));
  // The original catalogue wage already includes the captain premium.
  const wageQuality = club.economyRules ? growth * config.wageFromGrowth + context : quality;
  const request = Math.max(1, Math.round(source.monthlyWageEUR * clamp(1 + wageQuality, config.wageMin, config.wageMax)));
  return { market, rights, remaining, request, development, interval: TRANSFERS.valuationDays };
}
