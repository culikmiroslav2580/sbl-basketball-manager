import type { CampaignCareer } from "./career-state";
import { leagueStandings } from "./competition/league-rules";
import { leagueScores } from "./competition/league-state";
import { postseasonView, type PlayoffStage } from "./competition/postseason";
import { preseasonSchedule } from "./competition/preseason";

export type CommercialFixture = { id: string; day: number; homeId: string; awayId: string; winner: string;
  phase: "preparation" | "league" | PlayoffStage; administrative: boolean };

export function commercialCompetition(career: CampaignCareer) {
  const prep = new Map(preseasonSchedule(career.clubId, career.season).map(fixture => [fixture.id, fixture]));
  const fixtures: CommercialFixture[] = (career.simulation?.results ?? []).map(game => ({
    id: game.fixtureId, day: career.calendar.matchDays[game.round - 1],
    homeId: game.home ? career.clubId : game.opponentClubId, awayId: game.home ? game.opponentClubId : career.clubId,
    winner: game.ownScore > game.opponentScore ? career.clubId : game.opponentClubId, phase: "preparation",
    administrative: !!game.administrative,
  }));
  for (const game of career.world?.games ?? []) {
    const { homeId, awayId, stage } = prep.get(game.id)!;
    fixtures.push({ id: game.id, day: career.calendar.matchDays[stage - 1], homeId, awayId,
      winner: game.homeScore > game.awayScore ? homeId : awayId, phase: "preparation", administrative: !!game.administrative });
  }
  const scores = leagueScores(career);
  scores.forEach((game, index) => fixtures.push({ ...game, phase: "league",
    winner: game.homeScore > game.awayScore ? game.homeId : game.awayId, administrative: !!career.league?.games[index]?.administrative }));
  const post = postseasonView(career);
  for (const { fixture, game } of post?.played ?? []) fixtures.push({ ...fixture, phase: fixture.stage,
    winner: game.homeScore > game.awayScore ? fixture.homeId : fixture.awayId, administrative: !!game.administrative });
  const byClub = new Map<string, CommercialFixture[]>();
  // Stable order also covers the isolated historical prep rounds containing several fixtures on a day.
  fixtures.sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
  for (const fixture of fixtures) for (const id of [fixture.homeId, fixture.awayId]) {
    const played = byClub.get(id) ?? [];
    played.push(fixture);
    byClub.set(id, played);
  }
  const ranks = new Map(scores.length ? leagueStandings(scores, career.standingsSeed ?? career.careerId).map(row => [row.clubId, row.rank]) : []);
  return { fixtures, byClub, ranks, champion: post?.champion, championshipDay: post?.champion ? post.played.at(-1)?.fixture.day : undefined };
}

export type CommercialCompetition = ReturnType<typeof commercialCompetition>;
