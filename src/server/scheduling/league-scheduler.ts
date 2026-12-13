import { randomBytes, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { clubs } from "../../data/clubs";
import { CLUB_ECONOMY } from "../../data/club-economy";
import type { CampaignCareer } from "../../lib/career-state";
import { matchAmounts } from "../../lib/club-economy";
import { settleCommercialTeams } from "../../lib/commercial";
import { preseasonStandings } from "../../lib/competition/preseason";
import { applyDailyEvents } from "../../lib/daily-events";
import type { LedgerEntry } from "../../lib/financial-ledger";
import { applyMatchDevelopment } from "../../lib/players/training";
import { afterMatch } from "../../lib/players/wellbeing";
import { MATCH_ENGINE_VERSION } from "../../lib/simulation/engine";
import type { MatchPlayer } from "../../lib/simulation/types";
import { persistClub } from "../commands/club-persistence";
import { postgresTransaction } from "../commands/postgres-transaction";
import { playedFixtures, projectCompetition, type Played } from "./competition";
import { claimJob, finishJob, lockLease, retryJob, type Lease } from "./jobs";
import { lockSide, simulateLocked, type LockedSide } from "./match-inputs";
import {
  activeSeason,
  leagueTeams,
  ledgerDelta,
  lockFixtureSide,
  outbox,
  roundFixtures,
  scheduleDay,
  scheduleRound,
  scheduleRoundJob,
  seasonLabel,
  sportingEntry,
  type Round,
  type Season,
  type StoredFixture,
} from "./schedule-store";

type FrozenFixture = StoredFixture & { home: LockedSide; away: LockedSide };
type FrozenRound = {
  leagueId: string;
  season: Season;
  round: Round;
  fixtures: FrozenFixture[];
};
type Simulation = ReturnType<typeof simulateLocked>;

function projection(season: Season, games: readonly Played[]) {
  return projectCompetition(
    seasonLabel(season.first_year),
    season.starts_on,
    season.career_id,
    games,
  );
}

export class LeagueScheduler {
  constructor(
    private readonly pool: Pick<Pool, "connect">,
    private readonly leaseSeconds = 120,
  ) {
    if (
      !Number.isInteger(leaseSeconds) ||
      leaseSeconds < 1 ||
      leaseSeconds > 3600
    )
      throw new Error("Invalid lease duration");
  }

  /** Internal initialization. A zero cadence is for disposable season tests. */
  start(leagueId: string, secondsPerDay = 86400) {
    if (
      !Number.isInteger(secondsPerDay) ||
      secondsPerDay < 0 ||
      secondsPerDay > 86400
    )
      throw new Error("Invalid server calendar cadence");
    return postgresTransaction(this.pool, async (client) => {
      await client.query(
        "select id from sbl_private.leagues where id=$1 for update",
        [leagueId],
      );
      const season = await activeSeason(client, leagueId);
      if (season.match_secret) return false;
      if (
        season.virtual_day !== season.starts_on ||
        season.engine_version !== MATCH_ENGINE_VERSION
      )
        throw new Error(
          "Server calendar requires an unplayed supported season",
        );
      const plan = projection(season, []);
      const teams = await leagueTeams(client, leagueId, plan.sport);
      if (
        teams.size !== clubs.length ||
        clubs.some((club) => !teams.has(club.id))
      )
        throw new Error("League roster is incomplete");
      await client.query(
        `insert into sbl_private.season_clocks(league_id,season_id,starts_at,seconds_per_day,match_secret)
           values ($1,$2,clock_timestamp(),$3,$4)`,
        [leagueId, season.id, secondsPerDay, randomBytes(32)],
      );
      const batch = plan.next!;
      const roundId = await scheduleRound(
        client,
        leagueId,
        season,
        batch,
        teams,
      );
      if (batch.day === season.virtual_day)
        await scheduleRoundJob(client, leagueId, season.id, roundId);
      else
        await scheduleDay(client, leagueId, season.id, season.virtual_day + 1);
      return true;
    });
  }

  claim(leagueId: string | null = null) {
    return claimJob(this.pool, leagueId, this.leaseSeconds);
  }

  retry(job: Lease) {
    return retryJob(this.pool, job);
  }

  async runOnce(leagueId: string | null = null) {
    const job = await this.claim(leagueId);
    if (!job) return false;
    try {
      await this.process(job);
      return true;
    } catch (error) {
      await this.retry(job);
      throw error;
    }
  }

  async process(job: Lease) {
    if (job.job_key.startsWith("day:")) {
      await this.processDay(job);
      return;
    }
    const frozen = await this.freezeRound(job);
    const simulations = frozen.fixtures.map((fixture) =>
      simulateLocked(
        frozen.season.match_secret!,
        {
          leagueId: job.league_id,
          seasonId: job.season_id,
          fixtureId: fixture.dbId,
          ruleset: frozen.season.ruleset_id,
        },
        fixture.home,
        fixture.away,
      ),
    );
    await this.settleRound(job, frozen, simulations);
  }

  private processDay(job: Lease) {
    return postgresTransaction(this.pool, async (client) => {
      const leagueId = job.league_id;
      await lockLease(client, job);
      const season = await activeSeason(client, leagueId);
      const day = Number(job.job_key.slice(4));
      if (season.id !== job.season_id || day !== season.virtual_day + 1)
        throw new Error("Unexpected virtual day");
      const {
        rows: [round],
      } = await client.query<Round>(
        `select id,virtual_day from sbl_private.rounds
          where league_id=$1 and season_id=$2 and settled_at is null
          order by virtual_day limit 1`,
        [leagueId, season.id],
      );
      if (!round || day > round.virtual_day)
        throw new Error("Pending round prevents calendar advance");
      const before = projection(
        season,
        await playedFixtures(client, leagueId, season.id),
      );
      const teams = await leagueTeams(client, leagueId, before.sport);
      const fixtures =
        day === round.virtual_day
          ? await roundFixtures(client, leagueId, season.id, round.id)
          : [];
      const playing = new Set(
        fixtures.flatMap((fixture) => [fixture.homeId, fixture.awayId]),
      );
      const eventId = randomUUID();
      for (const { dbId, career } of teams.values()) {
        const updated = applyDailyEvents(career, day, playing);
        await persistClub(
          client,
          { leagueId, clubId: dbId },
          season.id,
          eventId,
          updated,
          ledgerDelta(career, updated, before.sport, before.sport),
        );
      }
      await client.query(
        "update sbl_private.league_clubs set club_revision=club_revision+1 where league_id=$1",
        [leagueId],
      );
      await client.query(
        "update sbl_private.leagues set virtual_day=$2,calendar_revision=calendar_revision+1 where id=$1",
        [leagueId, day],
      );
      await outbox(client, leagueId, "leagueDayProcessed", {
        seasonId: season.id,
        day,
      });
      if (fixtures.length) {
        await scheduleRoundJob(client, leagueId, season.id, round.id);
      } else {
        await scheduleDay(client, leagueId, season.id, day + 1);
      }
      await finishJob(client, job);
    });
  }

  /** Locks once, even when a worker disappears before simulating. */
  freezeRound(job: Lease): Promise<FrozenRound> {
    return postgresTransaction(this.pool, async (client) => {
      const leagueId = job.league_id;
      await lockLease(client, job);
      const season = await activeSeason(client, leagueId);
      const {
        rows: [round],
      } = await client.query<Round>(
        `select id,phase,round_no,virtual_day,locked_at,locks_at<=clock_timestamp() as due
          from sbl_private.rounds where (league_id,season_id,id)=($1,$2,$3) and settled_at is null`,
        [leagueId, job.season_id, job.job_key.slice(6)],
      );
      if (
        !round ||
        !round.due ||
        !season.match_secret ||
        season.id !== job.season_id ||
        season.virtual_day !== round.virtual_day ||
        season.engine_version !== MATCH_ENGINE_VERSION
      )
        throw new Error("Round is not ready for lock");
      const fixtures = await roundFixtures(
        client,
        leagueId,
        season.id,
        round.id,
      );
      if (!round.locked_at) {
        const before = projection(
          season,
          await playedFixtures(client, leagueId, season.id),
        );
        const teams = await leagueTeams(client, leagueId, before.sport);
        for (const fixture of fixtures) {
          await lockFixtureSide(
            client,
            leagueId,
            season.id,
            fixture.dbId,
            fixture.homeDbId,
            lockSide(teams.get(fixture.homeId)!.career),
          );
          await lockFixtureSide(
            client,
            leagueId,
            season.id,
            fixture.dbId,
            fixture.awayDbId,
            lockSide(teams.get(fixture.awayId)!.career),
          );
        }
        await client.query(
          "update sbl_private.rounds set locked_at=clock_timestamp() where (league_id,season_id,id)=($1,$2,$3)",
          [leagueId, season.id, round.id],
        );
        await outbox(client, leagueId, "roundLineupsLocked", {
          seasonId: season.id,
          roundId: round.id,
          day: round.virtual_day,
        });
      }
      const { rows } = await client.query<
        LockedSide & { fixture_id: string; club_id: string }
      >(
        `select ll.fixture_id,ll.club_id,ll.snapshot,ll.default_reason,ll.repair_reason,ll.digest
         from sbl_private.locked_lineups ll join sbl_private.fixtures f
           on (f.league_id,f.season_id,f.id)=(ll.league_id,ll.season_id,ll.fixture_id)
         where f.league_id=$1 and f.season_id=$2 and f.round_id=$3`,
        [leagueId, season.id, round.id],
      );
      const sides = new Map(
        rows.map((row) => [`${row.fixture_id}:${row.club_id}`, row]),
      );
      return {
        leagueId,
        season,
        round,
        fixtures: fixtures.map((fixture) => ({
          ...fixture,
          home: sides.get(`${fixture.dbId}:${fixture.homeDbId}`)!,
          away: sides.get(`${fixture.dbId}:${fixture.awayDbId}`)!,
        })),
      };
    });
  }

  private settleRound(
    job: Lease,
    frozen: FrozenRound,
    simulations: Simulation[],
  ) {
    return postgresTransaction(this.pool, async (client) => {
      const { leagueId, season, round, fixtures } = frozen;
      await lockLease(client, job);
      const oldGames = await playedFixtures(client, leagueId, season.id);
      const previous = projection(season, oldGames);
      const teams = await leagueTeams(client, leagueId, previous.sport);
      const batch = fixtures.map((fixture, i): Played => ({
        ...fixture,
        day: round.virtual_day,
        round: round.round_no,
        phase: round.phase,
        homeScore: simulations[i].result.ownScore,
        awayScore: simulations[i].result.opponentScore,
        administrative: !!simulations[i].result.administrative,
      }));
      const updated = projection(season, [...oldGames, ...batch]);
      const states = new Map([...teams].map(([key, row]) => [key, row.career]));
      const sporting = new Map<string, LedgerEntry[]>();
      function award(career: CampaignCareer, entry: LedgerEntry) {
        const book = sporting.get(career.clubId) ?? [];
        book.push(entry);
        sporting.set(career.clubId, book);
      }

      for (const [index, fixture] of fixtures.entries()) {
        const simulation = simulations[index],
          { result } = simulation;
        const won = result.ownScore > result.opponentScore;
        await saveResult(client, frozen, fixture, simulation);
        for (const [id, home, players, energy, side] of [
          [
            fixture.homeId,
            true,
            result.players,
            simulation.homeEnergy,
            fixture.home,
          ],
          [
            fixture.awayId,
            false,
            result.opponentPlayers ?? [],
            simulation.awayEnergy,
            fixture.away,
          ],
        ] as const) {
          const old = states.get(id)!;
          const day = round.virtual_day;
          const { resultAwardEUR, appearanceEUR, operatingCostEUR, netEUR } =
            matchAmounts(home === won, home);
          const developed = applyMatchDevelopment(old.contracts, players, day);
          const lineup = side.snapshot?.team;
          const playedTeam = {
            ...old,
            contracts: developed,
            ...(lineup && {
              tactics: lineup.tactics,
              confirmedMatchday: lineup.confirmedMatchday,
            }),
          };
          states.set(id, {
            ...playedTeam,
            budgetEur: old.budgetEur + netEUR,
            contracts: afterMatch(
              playedTeam,
              players,
              day,
              fixture.id,
              home === won,
              !!result.administrative,
            ),
            calendar: {
              ...old.calendar,
              teamEnergy: energy ?? old.calendar.teamEnergy,
            },
          });
          award(
            old,
            sportingEntry(
              old,
              day,
              fixture.id,
              "matchIncome",
              resultAwardEUR + appearanceEUR,
            ),
          );
          award(
            old,
            sportingEntry(
              old,
              day,
              fixture.id,
              "matchCost",
              operatingCostEUR,
              "expense",
            ),
          );
        }
        await outbox(client, leagueId, "leagueMatchSettled", {
          seasonId: season.id,
          fixtureId: fixture.dbId,
          homeScore: result.ownScore,
          awayScore: result.opponentScore,
          administrative: result.administrative ?? null,
          reasons: [fixture.home.default_reason, fixture.away.default_reason],
        });
      }
      if (round.phase === "preparation" && updated.next?.phase === "league") {
        for (const row of preseasonStandings([...oldGames, ...batch])) {
          const team = states.get(row.club.id)!;
          const prize = CLUB_ECONOMY.placementEUR[row.rank - 1];
          award(
            team,
            sportingEntry(
              team,
              round.virtual_day,
              "preparation-placement",
              "competitionPrize",
              prize,
            ),
          );
          states.set(team.clubId, {
            ...team,
            budgetEur: team.budgetEur + prize,
          });
        }
      }
      const commercial = settleCommercialTeams(
        [...teams.values()].map((row) => row.career),
        [...states.values()],
        previous.sport,
        updated.sport,
        round.virtual_day,
        round.virtual_day,
      );
      for (const [id, { dbId, career }] of teams) {
        const next = commercial.get(id)!;
        const entries = [
          ...(sporting.get(id) ?? []),
          ...ledgerDelta(career, next, previous.sport, updated.sport),
        ];
        await persistClub(
          client,
          { leagueId, clubId: dbId },
          season.id,
          round.id,
          next,
          entries,
        );
      }
      await client.query(
        "update sbl_private.league_clubs set club_revision=club_revision+1 where league_id=$1",
        [leagueId],
      );
      await client.query(
        "update sbl_private.rounds set settled_at=clock_timestamp() where (league_id,season_id,id)=($1,$2,$3)",
        [leagueId, season.id, round.id],
      );

      if (updated.next) {
        await scheduleRound(client, leagueId, season, updated.next, teams);
        await scheduleDay(client, leagueId, season.id, round.virtual_day + 1);
      }
      const phase = !updated.next
        ? "complete"
        : updated.next.phase.startsWith("play")
          ? "postseason"
          : updated.next.phase;
      const champion = updated.champion
        ? teams.get(updated.champion)!.dbId
        : null;
      await client.query(
        `update sbl_private.seasons set standings=$3,champion_club_id=$4,
          status=case when $4::uuid is null then status else 'complete' end,
          ends_on=case when $4::uuid is null then ends_on else $5 end where (league_id,id)=($1,$2)`,
        [
          leagueId,
          season.id,
          JSON.stringify(
            round.phase === "preparation"
              ? preseasonStandings([...oldGames, ...batch])
              : updated.standings,
          ),
          champion,
          round.virtual_day,
        ],
      );
      await client.query(
        "update sbl_private.leagues set phase=$2,calendar_revision=calendar_revision+1 where id=$1",
        [leagueId, phase],
      );
      await outbox(
        client,
        leagueId,
        champion ? "leagueSeasonCompleted" : "leagueRoundSettled",
        {
          seasonId: season.id,
          day: round.virtual_day,
          roundId: round.id,
          champion,
        },
      );
      await finishJob(client, job);
    });
  }
}

async function saveResult(
  client: PoolClient,
  { leagueId, season }: FrozenRound,
  fixture: FrozenFixture,
  simulation: Simulation,
) {
  const { result, inputDigest, seed } = simulation;
  await client.query(
    `insert into sbl_private.match_results
      (league_id,season_id,fixture_id,home_club_id,away_club_id,home_score,away_score,administrative,ruleset_id,engine_version,input_digest,internal_seed,duration,administrative_side,replay)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      leagueId,
      season.id,
      fixture.dbId,
      fixture.homeDbId,
      fixture.awayDbId,
      result.ownScore,
      result.opponentScore,
      !!result.administrative,
      season.ruleset_id,
      MATCH_ENGINE_VERSION,
      inputDigest,
      seed,
      result.duration,
      result.administrative ?? null,
      result.events ? JSON.stringify(result.events) : null,
    ],
  );
  for (const [clubId, players] of [
    [fixture.homeDbId, result.players],
    [fixture.awayDbId, result.opponentPlayers ?? []],
  ] as const) {
    for (const player of players)
      await savePlayerLine(
        client,
        leagueId,
        season.id,
        clubId,
        fixture.dbId,
        player,
      );
  }
}

async function savePlayerLine(
  client: PoolClient,
  leagueId: string,
  seasonId: string,
  clubId: string,
  fixtureId: string,
  player: MatchPlayer,
) {
  const { instanceId, ...statistics } = player;
  if (!instanceId) throw new Error("Match player lacks authoritative identity");
  await client.query(
    `insert into sbl_private.match_instance_refs(league_id,club_id,instance_key) values ($1,$2,$3) on conflict do nothing`,
    [leagueId, clubId, instanceId],
  );
  await client.query(
    `insert into sbl_private.match_player_lines(league_id,season_id,fixture_id,club_id,player_instance_id,statistics)
      select $1,$2,$3,$4,id,$6 from sbl_private.match_instance_refs where (league_id,club_id,instance_key)=($1,$4,$5)`,
    [
      leagueId,
      seasonId,
      fixtureId,
      clubId,
      instanceId,
      JSON.stringify(statistics),
    ],
  );
}
