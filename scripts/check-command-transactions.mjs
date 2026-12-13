import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { load } from "./audit-league-season.mjs";

const { CommandService } = load("../src/server/commands/command-service.ts");
const { PostgresCommandStore } = load(
  "../src/server/commands/postgres-command-store.ts",
);
const { createBaseCampaign } = load("../src/lib/career-state.ts");
const { executeGameCommand, prepareCareerForCommands } = load(
  "../src/lib/domain/game-commands.ts",
);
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
const pilot = { leagueId: id(21), clubId: id(31) };
const other = { leagueId: id(22), clubId: id(31) };
const envelope = (requestId, expectedRevision, command) => ({
  version: 1,
  requestId,
  expectedRevision,
  command,
});
const signer = (playerId) => ({ type: "signPlayer", playerId });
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
  t.after(async () => {
    await pool.end();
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

  async function seed(scope, careerId, seasonId) {
    const state = prepareCareerForCommands(
      createBaseCampaign("levice", careerId, "2026-09-24T00:00:00.000Z"),
    );
    await admin.query(
      "update sbl_private.leagues set phase='preparation',virtual_day=$2 where id=$1",
      [scope.leagueId, state.calendar.day],
    );
    await admin.query(
      "insert into sbl_private.club_command_states(league_id,club_id,season_id,state) values ($1,$2,$3,$4)",
      [scope.leagueId, scope.clubId, seasonId, JSON.stringify(state)],
    );
    return state;
  }
  const first = await seed(pilot, id(11), id(41));
  const second = await seed(other, id(12), id(42));

  async function persisted({
    leagueId = pilot.leagueId,
    clubId = pilot.clubId,
  } = {}) {
    const { rows } = await admin.query(
      `select p.state,c.club_revision,b.cash_minor,b.reserved_minor,
        (select count(*) from sbl_private.command_receipts r where r.league_id=p.league_id and r.club_id=p.club_id) as receipts,
        (select count(*) from sbl_private.outbox o where o.league_id=p.league_id) as events,
        (select count(*) from sbl_private.ledger_entries e where e.league_id=p.league_id and e.club_id=p.club_id and category='playerSigning') as fees,
        (select sum(e.amount_minor) from sbl_private.ledger_entries e where e.league_id=p.league_id and e.club_id=p.club_id) as ledger_cash
        from sbl_private.club_command_states p
        join sbl_private.league_clubs c on (c.league_id,c.id)=(p.league_id,p.club_id)
        join sbl_private.club_balances b on (b.league_id,b.club_id)=(p.league_id,p.club_id)
        where p.league_id=$1 and p.club_id=$2`,
      [leagueId, clubId],
    );
    return rows[0];
  }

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
        await service.execute(
          manager,
          { leagueId: pilot.leagueId, clubId: id(32) },
          original,
        ),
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
    "database requires the snapshot, revision and posted cash to agree at commit",
    async () => {
      const before = await persisted();
      for (const [field, value] of [
        ["budgetEur", "1"],
        ["revision", "1"],
      ]) {
        await assert.rejects(
          () =>
            pool.query(
              `update sbl_private.club_command_states
          set state=jsonb_set(state,array[$3],$4::jsonb) where league_id=$1 and club_id=$2`,
              [pilot.leagueId, pilot.clubId, field, value],
            ),
          { code: "23503" },
        );
      }
      assert.deepEqual(await persisted(), before);
    },
  );

  await t.test(
    "concurrent same request posts one fee, receipt and event set",
    async () => {
      const expected = executeGameCommand(first, original, {
        actorId: id(1),
        careerId: id(11),
        clubId: "levice",
        role: "manager",
      });
      assert.ok(expected.ok);
      const outcomes = await Promise.all([
        service.execute(manager, pilot, original),
        service.execute(manager, pilot, {
          command: { playerId: domestic[0].id, type: "signPlayer" },
          requestId: original.requestId,
          expectedRevision: 0,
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
        const input = envelope(command.type, state.revision, command);
        const direct = executeGameCommand(state, input, {
          actorId: id(1),
          careerId: id(11),
          clubId: "levice",
          role: "manager",
        });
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
            playerIds: [ids[0]],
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
    async () => {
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
