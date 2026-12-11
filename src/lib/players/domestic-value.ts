import { ECONOMY_CALIBRATION, type EconomyRuleState } from "../../data/economy-calibration";
import { playerCatalog } from "../../data/players/catalog";
import { gameForeignStatus } from "./roster";
import { POSITIONS, type Player } from "./types";

const rules = ECONOMY_CALIBRATION.domestic;
const domestic = playerCatalog.filter(player => gameForeignStatus(player) === "domestic");
const available = new Map(POSITIONS.map(position => [position,
  domestic.filter(player => player.positions.includes(position) && player.overallRating >= rules.qualityFloor).length]));

export function domesticScarcity(player: Player) {
  if (gameForeignStatus(player) !== "domestic") return 0;
  const quality = Math.max(0, Math.min(1, (player.overallRating - rules.qualityFloor) / rules.qualityRange));
  // An unlisted position gets the general quality component only.
  const scarcity = Math.max(0, ...player.positions.map(position => 1 - (available.get(position) ?? 0) / rules.thinPositionPool));
  return quality * (rules.positionRelief + (1 - rules.positionRelief) * scarcity);
}

export function playerSigningTerms(state: EconomyRuleState, player: Player) {
  const premium = state.economyRules ? domesticScarcity(player) : 0;
  return { feeEUR: Math.round(player.marketValueEUR * (1 + rules.signing * premium)),
    monthlyWageEUR: Math.round(player.monthlyWageEUR * (1 + rules.wages * premium)) };
}
