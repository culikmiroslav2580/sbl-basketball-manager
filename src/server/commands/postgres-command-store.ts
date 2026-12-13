import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { CampaignCareer } from "../../lib/career-state";
import type {
  CommandEnvelope,
  DomainEvent,
} from "../../lib/domain/game-commands";
import type { LedgerEntry } from "../../lib/financial-ledger";

import { clubSources, persistClub, type ClubScope } from "./club-persistence";
import { postgresTransaction } from "./postgres-transaction";
import { playedFixtures, projectCompetition } from "../scheduling/competition";

export { minorUnits, type ClubScope } from "./club-persistence";
export type CommandTarget = ClubScope & { actorId: string };

export class MandateDenied extends Error {}

type Receipt = {
  club_id: string;
  input_digest: Buffer;
  committed_revision: string;
  result_code: string;
  expected_calendar_revision: string | null;
};

type Effects = {
  state: CampaignCareer;
  entries: LedgerEntry[];
  events: DomainEvent[];
  seasonId: string;
};

async function requireMandate<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "42501"
    ) {
      throw new MandateDenied();
    }
    throw error;
  }
}

export class PostgresCommandStore {
  constructor(private readonly pool: Pick<Pool, "connect">) {}

  async transaction<T>(
    target: CommandTarget,
    apply: (command: ClubCommandTransaction) => Promise<T>,
  ): Promise<T> {
    return postgresTransaction(this.pool, async (client) => {
      await requireMandate(() =>
        client.query("select sbl_private.lock_command_mandate($1,$2,$3)", [
          target.leagueId,
          target.clubId,
          target.actorId,
        ]),
      );
      return apply(new ClubCommandTransaction(client, target));
    });
  }
}

class ClubCommandTransaction {
  constructor(
    private readonly client: PoolClient,
    private readonly target: CommandTarget,
  ) {}

  async receipt(requestId: string): Promise<Receipt | undefined> {
    const { rows } = await this.client.query<Receipt>(
      `select club_id,input_digest,committed_revision,result_code,expected_calendar_revision
        from sbl_private.command_receipts where league_id=$1 and actor_id=$2 and request_id=$3`,
      [this.target.leagueId, this.target.actorId, requestId],
    );
    return rows[0];
  }

  async load() {
    const [source] = await clubSources(this.client, this.target.leagueId, this.target.clubId);
    if (!source?.season_id) return source && { source, competition: undefined };
    const games = await playedFixtures(this.client, this.target.leagueId, source.season_id);
    const season = `${source.first_year}/${String(source.first_year! + 1).slice(-2)}`;
    const competition = projectCompetition(season, source.season_start, source.career_id, games);
    return { source, competition };
  }

  async deadlinePassed(seasonId: string) {
    const { rows } = await this.client.query<{ closed: boolean }>(
      `select exists(select 1 from sbl_private.fixture_sides t
        join sbl_private.fixtures f on (f.league_id,f.season_id,f.id)=(t.league_id,t.season_id,t.fixture_id)
        join sbl_private.rounds r on (r.league_id,r.season_id,r.id)=(f.league_id,f.season_id,f.round_id)
        where t.league_id=$1 and t.club_id=$2 and t.season_id=$3 and f.fixture_key is not null
          and r.settled_at is null and r.locks_at <= clock_timestamp()) as closed`,
      [this.target.leagueId, this.target.clubId, seasonId],
    );
    return rows[0].closed;
  }

  async save(
    envelope: CommandEnvelope,
    digest: Buffer,
    expectedCalendarRevision: number,
    effects: Effects,
  ): Promise<void> {
    const { leagueId, clubId, actorId } = this.target;
    const { state, entries, events, seasonId } =
      effects;
    const { rows } = await requireMandate(() =>
      this.client.query<{ revision: string | null }>(
        "select sbl_private.advance_club_revision($1,$2,$3,$4) as revision",
        [leagueId, clubId, actorId, envelope.expectedRevision],
      ),
    );
    if (rows[0]?.revision !== String(state.revision))
      throw new Error("Inconsistent command revision");

    const eventId = entries.length ? randomUUID() : null;
    await persistClub(this.client, this.target, seasonId, eventId, state, entries);

    await this.client.query(
      `insert into sbl_private.command_receipts
        (league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code,ledger_event_id,expected_calendar_revision)
        values ($1,$2,$3,$4,$5,$6,$7,$8,'committed',$9,$10)`,
      [
        leagueId,
        actorId,
        envelope.requestId,
        clubId,
        envelope.version,
        digest,
        envelope.expectedRevision,
        state.revision,
        eventId,
        expectedCalendarRevision,
      ],
    );
    for (const [ordinal, event] of events.entries()) {
      await this.client.query(
        `insert into sbl_private.outbox(league_id,event_id,event_type,payload,actor_id,request_id,ordinal)
          values ($1,gen_random_uuid(),$2,$3,$4,$5,$6)`,
        [
          leagueId,
          event.type,
          JSON.stringify(event),
          actorId,
          envelope.requestId,
          ordinal,
        ],
      );
    }
  }
}
