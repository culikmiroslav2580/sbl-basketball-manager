import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { load } from "./audit-league-season.mjs";

const { CommandService } = load("../src/server/commands/command-service.ts");
const { PostgresCommandStore } = load(
  "../src/server/commands/postgres-command-store.ts",
);
const { LeagueInitializer } = load(
  "../src/server/commands/league-initializer.ts",
);
const { materializeClub } = load("../src/server/commands/league-club-state.ts");
const { executeGameCommand } = load("../src/lib/domain/game-commands.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const port = Number(process.env.SBL_TEST_DB_PORT);
assert.ok(port > 0 && port <= 65535 && process.env.SBL_TEST_DB_PASSWORD);
const connection = {
  host: "127.0.0.1",
  port,
  database: "postgres",
  connectionTimeoutMillis: 5000,
};
const envelope = (requestId, expectedRevision, command) => ({
  version: 1,
  requestId,
  expectedRevision,
  expectedCalendarRevision: 0,
  command,
});
const domainEnvelope = (input) => ({
  version: input.version,
  requestId: input.requestId,
  expectedRevision: input.expectedRevision,
  command: input.command,
});
const signer = (playerId) => ({ type: "signPlayer", playerId });
async function waitForLock(admin, queryPrefix) {
  const end = performance.now() + 1500;
  while (performance.now() < end) {
    const { rows:[row] } = await admin.query(
      "select exists(select 1 from pg_stat_activity where query like $1 and wait_event_type='Lock') as waiting",
      [queryPrefix],
    );
    if (row.waiting) return;
    await new Promise(resolve => setTimeout(resolve,10));
  }
  assert.fail("Expected a PostgreSQL lock wait");
}
const domestic = playerCatalog
  .filter((row) => gameForeignStatus(row) === "domestic")
  .sort(
    (a, b) => a.marketValueEUR - b.marketValueEUR || a.id.localeCompare(b.id),
  );

test("authoritative PostgreSQL commands, retries, revocation and failures", async (t) => {
  const admin = new pg.Pool({
    ...connection,
    user: "postgres",
    password: process.env.SBL_TEST_DB_PASSWORD,
  });
  const password = randomBytes(24).toString("hex");
  await admin.query(
    `create role sbl_command_test login password '${password}'; grant sbl_worker to sbl_command_test`,
  );
  const pool = new pg.Pool({
    ...connection,
    user: "sbl_command_test",
    password,
  });
  const provisioningPassword = randomBytes(24).toString("hex");
  await admin.query(
    `create role sbl_provisioning_test login password '${provisioningPassword}'; grant sbl_provisioner to sbl_provisioning_test`,
  );
  const provisioning = new pg.Pool({
    ...connection,
    user: "sbl_provisioning_test",
    password: provisioningPassword,
  });
  t.after(async () => {
    await pool.end();
    await provisioning.end();
    await admin.end();
  });

  // Capability objects owned only by the fixture. They cannot be constructed
  // with equivalent JSON or passed through a public HTTP handler.
  const manager = {},
    rival = {},
    viewer = {};
  const identities = new WeakMap([
    [manager, id(1)],
    [rival, id(3)],
    [viewer, id(4)],
  ]);
  const resolveActor = async (token) => identities.get(token) ?? null;
  const service = new CommandService(
    new PostgresCommandStore(pool),
    resolveActor,
  );

  const initializer = new LeagueInitializer(provisioning, resolveActor);
  const primaryRequest = { requestId: id(781), name: "Aggregate one" };
  const [league, repeatedLeague] = await Promise.all([
    initializer.initialize(manager, primaryRequest),
    initializer.initialize(manager, primaryRequest),
  ]);
  assert.ok(league.ok);
  assert.deepEqual(repeatedLeague, league);
  const rivalLeague = await initializer.initialize(rival, {
    requestId: id(781),
    name: "Aggregate two",
  });
  assert.ok(rivalLeague.ok);
  const scope = (target, template = "levice") => ({
    leagueId: target.leagueId,
    clubId: target.clubs.find((row) => row.templateId === template).clubId,
  });
  const pilot = scope(league),
    other = scope(rivalLeague);
  async function assign(target, user) {
    await admin.query(
      `insert into sbl_private.club_assignments(league_id,club_id,user_id,source)
       values ($1,$2,$3,'aggregate-test')`,
      [target.leagueId, target.clubId, user],
    );
  }
  await assign(pilot, id(1));
  await assign(other, id(3));

  async function persisted({
    leagueId = pilot.leagueId,
    clubId = pilot.clubId,
  } = {}) {
    const { rows } = await admin.query(
      `select p.state,l.career_id,l.virtual_day,c.template_id,c.club_revision,b.cash_minor,b.reserved_minor,
        s.first_year,g.catalog_version,g.generation,g.started_at,g.preparation_days,r.economy_version,
        opening.amount_minor as opening_minor,
        (select count(*) from sbl_private.command_receipts r where r.league_id=p.league_id and r.club_id=p.club_id) as receipts,
        (select count(*) from sbl_private.outbox o where o.league_id=p.league_id) as events,
        (select count(*) from sbl_private.ledger_entries e where e.league_id=p.league_id and e.club_id=p.club_id and category='playerSigning') as fees,
        (select sum(e.amount_minor) from sbl_private.ledger_entries e where e.league_id=p.league_id and e.club_id=p.club_id) as ledger_cash
        from sbl_private.club_command_states p
        join sbl_private.league_clubs c on (c.league_id,c.id)=(p.league_id,p.club_id)
        join sbl_private.club_balances b on (b.league_id,b.club_id)=(p.league_id,p.club_id)
        join sbl_private.leagues l on l.id=p.league_id
        join sbl_private.league_command_contexts g on g.league_id=l.id
        join sbl_private.seasons s on s.league_id=l.id and s.season_no=1
        join sbl_private.rulesets r on r.id=s.ruleset_id
        join sbl_private.ledger_entries opening on (opening.league_id,opening.club_id)=(p.league_id,p.club_id) and opening.category='opening'
        where p.league_id=$1 and p.club_id=$2`,
      [leagueId, clubId],
    );
    const row = rows[0];
    const {
      club_revision,
      cash_minor,
      reserved_minor,
      receipts,
      events,
      fees,
      ledger_cash,
    } = row;
    return {
      club_revision,
      cash_minor,
      reserved_minor,
      receipts,
      events,
      fees,
      ledger_cash,
      state: materializeClub(row),
    };
  }

  await t.test(
    "league bootstrap is complete, atomic and idempotent",
    async () => {
      assert.equal(league.clubs.length, 11);
      assert.equal(new Set(league.clubs.map((row) => row.templateId)).size, 11);
      for (const team of league.clubs) {
        const row = await persisted({
          leagueId: league.leagueId,
          clubId: team.clubId,
        });
        assert.equal(row.cash_minor, "75000000");
        assert.equal(row.ledger_cash, row.cash_minor);
        assert.equal(row.reserved_minor, "0");
        assert.deepEqual(row.state.contracts, []);
        assert.deepEqual(row.state.confirmedMatchday, []);
      }
      const shared = await admin.query(
        `select (select count(*) from sbl_private.league_command_contexts where league_id=$1) as catalogs,
              (select count(*) from sbl_private.seasons where league_id=$1) as seasons,
              (select count(*) from sbl_private.league_initializations where league_id=$1) as initializations`,
        [league.leagueId],
      );
      assert.deepEqual(shared.rows, [
        { catalogs: "1", seasons: "1", initializations: "1" },
      ]);
      assert.deepEqual(
        await initializer.initialize(manager, {
          ...primaryRequest,
          name: "Different",
        }),
        { ok: false, code: "conflict" },
      );
      assert.deepEqual(
        await initializer.initialize(manager, {
          ...primaryRequest,
          budgetEur: 1,
        }),
        { ok: false, code: "invalid-request" },
      );
      assert.deepEqual(
        await initializer.initialize(manager, {
          ...primaryRequest,
          contracts: [],
        }),
        { ok: false, code: "invalid-request" },
      );
      assert.deepEqual(
        await initializer.initialize({ userId: id(1) }, primaryRequest),
        { ok: false, code: "forbidden" },
      );
      await assert.rejects(
        () =>
          pool.query(
            "insert into sbl_private.league_initializations default values",
          ),
        { code: "42501" },
      );

      await admin.query(`
      create function sbl_private.test_abort_bootstrap() returns trigger language plpgsql security definer set search_path = '' as $$
      begin
        if exists(select from sbl_private.leagues where id=new.league_id and name='Interrupted setup')
           and (select count(*) from sbl_private.club_command_states where league_id=new.league_id)=5
        then raise exception 'test interrupted bootstrap'; end if;
        return new;
      end $$;
      create trigger test_abort_bootstrap before insert on sbl_private.club_command_states
        for each row execute function sbl_private.test_abort_bootstrap();
    `);
      const interrupted = { requestId: id(782), name: "Interrupted setup" };
      const before = await admin.query(`
      select (select count(*) from sbl_private.leagues) as leagues,
             (select count(*) from sbl_private.league_initializations) as requests,
             (select count(*) from sbl_private.ledger_entries) as entries
    `);
      await assert.rejects(
        () => initializer.initialize(manager, interrupted),
        /test interrupted bootstrap/,
      );
      const after = await admin.query(`
      select (select count(*) from sbl_private.leagues) as leagues,
             (select count(*) from sbl_private.league_initializations) as requests,
             (select count(*) from sbl_private.ledger_entries) as entries
    `);
      assert.deepEqual(after.rows, before.rows);
      await admin.query(
        "drop trigger test_abort_bootstrap on sbl_private.club_command_states; drop function sbl_private.test_abort_bootstrap()",
      );
      assert.equal(
        (await initializer.initialize(manager, interrupted)).clubs.length,
        11,
      );
    },
  );

  const first = (await persisted()).state;
  const second = (await persisted(other)).state;
  const original = envelope("paired-sign", 0, signer(domestic[0].id));
  await t.test(
    "trusted identity, strict inputs and league isolation",
    async () => {
      const before = await persisted();
      assert.deepEqual(
        await service.execute({ actorId: id(1) }, pilot, original),
        { ok: false, code: "forbidden" },
      );
      assert.deepEqual(await service.execute(viewer, pilot, original), {
        ok: false,
        code: "forbidden",
      });
      assert.deepEqual(await service.execute(rival, pilot, original), {
        ok: false,
        code: "forbidden",
      });
      assert.deepEqual(
        await service.execute(manager, scope(league, "inter"), original),
        { ok: false, code: "forbidden" },
      );
      for (const input of [
        { ...original, actorId: id(1) },
        { ...original, command: { ...original.command, signingFeeEUR: 0 } },
        { ...original, command: { type: "advanceGameDay", mode: "day" } },
        {
          ...original,
          command: {
            type: "setTrainingPlan",
            playerIds: [domestic[0].id],
            assignment: { plan: "shooting", intensity: "medium", xp: 100 },
          },
        },
      ])
        assert.deepEqual(await service.execute(manager, pilot, input), {
          ok: false,
          code: "invalid-command",
        });
      assert.deepEqual(await initializer.initialize(manager,{
        ...primaryRequest,requestId:id(799),career:{...first,budgetEur:9_000_000},
      }),{ok:false,code:"invalid-request"});
      for (const sql of [
        "select internal_seed from sbl_private.match_results",
        "select replay from sbl_private.match_results",
        "select * from sbl_private.locked_lineups",
        "select * from sbl_private.catalog_ratings",
        "select * from sbl_private.season_archives",
        "select * from sbl_private.league_invites",
      ]) await assert.rejects(() => pool.query(sql),{code:"42501"});
      assert.deepEqual(await persisted(), before);
      assert.deepEqual((await persisted(other)).state, second);
      await assert.rejects(
        () =>
          pool.query(
            "insert into sbl_private.club_command_states default values",
          ),
        { code: "42501" },
      );
    },
  );

  await t.test(
    "club storage rejects copied league metadata and financial values",
    async () => {
      const before = await persisted();
      for (const [field, value] of [
        ["budgetEur", "1"],
        ["revision", "1"],
        ["world", "{}"],
        ["calendar", "{}"],
      ]) {
        await assert.rejects(
          () =>
            pool.query(
              `update sbl_private.club_command_states
          set state=jsonb_set(state,array[$3],$4::jsonb) where league_id=$1 and club_id=$2`,
              [pilot.leagueId, pilot.clubId, field, value],
            ),
          { code: "23514" },
        );
      }
      assert.deepEqual(await persisted(), before);
    },
  );

  await t.test(
    "concurrent same request posts one fee, receipt and event set",
    async () => {
      const expected = executeGameCommand(
        first,
        domainEnvelope(original),
        {
          actorId: id(1),
          careerId: league.careerId,
          clubId: "levice",
          role: "manager",
        },
        "league-club",
      );
      assert.ok(expected.ok);
      const outcomes = await Promise.all([
        service.execute(manager, pilot, original),
        service.execute(manager, pilot, {
          command: { playerId: domestic[0].id, type: "signPlayer" },
          requestId: original.requestId,
          expectedRevision: 0,
          expectedCalendarRevision: 0,
          version: 1,
        }),
      ]);
      assert.deepEqual(
        outcomes,
        Array(2).fill({ ok: true, requestId: original.requestId, revision: 1 }),
      );
      const saved = await persisted();
      assert.deepEqual(saved.state, expected.state);
      assert.equal(saved.club_revision, "1");
      assert.equal(saved.receipts, "1");
      assert.equal(saved.fees, "1");
      assert.equal(saved.events, "2");
      assert.equal(saved.cash_minor, saved.ledger_cash);
      assert.ok(Number(saved.reserved_minor) > 0);
      const linked = await admin.query(
        `select e.amount_minor from sbl_private.command_receipts r join sbl_private.ledger_entries e
       on (e.league_id,e.club_id,e.event_id)=(r.league_id,r.club_id,r.ledger_event_id)
       where r.league_id=$1 and r.request_id=$2`,
        [pilot.leagueId, original.requestId],
      );
      assert.deepEqual(linked.rows, [
        {
          amount_minor: String(
            (expected.state.budgetEur - first.budgetEur) * 100,
          ),
        },
      ]);
      assert.deepEqual(
        await service.execute(manager, pilot, {
          ...original,
          command: signer(domestic[1].id),
        }),
        { ok: false, code: "conflict" },
      );
      assert.deepEqual(
        await service.execute(
          manager,
          pilot,
          envelope("repeat-player", 1, original.command),
        ),
        { ok: false, code: "rule-rejected" },
      );
      assert.deepEqual(await persisted(), saved);
    },
  );

  await t.test(
    "competing signatures serialize, separate league may sign the same player",
    async () => {
      const outcomes = await Promise.all([
        service.execute(
          manager,
          pilot,
          envelope("race-1", 1, signer(domestic[1].id)),
        ),
        service.execute(
          manager,
          pilot,
          envelope("race-2", 1, signer(domestic[2].id)),
        ),
        service.execute(rival, other, original),
      ]);
      assert.equal(outcomes.slice(0, 2).filter((row) => row.ok).length, 1);
      assert.ok(outcomes.slice(0, 2).some((row) => row.code === "conflict"));
      assert.deepEqual(outcomes[2], {
        ok: true,
        requestId: original.requestId,
        revision: 1,
      });
      const main = await persisted(),
        separate = await persisted(other);
      assert.equal(main.fees, "2");
      assert.equal(separate.fees, "1");
      assert.notEqual(
        main.state.contracts[0].instance.id,
        separate.state.contracts[0].instance.id,
      );
      assert.deepEqual(await service.execute(manager, pilot, original), {
        ok: true,
        requestId: original.requestId,
        revision: 1,
      });
    },
  );

  await t.test(
    "lineup and training commit without fees and preserve domain output",
    async () => {
      let { state } = await persisted();
      for (const player of domestic
        .filter((row) => !state.contracts.some((c) => c.playerId === row.id))
        .slice(0, 3)) {
        const result = await service.execute(
          manager,
          pilot,
          envelope(
            `roster-${state.revision}`,
            state.revision,
            signer(player.id),
          ),
        );
        assert.ok(result.ok);
        state = (await persisted()).state;
      }
      const before = await persisted();
      const ids = state.contracts.map((row) => row.playerId);
      for (const command of [
        { type: "submitLineup", playerIds: ids },
        {
          type: "setTrainingPlan",
          playerIds: ids.slice(0, 2),
          assignment: { plan: "shooting", intensity: "medium" },
        },
      ]) {
        const input = envelope(command.type, state.revision, {
          ...command,
          playerIds: command.playerIds.map(
            (playerId) =>
              state.contracts.find((row) => row.playerId === playerId).instance
                .id,
          ),
        });
        const direct = executeGameCommand(
          state,
          domainEnvelope({ ...input, command }),
          {
            actorId: id(1),
            careerId: league.careerId,
            clubId: "levice",
            role: "manager",
          },
          "league-club",
        );
        assert.ok(direct.ok);
        assert.deepEqual(await service.execute(manager, pilot, input), {
          ok: true,
          requestId: input.requestId,
          revision: direct.revision,
        });
        state = (await persisted()).state;
        assert.deepEqual(state, direct.state);
      }
      assert.equal((await persisted()).fees, before.fees);
      assert.equal((await persisted()).cash_minor, before.cash_minor);
      assert.deepEqual(
        await service.execute(
          manager,
          pilot,
          envelope("invalid-nomination", state.revision, {
            type: "submitLineup",
            playerIds: [state.contracts[0].instance.id],
          }),
        ),
        { ok: false, code: "rule-rejected" },
      );
    },
  );

  await t.test(
    "mid-transaction fault and disconnected backend leave no partial writes",
    async () => {
      const before = await persisted();
      const candidate = domestic.find(
        (row) => !before.state.contracts.some((c) => c.playerId === row.id),
      );
      await admin.query(`
      create function sbl_private.test_abort_outbox() returns trigger language plpgsql as $$
      begin
        if new.request_id='abort-signed' and new.ordinal=1 then raise exception 'test interrupted commit'; end if;
        return new;
      end $$;
      create trigger test_abort_outbox before insert on sbl_private.outbox
        for each row execute function sbl_private.test_abort_outbox();
    `);
      await assert.rejects(
        () =>
          service.execute(
            manager,
            pilot,
            envelope(
              "abort-signed",
              before.state.revision,
              signer(candidate.id),
            ),
          ),
        /test interrupted commit/,
      );
      await admin.query(
        "drop trigger test_abort_outbox on sbl_private.outbox; drop function sbl_private.test_abort_outbox()",
      );
      assert.deepEqual(await persisted(), before);

      const unplugged = withCommitFault(async (client) => {
        await admin.query("select pg_terminate_backend($1)", [
          client.processID,
        ]);
        return client.query("commit");
      });
      await assert.rejects(() =>
        unplugged.execute(
          manager,
          pilot,
          envelope("disconnect", before.state.revision, signer(candidate.id)),
        ),
      );
      assert.deepEqual(await persisted(), before);
    },
  );

  await t.test(
    "all eleven clubs sign independently and only train their owned instances",
    async () => {
      const otherBefore = await persisted(other);
      const teams = [{ context: manager, target: pilot }];
      for (const [index, template] of league.clubs
        .filter((row) => row.clubId !== pilot.clubId)
        .entries()) {
        const actor = id(101 + index);
        await admin.query("insert into auth.users(id,email) values ($1,$2)", [
          actor,
          `team-${index}@example.invalid`,
        ]);
        await admin.query(
          "insert into sbl_api.profiles(user_id,display_name) values ($1,$2)",
          [actor, `Team ${index}`],
        );
        await admin.query(
          "insert into sbl_private.league_memberships(league_id,user_id,role) values ($1,$2,'manager')",
          [league.leagueId, actor],
        );
        const context = {},
          target = { leagueId: league.leagueId, clubId: template.clubId };
        identities.set(context, actor);
        await assign(target, actor);
        teams.push({ context, target });
      }
      const before = await Promise.all(
        teams.map(({ target }) => persisted(target)),
      );
      const prospect = domestic.find(
        (player) =>
          !before[0].state.contracts.some((row) => row.playerId === player.id),
      );
      const signed = await Promise.all(
        teams.map(({ context, target }, index) =>
          service.execute(
            context,
            target,
            envelope(
              "same-catalog-player",
              before[index].state.revision,
              signer(prospect.id),
            ),
          ),
        ),
      );
      assert.equal(signed.filter((row) => row.ok).length, 11);

      const states = await Promise.all(
        teams.map(({ target }) => persisted(target)),
      );
      const copies = states.map(
        (row) =>
          row.state.contracts.find((entry) => entry.playerId === prospect.id)
            .instance,
      );
      assert.equal(new Set(copies.map((row) => row.id)).size, 11);
      for (const [index, row] of states.entries()) {
        assert.equal(row.cash_minor, row.ledger_cash);
        assert.equal(Number(row.fees), Number(before[index].fees) + 1);
      }
      const training = (reference, plan = "shooting") => ({
        type: "setTrainingPlan",
        playerIds: [reference],
        assignment: { plan, intensity: "medium" },
      });
      assert.deepEqual(
        await service.execute(
          manager,
          pilot,
          envelope(
            "foreign-instance",
            states[0].state.revision,
            training(copies[1].id),
          ),
        ),
        { ok: false, code: "rule-rejected" },
      );
      assert.deepEqual(
        await service.execute(
          manager,
          pilot,
          envelope("foreign-lineup", states[0].state.revision, {
            type: "submitLineup",
            playerIds: [copies[1].id],
          }),
        ),
        { ok: false, code: "rule-rejected" },
      );

      // Keep a club row locked and require another club in the same league to finish.
      const holding = await admin.connect();
      try {
        await holding.query("begin");
        await holding.query(
          "select id from sbl_private.league_clubs where league_id=$1 and id=$2 for update",
          [pilot.leagueId, pilot.clubId],
        );
        const { context, target } = teams[1];
        const result = await Promise.race([
          service.execute(
            context,
            target,
            envelope(
              "independent-lock",
              states[1].state.revision,
              training(copies[1].id, "defense"),
            ),
          ),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error("other clubs are blocked")),
              8000,
            ).unref(),
          ),
        ]);
        assert.ok(result.ok);
      } finally {
        await holding.query("rollback");
        holding.release();
      }
      assert.ok(
        (
          await service.execute(
            manager,
            pilot,
            envelope(
              "own-copy",
              states[0].state.revision,
              training(copies[0].id),
            ),
          )
        ).ok,
      );
      for (const [index, { target }] of teams.entries()) {
        const current = (await persisted(target)).state.contracts.find(
          (row) => row.playerId === prospect.id,
        ).instance;
        assert.deepEqual(current.base, copies[index].base);
        assert.equal(
          current.development?.training?.assignment?.plan,
          index === 0 ? "shooting" : index === 1 ? "defense" : undefined,
        );
        assert.equal(current.development?.training?.trainingXp ?? 0, 0);
      }
      const beforeCalendarChange = await persisted(pilot);
      await admin.query("select sbl_private.advance_calendar_revision($1,0)", [
        pilot.leagueId,
      ]);
      const reset = envelope(
        "calendar-fence",
        beforeCalendarChange.state.revision,
        {
          type: "setTrainingPlan",
          playerIds: [copies[0].id],
          assignment: null,
        },
      );
      assert.deepEqual(await service.execute(manager, pilot, reset), {
        ok: false,
        code: "conflict",
      });
      assert.deepEqual(await persisted(pilot), beforeCalendarChange);
      assert.ok(
        (
          await service.execute(manager, pilot, {
            ...reset,
            expectedCalendarRevision: 1,
          })
        ).ok,
      );
      assert.deepEqual(await persisted(other), otherBefore);
    },
  );

  function withCommitFault(commit) {
    const wrapped = {
      async connect() {
        const client = await pool.connect();
        return {
          query: (sql, args) =>
            sql === "commit" ? commit(client) : client.query(sql, args),
          on: (name, callback) => client.on(name, callback),
          removeListener: (name, callback) =>
            client.removeListener(name, callback),
          release: (discard) => client.release(discard),
        };
      },
    };
    return new CommandService(new PostgresCommandStore(wrapped), resolveActor);
  }

  await t.test(
    "response lost after COMMIT, phase closes, then permissions are revoked",
    async (t) => {
      const before = await persisted(other);
      const next = envelope(
        "lost-response",
        before.state.revision,
        signer(domestic[1].id),
      );
      const connectionLost = withCommitFault(async (client) => {
        await client.query("commit");
        throw new Error("test response lost");
      });
      await assert.rejects(
        () => connectionLost.execute(rival, other, next),
        /test response lost/,
      );
      const saved = await persisted(other);
      await t.test("receipt is denied when the mandate expires while waiting", async (t) => {
        const { rows:[mandate] } = await admin.query(
          `update sbl_private.club_assignments set valid_until=clock_timestamp()+interval '2 seconds'
           where (league_id,club_id,user_id)=($1,$2,$3) returning valid_until`,
          [other.leagueId,other.clubId,id(3)],
        );
        const blocker = await admin.connect();
        let pending;
        let observedAt;
        try {
          await blocker.query("begin");
          await blocker.query("select id from sbl_private.league_clubs where (league_id,id)=($1,$2) for update",[other.leagueId,other.clubId]);
          pending = service.execute(rival,other,next);
          await waitForLock(admin,"select sbl_private.lock_command_mandate%");
          observedAt = performance.now();
          await admin.query("select pg_sleep(greatest(0,extract(epoch from ($1::timestamptz-clock_timestamp()))))",[mandate.valid_until]);
        } finally {
          await blocker.query("rollback");
          blocker.release();
        }
        try {
          assert.deepEqual(await pending,{ok:false,code:"forbidden"});
          t.diagnostic(JSON.stringify({ minimumObservedClubLockWaitMs: Math.round(performance.now()-observedAt) }));
          assert.deepEqual(await persisted(other),saved);
        } finally {
          await admin.query("update sbl_private.club_assignments set valid_until=null where (league_id,club_id,user_id)=($1,$2,$3)",[other.leagueId,other.clubId,id(3)]);
        }
      });
      assert.equal(saved.fees, "2");
      assert.equal(saved.receipts, "2");
      assert.equal(saved.events, "4");
      assert.equal(saved.ledger_cash, saved.cash_minor);
      await admin.query(
        "update sbl_private.leagues set phase='complete' where id=$1",
        [other.leagueId],
      );
      assert.deepEqual(await service.execute(rival, other, next), {
        ok: true,
        requestId: next.requestId,
        revision: 2,
      });
      assert.deepEqual(
        await service.execute(
          rival,
          other,
          envelope("closed", 2, signer(domestic[2].id)),
        ),
        { ok: false, code: "phase-closed" },
      );
      await admin.query(
        "update sbl_private.league_memberships set status='revoked' where league_id=$1 and user_id=$2",
        [other.leagueId, id(3)],
      );
      assert.deepEqual(await service.execute(rival, other, next), {
        ok: false,
        code: "forbidden",
      });
      assert.deepEqual(await persisted(other), saved);
    },
  );
});
