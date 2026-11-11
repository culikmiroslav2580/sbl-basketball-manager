import { clubs } from "../../data/clubs";
import type { CampaignCareer } from "../career-state";
export function fixtureFor(career: Pick<CampaignCareer, "clubId" | "season">, round: number) {
  const opponents = clubs.filter(club => club.id !== career.clubId);
  if (!Number.isInteger(round) || round < 1 || round > opponents.length * 2) return null;
  return { fixtureId: `friendly:${career.season}:${career.clubId}:${round}`, round, opponentClubId: opponents[(round - 1) % opponents.length].id, home: round <= opponents.length };
}
