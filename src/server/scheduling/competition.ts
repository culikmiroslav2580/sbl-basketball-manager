import type { PoolClient } from "pg";
import {
  commercialSchedule,
  type CommercialFixture,
} from "../../lib/commercial-fixtures";
import {
  competitionId,
  firstRounds,
  leagueFixtures,
  leagueStandings,
  LEAGUE_RULES,
  totalRounds,
} from "../../lib/competition/league-rules";
import {
  playoffBracket,
  POSTSEASON_RULES,
} from "../../lib/competition/postseason";
import { sharedPreparation } from "../../lib/competition/preseason";
import { preseasonDays } from "../../lib/game-calendar";
import type { LeagueGame } from "../../lib/competition/league-state";

export type Stage = CommercialFixture["phase"];
export type Fixture = {
  id: string;
  homeId: string;
  awayId: string;
  stage: Stage;
};
export type Phase = "preparation" | "league" | "play_in" | "playoff";
export type Batch = {
  phase: Phase;
  number: number;
  day: number;
  fixtures: Fixture[];
};
export type Played = Fixture & {
  day: number;
  round: number;
  phase: Phase;
  homeScore: number;
  awayScore: number;
  administrative: boolean;
};

export async function playedFixtures(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
) {
  const { rows } = await client.query<Played>(
    `select f.fixture_key as id,f.stage,r.phase,r.round_no as round,r.virtual_day as day,
       h.template_id as "homeId",a.template_id as "awayId",
       m.home_score as "homeScore",m.away_score as "awayScore",m.administrative
      from sbl_private.match_results m
      join sbl_private.fixtures f on (f.league_id,f.season_id,f.id)=(m.league_id,m.season_id,m.fixture_id)
      join sbl_private.rounds r on (r.league_id,r.season_id,r.id)=(f.league_id,f.season_id,f.round_id)
      join sbl_private.league_clubs h on (h.league_id,h.id)=(f.league_id,f.home_club_id)
      join sbl_private.league_clubs a on (a.league_id,a.id)=(f.league_id,f.away_club_id)
      where m.league_id=$1 and m.season_id=$2 and f.fixture_key is not null
      order by r.virtual_day,f.batch_order`,
    [leagueId, seasonId],
  );
  return rows;
}

export function projectCompetition(
  season: string,
  startDay: number,
  drawSeed: string,
  games: readonly Played[],
) {
  const preparation = sharedPreparation(season);
  const preparationDays = preseasonDays(
    undefined,
    startDay,
    preparation.length,
  );
  const lastPrepDay = preparationDays.at(-1)!;
  const leagueStart = lastPrepDay + LEAGUE_RULES.gapDays;
  const league = games
    .filter((game) => game.phase === "league")
    .map((game) => ({
      ...game,
      stage:
        game.round <= firstRounds ? ("first" as const) : ("final" as const),
    }));
  const standings = leagueStandings(league, drawSeed);
  const postseason = games.filter(
    (game) => game.phase === "play_in" || game.phase === "playoff",
  );
  let next: Batch | undefined;
  let champion: string | undefined;

  const prepared =
    games.filter((game) => game.phase === "preparation").at(-1)?.round ?? 0;
  if (prepared < preparation.length) {
    next = {
      phase: "preparation",
      number: prepared + 1,
      day: preparationDays[prepared],
      fixtures: preparation[prepared].map((row) => ({
        ...row,
        stage: "preparation",
      })),
    };
  } else {
    const round = (league.at(-1)?.round ?? 0) + 1;
    if (round <= totalRounds) {
      const firstSeeds =
        round > firstRounds
          ? leagueStandings(
              league.filter((game) => game.round <= firstRounds),
              drawSeed,
            ).map((row) => row.clubId)
          : [];
      const fixtures = leagueFixtures(season, leagueStart, firstSeeds).filter(
        (row) => row.round === round,
      );
      next = {
        phase: "league",
        number: round,
        day: fixtures[0].day,
        fixtures: fixtures.map((row) => ({ ...row, stage: "league" })),
      };
    } else {
      const bracketGames: LeagueGame[] = postseason.map(
        ({ id, homeScore, awayScore }) => ({
          id,
          homeScore,
          awayScore,
          duration: 0,
          home: [],
          away: [],
        }),
      );
      const bracket = playoffBracket(
        standings.map((row) => row.clubId),
        `${competitionId(season)}:postseason:v${POSTSEASON_RULES.version}`,
        league.at(-1)!.day + POSTSEASON_RULES.interval,
        bracketGames,
      );
      if (!bracket.valid)
        throw new Error("Stored results do not fit the playoff bracket");
      champion = bracket.champion;
      if (bracket.pending.length) {
        const { day, stage } = bracket.pending[0];
        const phase: Phase = stage === "play-in" ? "play_in" : "playoff";
        const number =
          (postseason.filter((row) => row.phase === phase).at(-1)?.round ?? 0) +
          1;
        next = { phase, number, day, fixtures: bracket.pending };
      }
    }
  }

  const sport = commercialSchedule(
    games.map((game) => ({
      ...game,
      phase: game.stage,
      winner: game.homeScore > game.awayScore ? game.homeId : game.awayId,
    })),
    new Map(
      league.length ? standings.map((row) => [row.clubId, row.rank]) : [],
    ),
    champion,
    champion ? postseason.at(-1)?.day : undefined,
  );
  return { next, standings, champion, sport, lastPrepDay };
}
