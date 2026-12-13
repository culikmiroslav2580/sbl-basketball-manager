import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { CampaignCareer } from "../../lib/career-state";
import type {
  CommandEnvelope,
  DomainEvent,
} from "../../lib/domain/game-commands";
import type { LedgerEntry } from "../../lib/financial-ledger";

export type ClubScope = { leagueId: string; clubId: string };
export type CommandTarget = ClubScope & { actorId: string };

export class MandateDenied extends Error {}

type Receipt = {
  club_id: string;
  input_digest: Buffer;
  committed_revision: string;
  result_code: string;
};

type SnapshotRow = {
  state: CampaignCareer;
  phase: string;
  virtual_day: number;
  season_id: string;
  season_status: string;
  first_year: number;
};

type Effects = {
  state: CampaignCareer;
  entries: LedgerEntry[];
  events: DomainEvent[];
  seasonId: string;
  reservedMinor: string;
  arrearsMinor: string;
};

export const minorUnits = (euros: number): bigint => {
  if (!Number.isSafeInteger(euros))
    throw new Error("Non-integer domain amount");
  return BigInt(euros) * BigInt(100);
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
    const client = await this.pool.connect();
    let discard = false;
    const lostConnection = () => {
      discard = true;
    };
    client.on("error", lostConnection);
    try {
      await client.query("begin isolation level read committed");
      await requireMandate(() =>
        client.query("select sbl_private.lock_command_mandate($1,$2,$3)", [
          target.leagueId,
          target.clubId,
          target.actorId,
        ]),
      );
      const result = await apply(new ClubCommandTransaction(client, target));
      await client.query("commit");
      return result;
    } catch (error) {
      // A transport failure during COMMIT has an unknown outcome. The caller
      // retries the same envelope and uses the durable receipt.
      try {
        await client.query("rollback");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.removeListener("error", lostConnection);
      client.release(discard);
    }
  }
}

class ClubCommandTransaction {
  constructor(
    private readonly client: PoolClient,
    private readonly target: CommandTarget,
  ) {}

  async receipt(requestId: string): Promise<Receipt | undefined> {
    const { rows } = await this.client.query<Receipt>(
      `select club_id,input_digest,committed_revision,result_code
        from sbl_private.command_receipts where league_id=$1 and actor_id=$2 and request_id=$3`,
      [this.target.leagueId, this.target.actorId, requestId],
    );
    return rows[0];
  }

  async load(): Promise<SnapshotRow | undefined> {
    const { rows } = await this.client.query<SnapshotRow>(
      `select p.state,l.phase,l.virtual_day,p.season_id,s.status as season_status,s.first_year
        from sbl_private.club_command_states p
        join sbl_private.leagues l on l.id=p.league_id
        join sbl_private.seasons s on (s.league_id,s.id)=(p.league_id,p.season_id)
        where p.league_id=$1 and p.club_id=$2`,
      [this.target.leagueId, this.target.clubId],
    );
    return rows[0];
  }

  async save(
    envelope: CommandEnvelope,
    digest: Buffer,
    effects: Effects,
  ): Promise<void> {
    const { leagueId, clubId, actorId } = this.target;
    const { state, entries, events, seasonId, reservedMinor, arrearsMinor } =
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
    for (const [leg, entry] of entries.entries()) {
      const amount =
        minorUnits(entry.amountEUR) *
        BigInt(entry.direction === "expense" ? -1 : 1);
      await this.client.query(
        `insert into sbl_private.ledger_entries
          (league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
          values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          leagueId,
          clubId,
          eventId,
          leg,
          seasonId,
          entry.day,
          entry.category,
          amount.toString(),
        ],
      );
    }
    await this.client.query(
      "update sbl_private.club_balances set reserved_minor=$3,arrears_minor=$4 where league_id=$1 and club_id=$2",
      [leagueId, clubId, reservedMinor, arrearsMinor],
    );
    const saved = await this.client.query(
      "update sbl_private.club_command_states set state=$3 where league_id=$1 and club_id=$2",
      [leagueId, clubId, JSON.stringify(state)],
    );
    if (saved.rowCount !== 1) throw new Error("Missing command state");

    await this.client.query(
      `insert into sbl_private.command_receipts
        (league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code,ledger_event_id)
        values ($1,$2,$3,$4,$5,$6,$7,$8,'committed',$9)`,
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
