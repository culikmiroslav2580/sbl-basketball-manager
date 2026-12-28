import { CURRENT_ECONOMY_RULES } from "../../data/economy-calibration";
import type { CampaignCareer } from "../career-state";
import { financialSummary, signingAssessment } from "./economy";
import { careerCatalog, withOwned } from "./generation";
import { exclusiveAvailable, draftMarket, EXCLUSIVE_ROSTER_CAP } from "./market-ownership";
import { marketCatalog } from "./market-rounds";
import { availableMatchday, gameForeignStatus, MATCHDAY_RULES } from "./roster";
import { POSITIONS, type Player } from "./types";
import { unavailable } from "./wellbeing-state";

export const RECRUITMENT_TARGETS = [5, 8, 12] as const;
export type RecruitmentTarget = typeof RECRUITMENT_TARGETS[number];
type Candidate = {
  player: Player;
  foreign: number;
  feeEUR: number;
  monthlyWageEUR: number;
  totalCostEUR: number;
};
type Option = { cost: number; wages: number; players: Candidate[] };

/** Keep only nondominated cost/wage combinations for the same size and eligibility. */
function frontier(options: Option[]) {
  const sorted = options.sort((a, b) => a.cost - b.cost || a.wages - b.wages);
  let minWage = Infinity;
  return sorted.filter(option => {
    if (option.wages >= minWage) return false;
    minWage = option.wages;
    return true;
  });
}

/** Read-only cheapest feasible recruitment plan. Uses actual signing offers, not hidden ratings. */
export function recruitmentPlan(career: CampaignCareer, target: RecruitmentTarget, catalog = careerCatalog(career)) {
  const state = { ...career, economyRules: career.economyRules ?? CURRENT_ECONOMY_RULES };
  const finance = financialSummary(state);
  const owned = withOwned(catalog, career.contracts);
  const availableIds = availableMatchday(career.contracts, owned);
  const countedIds=draftMarket(career)?career.contracts.map(row=>row.playerId):availableIds;
  const usedSlots = countedIds.filter(id => gameForeignStatus(owned.find(p => p.id === id)) !== "domestic").length;
  const foreignRoom = Math.max(0,MATCHDAY_RULES.maximumForeignPlayers - usedSlots);
  const needed = Math.max(0, Math.min(target - availableIds.length,draftMarket(career)?EXCLUSIVE_ROSTER_CAP-career.contracts.length:target));
  const budget = Math.max(0, finance.uncommittedCashEUR);
  const wageRoom = Math.max(0, finance.monthlyWageCapacityEUR - finance.budgetedMonthlyPayrollEUR);
  const candidates: Candidate[] = (needed ? marketCatalog(career, exclusiveAvailable(career,catalog)) : []).flatMap(player => {
    if (player.injuryStatus === "injured") return [];
    const assessment = signingAssessment(state, player);
    const foreign = Number(gameForeignStatus(player) !== "domestic");
    if (!assessment.allowed || foreign > foreignRoom) return [];
    return [{ player, foreign, feeEUR: assessment.feeEUR, monthlyWageEUR: assessment.monthlyWageEUR,
      totalCostEUR: assessment.totalCostEUR }];
  }).sort((a, b) => a.totalCostEUR - b.totalCostEUR || a.monthlyWageEUR - b.monthlyWageEUR || a.player.id.localeCompare(b.player.id));

  // 0/1 dynamic program: descending size prevents signing the same player twice.
  const table: Option[][][] = Array.from({ length: needed + 1 }, () =>
    Array.from({ length: foreignRoom + 1 }, () => []));
  table[0][0] = [{ cost: 0, wages: 0, players: [] }];
  for (const candidate of candidates) {
    for (let count = needed; count > 0; count--) {
      for (let slots = candidate.foreign; slots <= foreignRoom; slots++) {
        const previous = table[count - 1][slots - candidate.foreign];
        if (!previous.length) continue;
        const added = previous.flatMap(option => {
          const cost = option.cost + candidate.totalCostEUR;
          const wages = option.wages + candidate.monthlyWageEUR;
          return cost <= budget && wages <= wageRoom
            ? [{ cost, wages, players: [...option.players, candidate] }] : [];
        });
        if (added.length) table[count][slots] = frontier([...table[count][slots], ...added]);
      }
    }
  }
  let best: Option = table[0][0][0];
  for (let count = needed; count > 0; count--) {
    const choices = table[count].flat().sort((a, b) => a.cost - b.cost || a.wages - b.wages);
    if (choices.length) { best = choices[0]; break; }
  }
  const reachable = availableIds.length + best.players.length;
  const proposed = [...availableIds.flatMap(id => owned.find(p => p.id === id) ?? []), ...best.players.map(row => row.player)];
  const positions = POSITIONS.map(position => ({ position, count: proposed.filter(player => player.positions.includes(position)).length }));
  return {
    target, positions, available: availableIds.length, injured: career.contracts.filter(unavailable).length,
    reachable, complete: reachable >= target, candidates: best.players,
    totalCostEUR: best.cost, monthlyWageEUR: best.wages,
    signingFeesEUR: best.players.reduce((sum, p) => sum + p.feeEUR, 0),
    freeAfterEUR: finance.uncommittedCashEUR - best.cost,
    monthlyAfterEUR: finance.budgetedMonthlyPayrollEUR + best.wages,
    monthlyLimitEUR: finance.monthlyWageCapacityEUR, foreignAfter: usedSlots + best.players.reduce((sum, p) => sum + p.foreign, 0),
    unpaidWagesEUR: finance.unpaidWagesEUR,
  };
}
