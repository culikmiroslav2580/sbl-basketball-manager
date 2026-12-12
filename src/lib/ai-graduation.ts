import { graduatePlayer, graduationQuote } from "./academy-graduation";
import { ROSTER_SIZE, type AIClub } from "./ai-manager";
import { academyReadiness, academyRoster } from "./youth-academy";
import { instanceOverall } from "./players/instances";
import { resolveContractPlayer } from "./players/generation";
import { gameForeignStatus, MATCHDAY_RULES } from "./players/roster";

export function graduateAI(club: AIClub, day: number): AIClub {
  if (!club.academy || club.contracts.length >= ROSTER_SIZE) return club;
  const youth = club.manager.archetype === "youth";
  const minimum =
    youth || club.contracts.length < 8
      ? 57
      : club.manager.archetype === "star"
        ? 64
        : 60;
  const foreign = club.contracts.filter(
    (row) => gameForeignStatus(resolveContractPlayer(row)) !== "domestic",
  ).length;
  const candidate = academyRoster(club)
    .filter(
      (row) =>
        row.injuryStatus === "healthy" &&
        instanceOverall(row.instance) >= minimum &&
        academyReadiness(row.profile, row.instance, day) &&
        (foreign < MATCHDAY_RULES.maximumForeignPlayers ||
          gameForeignStatus(row.profile) === "domestic"),
    )
    .sort(
      (a, b) =>
        instanceOverall(b.instance) - instanceOverall(a.instance) ||
        a.profile.id.localeCompare(b.profile.id),
    )
    .find((row) => graduationQuote(club, row.profile.id, day)?.allowed);
  return candidate ? graduatePlayer(club, candidate.profile.id, day) : club;
}
