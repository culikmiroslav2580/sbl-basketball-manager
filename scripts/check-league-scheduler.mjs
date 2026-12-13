import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { load } from "./audit-league-season.mjs";

const { LeagueInitializer } = load(
  "../src/server/commands/league-initializer.ts",
);
const { PostgresCommandStore } = load(
  "../src/server/commands/postgres-command-store.ts",
);
const { CommandService } = load("../src/server/commands/command-service.ts");
const { LeagueScheduler } = load(
  "../src/server/scheduling/league-scheduler.ts",
);
const { simulateLocked, lockSide } = load(
  "../src/server/scheduling/match-inputs.ts",
);
const { playedFixtures } = load("../src/server/scheduling/competition.ts");
const { clubSources } = load("../src/server/commands/club-persistence.ts");
const { materializeClub } = load("../src/server/commands/league-club-state.ts");
const { resolveFixture } = load("../src/lib/simulation/fixture-result.ts");
const { matchTeam } = load("../src/lib/simulation/team.ts");
const { applyMatchDevelopment } = load("../src/lib/players/training.ts");
const { leagueStandings, firstRounds, leagueFixtures } = load(
  "../src/lib/competition/league-rules.ts",
);
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");
const { GAME_START_DAY } = load("../src/lib/game-calendar.ts");
const domestic = playerCatalog
  .filter((p) => gameForeignStatus(p) === "domestic")
  .sort((a, b) => a.marketValueEUR - b.marketValueEUR)
  .slice(0, 7);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test(
  "PostgreSQL scheduler completes one eleven-club season",
  { timeout: 240_000 },
  async (t) => {
    const connection = {
      host: "127.0.0.1",
      port: Number(process.env.SBL_TEST_DB_PORT),
      database: "postgres",
    };
    assert.ok(connection.port > 0 && process.env.SBL_TEST_DB_PASSWORD);
    const admin = new pg.Pool({
      ...connection,
      user: "postgres",
      password: process.env.SBL_TEST_DB_PASSWORD,
    });
    const pools = [admin];
    t.after(() => Promise.all(pools.map((pool) => pool.end())));
    async function connectRole(role) {
      const password = randomBytes(24).toString("hex"),
        user = `test_${role}`;
      await admin.query(
        `create role ${user} login password '${password}'; grant ${role} to ${user}`,
      );
      const pool = new pg.Pool({ ...connection, user, password });
      pools.push(pool);
      return pool;
    }
    const provisioning = await connectRole("sbl_provisioner");
    const managerPool = await connectRole("sbl_worker");
    const scheduling = await connectRole("sbl_scheduler");
    const resolve = async (actor) => actor;
    const initializer = new LeagueInitializer(provisioning, resolve);
    const service = new CommandService(
      new PostgresCommandStore(managerPool),
      resolve,
    );
    const scheduler = new LeagueScheduler(scheduling);
    const league = await initializer.initialize(id(1), {
      requestId: randomUUID(),
      name: "Full season",
    });
    const other = await initializer.initialize(id(3), {
      requestId: randomUUID(),
      name: "Independent season",
    });
    assert.ok(league.ok && other.ok);
    const leagueId = league.leagueId;
    await assert.rejects(
      () => managerPool.query("select * from sbl_private.season_clocks"),
      { code: "42501" },
    );

    for (const [index, club] of league.clubs.entries()) {
      const actor = index === 0 ? id(1) : id(100 + index);
      club.actor = actor;
      if (index) {
        await admin.query("insert into auth.users(id,email) values ($1,$2)", [
          actor,
          `round-${index}@example.invalid`,
        ]);
        await admin.query(
          "insert into sbl_api.profiles(user_id,display_name) values ($1,$2)",
          [actor, `Manager ${index}`],
        );
        await admin.query(
          "insert into sbl_private.league_memberships(league_id,user_id,role) values ($1,$2,'manager')",
          [leagueId, actor],
        );
      }
      await admin.query(
        "insert into sbl_private.club_assignments(league_id,club_id,user_id,source) values ($1,$2,$3,'scheduler-test')",
        [leagueId, club.clubId, actor],
      );
      // Leave one club empty to exercise administrative results and their reasons.
      if (index === league.clubs.length - 1) continue;
      for (const [revision, player] of domestic.entries()) {
        const result = await service.execute(
          actor,
          { leagueId, clubId: club.clubId },
          {
            version: 1,
            requestId: randomUUID(),
            expectedRevision: revision,
            expectedCalendarRevision: 0,
            command: { type: "signPlayer", playerId: player.id },
          },
        );
        assert.ok(result.ok, JSON.stringify(result));
      }
    }

    assert.deepEqual(
      (
        await Promise.all([
          scheduler.start(leagueId, 0),
          scheduler.start(leagueId, 0),
        ])
      ).sort(),
      [false, true],
    );
    assert.ok(await scheduler.start(other.leagueId, 0));
    const {
      rows: [firstRound],
    } = await admin.query(
      `select r.id,f.home_club_id as club_id
    from sbl_private.rounds r join sbl_private.fixtures f
      on (f.league_id,f.season_id,f.round_id)=(r.league_id,r.season_id,r.id)
    where r.league_id=$1 and f.home_club_id<>$2 and f.away_club_id<>$2 limit 1`,
      [leagueId, league.clubs.at(-1).clubId],
    );
    const club = league.clubs.find((row) => row.clubId === firstRound.club_id);
    const command = async () => {
      const {
        rows: [state],
      } = await admin.query(
        `select l.calendar_revision,c.club_revision,s.state from sbl_private.leagues l
       join sbl_private.league_clubs c on c.league_id=l.id
       join sbl_private.club_command_states s on (s.league_id,s.club_id)=(c.league_id,c.id)
       where l.id=$1 and c.id=$2`,
        [leagueId, club.clubId],
      );
      return service.execute(
        club.actor,
        { leagueId, clubId: club.clubId },
        {
          version: 1,
          requestId: randomUUID(),
          expectedRevision: Number(state.club_revision),
          expectedCalendarRevision: Number(state.calendar_revision),
          command: {
            type: "setTrainingPlan",
            playerIds: [state.state.contracts[0].instance.id],
            assignment: { plan: "shooting", intensity: "medium" },
          },
        },
      );
    };
    await admin.query(
      "update sbl_private.rounds set locks_at=clock_timestamp()+interval '20 seconds' where id=$1",
      [firstRound.id],
    );
    assert.ok((await command()).ok);
    await admin.query(
      "update sbl_private.rounds set locks_at=clock_timestamp()-interval '1 second' where id=$1",
      [firstRound.id],
    );
    assert.deepEqual(await command(), { ok: false, code: "phase-closed" });

    let roundJob;
    for (let i = 0; i < 8; i++) {
      const claims = await Promise.all([
        scheduler.claim(leagueId),
        scheduler.claim(leagueId),
      ]);
      assert.equal(claims.filter(Boolean).length, 1);
      const job = claims.find(Boolean);
      if (job.job_key.startsWith("round:")) {
        roundJob = job;
        break;
      }
      await scheduler.process(job);
    }
    assert.ok(roundJob);
    assert.equal(await scheduler.claim(leagueId), null);
    const [source] = await clubSources(admin, leagueId, club.clubId);
    const healthy = materializeClub(source);
    const injured = {
      ...healthy,
      contracts: healthy.contracts.map((row, index) =>
        index < 3 ? { ...row, injuryStatus: "injured" } : row,
      ),
    };
    assert.equal(lockSide(injured).default_reason, "medical-unavailability");
    const locks = await Promise.all([
      scheduler.freezeRound(roundJob),
      scheduler.freezeRound(roundJob),
    ]);
    const frozen = locks[0];
    assert.deepEqual(locks[1].fixtures, frozen.fixtures);
    const match = frozen.fixtures.find(
      (f) => f.home.snapshot && f.away.snapshot,
    );
    assert.ok(match && match.home.repair_reason && match.away.repair_reason);
    const expected = simulateLocked(
      frozen.season.match_secret,
      {
        leagueId,
        seasonId: frozen.season.id,
        fixtureId: match.dbId,
        ruleset: frozen.season.ruleset_id,
      },
      match.home,
      match.away,
    );
    assert.deepEqual(
      expected.result,
      resolveFixture(
        matchTeam(match.home.snapshot.team, match.home.snapshot.players, true),
        matchTeam(match.away.snapshot.team, match.away.snapshot.players, false),
        expected.seed.toString("hex"),
      ),
    );

    // A worker goes away after locking. The next lease must use exactly those inputs.
    await admin.query(
      "update sbl_private.scheduled_jobs set lease_expires_at=clock_timestamp()-interval '1 second' where lease_token=$1",
      [roundJob.lease_token],
    );
    const renewed = await scheduler.claim(leagueId);
    assert.notEqual(renewed.lease_token, roundJob.lease_token);
    await assert.rejects(() => scheduler.process(roundJob), /lease expired/);
    assert.deepEqual(
      (await scheduler.freezeRound(renewed)).fixtures,
      frozen.fixtures,
    );

    const snapshot = async () =>
      (
        await admin.query(
          `select (select count(*) from sbl_private.match_results where league_id=$1)::int as results,
       (select count(*) from sbl_private.ledger_entries where league_id=$1)::int as ledger,
       (select count(*) from sbl_private.outbox where league_id=$1)::int as events,
       (select jsonb_agg(state order by club_id) from sbl_private.club_command_states where league_id=$1) as teams`,
          [leagueId],
        )
      ).rows[0];
    const before = await snapshot();
    await admin.query(`
    create function sbl_private.test_round_failure() returns trigger language plpgsql as $$
    begin if new.event_type='leagueRoundSettled' then raise exception 'forced settlement crash'; end if;
    return new; end $$;
    create trigger test_round_failure before insert on sbl_private.outbox
      for each row execute function sbl_private.test_round_failure();
  `);
    await assert.rejects(
      () => scheduler.process(renewed),
      /forced settlement crash/,
    );
    assert.deepEqual(await snapshot(), before);
    await admin.query(
      "drop trigger test_round_failure on sbl_private.outbox;drop function sbl_private.test_round_failure()",
    );
    assert.ok(await scheduler.retry(renewed));
    assert.equal(await scheduler.claim(leagueId), null);
    await admin.query(
      "update sbl_private.scheduled_jobs set next_run_at=clock_timestamp() where league_id=$1 and status='pending'",
      [leagueId],
    );

    const retry = await scheduler.claim(leagueId);
    const settlements = await Promise.allSettled([
      scheduler.process(retry),
      scheduler.process(retry),
    ]);
    assert.equal(
      settlements.filter((row) => row.status === "fulfilled").length,
      1,
    );
    assert.match(
      String(settlements.find((row) => row.status === "rejected").reason),
      /lease expired/,
    );
    const {
      rows: [saved],
    } = await admin.query(
      `select home_score,away_score,input_digest,internal_seed,replay
    from sbl_private.match_results where league_id=$1 and fixture_id=$2`,
      [leagueId, match.dbId],
    );
    assert.deepEqual(saved, {
      home_score: expected.result.ownScore,
      away_score: expected.result.opponentScore,
      input_digest: expected.inputDigest,
      internal_seed: expected.seed,
      replay: expected.result.events,
    });
    const {
      rows: [homeClub],
    } = await admin.query(
      "select state from sbl_private.club_command_states where league_id=$1 and club_id=$2",
      [leagueId, match.homeDbId],
    );
    const expectedXp = applyMatchDevelopment(
      match.home.snapshot.team.contracts,
      expected.result.players,
      frozen.round.virtual_day,
    );
    for (const row of expectedXp) {
      const actual = homeClub.state.contracts.find(
        (c) => c.playerId === row.playerId,
      ).instance;
      assert.equal(
        actual.development?.training?.matchXp,
        row.instance.development?.training?.matchXp,
      );
    }
    const after = await snapshot();
    assert.equal(after.results, 5);
    await assert.rejects(() => scheduler.process(retry), /lease expired/);
    assert.deepEqual(await snapshot(), after);

    for (let i = 0; i < 400; i++) {
      if (!(await scheduler.runOnce(leagueId))) break;
    }
    const {
      rows: [season],
    } = await admin.query(
      "select * from sbl_private.seasons where league_id=$1",
      [leagueId],
    );
    assert.equal(season.status, "complete");
    assert.ok(season.champion_club_id);
    const played = await playedFixtures(admin, leagueId, season.id);
    const regular = played
      .filter((row) => row.phase === "league")
      .map((row) => ({
        ...row,
        stage: row.round <= firstRounds ? "first" : "final",
      }));
    assert.equal(
      played.filter((row) => row.phase === "preparation").length,
      110,
    );
    assert.equal(regular.length, 165);
    const seeds = leagueStandings(
      regular.filter((row) => row.round <= firstRounds),
      league.careerId,
    ).map((row) => row.clubId);
    assert.deepEqual(
      new Set(regular.map((row) => row.id)),
      new Set(
        leagueFixtures("2026/27", regular[0].day, seeds).map((row) => row.id),
      ),
    );
    assert.deepEqual(
      season.standings,
      leagueStandings(regular, league.careerId),
    );
    assert.ok(season.standings.every((row) => row.played === 30));
    assert.equal(played.filter((row) => row.phase === "play_in").length, 3);
    assert.ok(
      played.some((row) => row.stage === "final") &&
        played.some((row) => row.administrative),
    );
    assert.equal(await scheduler.runOnce(leagueId), false);
    const {
      rows: [verified],
    } = await admin.query(
      `select
    (select count(*)::int from sbl_private.ledger_entries where league_id=$1 and category='matchIncome') as income,
    (select count(*)::int from sbl_private.ledger_entries where league_id=$1 and category='matchCost') as costs,
    (select count(*)::int from sbl_private.ledger_entries where league_id=$1 and category='playerWages') as wages,
    (select count(*)::int from sbl_private.locked_lineups where league_id=$1 and default_reason is not null) as defaults,
    (select count(*)::int from sbl_private.match_player_lines where league_id=$1) as statistics,
    (select count(*)::int from sbl_private.club_balances b where b.league_id=$1 and b.cash_minor =
      (select sum(amount_minor) from sbl_private.ledger_entries e where (e.league_id,e.club_id)=(b.league_id,b.club_id))) as reconciled,
    (select virtual_day from sbl_private.leagues where id=$2) as isolated_day,
    (select count(*)::int from sbl_private.match_results where league_id=$2) as isolated_matches`,
      [leagueId, other.leagueId],
    );
    assert.deepEqual(
      [verified.income, verified.costs],
      [played.length * 2, played.length * 2],
    );
    assert.ok(verified.wages && verified.defaults && verified.statistics);
    assert.equal(verified.reconciled, 11);
    assert.equal(verified.isolated_day, GAME_START_DAY);
    assert.equal(verified.isolated_matches, 0);
    t.diagnostic(
      JSON.stringify({
        matches: played.length,
        days: season.ends_on - GAME_START_DAY,
        ...verified,
      }),
    );
  },
);
