import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { CampaignCareer } from "../../lib/career-state";
import type {
  CommandEnvelope,
  DomainEvent,
} from "../../lib/domain/game-commands";
import type { LedgerEntry } from "../../lib/financial-ledger";

import { clubState, type ClubCommandSource } from "./league-club-state";
import { postgresTransaction } from "./postgres-transaction";

export type ClubScope = { leagueId: string; clubId: string };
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

  async load(): Promise<ClubCommandSource | undefined> {
    const { rows } = await this.client.query<ClubCommandSource>(
      `select p.state,l.career_id,l.phase,l.virtual_day,l.calendar_revision,s.id as season_id,s.first_year,
        c.club_revision,c.template_id,g.catalog_version,g.generation,g.started_at,g.preparation_days,r.economy_version,
        b.cash_minor,e.amount_minor as opening_minor
        from sbl_private.club_command_states p
        join sbl_private.leagues l on l.id=p.league_id
        join sbl_private.league_command_contexts g on g.league_id=l.id
        join sbl_private.league_clubs c on (c.league_id,c.id)=(p.league_id,p.club_id)
        join sbl_private.club_balances b on (b.league_id,b.club_id)=(p.league_id,p.club_id)
        join sbl_private.ledger_entries e on (e.league_id,e.club_id)=(p.league_id,p.club_id) and e.category='opening'
        left join sbl_private.seasons s on s.league_id=p.league_id and s.status='active'
        left join sbl_private.rulesets r on r.id=s.ruleset_id
        where p.league_id=$1 and p.club_id=$2`,
      [this.target.leagueId, this.target.clubId],
    );
    return rows[0];
  }

  async save(
    envelope: CommandEnvelope,
    digest: Buffer,
    expectedCalendarRevision: number,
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
    const balance = await this.client.query<{ cash_minor: string }>(
      "update sbl_private.club_balances set reserved_minor=$3,arrears_minor=$4 where league_id=$1 and club_id=$2 returning cash_minor",
      [leagueId, clubId, reservedMinor, arrearsMinor],
    );
    if (
      balance.rows[0]?.cash_minor !== minorUnits(state.budgetEur).toString()
    ) {
      throw new Error("Posted cash does not match the domain result");
    }
    const saved = await this.client.query(
      "update sbl_private.club_command_states set state=$3 where league_id=$1 and club_id=$2",
      [leagueId, clubId, JSON.stringify(clubState(state))],
    );
    if (saved.rowCount !== 1) throw new Error("Missing command state");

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
