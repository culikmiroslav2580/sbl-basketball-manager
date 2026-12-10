import { gameDate } from "../game-calendar";
import type { CampaignCareer } from "../career-state";
import { ECONOMY_MODEL_VERSION, signingAssessment } from "./economy";
import { validateMatchday } from "./roster";
import type { OwnedContract, Player } from "./types";

export function signPlayer(career: CampaignCareer, player: Player, signedAt = gameDate(career.calendar.day)): CampaignCareer {
  const assessment = signingAssessment(career, player);
  if (!assessment.allowed) throw new Error(assessment.reasons.join(" "));
  const contract: OwnedContract = {
    playerId: player.id, fullName: player.fullName, signedAt,
    signingFeeEUR: assessment.feeEUR, monthlyWageEUR: player.monthlyWageEUR,
    ...(player.weeklyWage !== undefined ? {weeklyWageEUR:player.weeklyWage} : {}),
    contractMonths: player.contractMonths, ratingModelVersion: player.modelVersion,
    economyModelVersion: ECONOMY_MODEL_VERSION, catalogVersion: player.catalogVersion,
    morale: player.morale, fitness: player.fitness, injuryStatus: player.injuryStatus === "injured" ? "injured" : "healthy",
  };
  return {
    ...career, revision: career.revision + 1, budgetEur: assessment.cashAfterEUR,
    contracts: [...career.contracts, contract],
    transactions: [...career.transactions, { type: "signing", playerId: player.id, amountEUR: assessment.feeEUR, date: signedAt }],
  };
}

export function confirmMatchday(career: CampaignCareer, ids: string[], catalog: Player[]): CampaignCareer {
  const result = validateMatchday(ids, career.contracts, catalog);
  if (!result.valid) throw new Error(result.errors.join(" "));
  return { ...career, revision: career.revision + 1, confirmedMatchday: [...ids] };
}
