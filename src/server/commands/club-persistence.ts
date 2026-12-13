import type { PoolClient } from "pg";
import type { CampaignCareer } from "../../lib/career-state";
import type { LedgerEntry } from "../../lib/financial-ledger";
import { financialSummary } from "../../lib/players/economy";
import { clubState, type ClubCommandSource } from "./league-club-state";

export type ClubScope = { leagueId: string; clubId: string };

export const minorUnits = (euros: number): bigint => {
  if (!Number.isSafeInteger(euros))
    throw new Error("Non-integer domain amount");
  return BigInt(euros) * BigInt(100);
};

export async function clubSources(
  client: PoolClient,
  leagueId: string,
  clubId: string | null = null,
) {
  const { rows } = await client.query<
    ClubCommandSource & { db_club_id: string; season_start: number }
  >(
    `select p.state,l.career_id,l.phase,l.virtual_day,l.calendar_revision,s.id as season_id,s.first_year,
        c.club_revision,c.template_id,g.catalog_version,g.generation,g.started_at,g.preparation_days,r.economy_version,
        b.cash_minor,e.amount_minor as opening_minor,c.id as db_club_id,s.starts_on as season_start,
        coalesce((select sum(amount_minor) from sbl_private.ledger_entries x
          where (x.league_id,x.club_id)=(p.league_id,p.club_id)
            and x.category in ('matchIncome','matchCost','competitionPrize')),0)::text as match_cash_minor
        from sbl_private.club_command_states p
        join sbl_private.leagues l on l.id=p.league_id
        join sbl_private.league_command_contexts g on g.league_id=l.id
        join sbl_private.league_clubs c on (c.league_id,c.id)=(p.league_id,p.club_id)
        join sbl_private.club_balances b on (b.league_id,b.club_id)=(p.league_id,p.club_id)
        join sbl_private.ledger_entries e on (e.league_id,e.club_id)=(p.league_id,p.club_id) and e.category='opening'
        left join sbl_private.seasons s on s.league_id=p.league_id and s.status='active'
        left join sbl_private.rulesets r on r.id=s.ruleset_id
        where p.league_id=$1 and ($2::uuid is null or p.club_id=$2) order by p.club_id`,
    [leagueId, clubId],
  );
  return rows;
}

export async function persistClub(
  client: PoolClient,
  { leagueId, clubId }: ClubScope,
  seasonId: string,
  eventId: string | null,
  state: CampaignCareer,
  entries: readonly LedgerEntry[],
) {
  // Credit first in the atomic batch so a club is not rejected merely due to
  // the bookkeeping order of same-batch income and costs.
  const ordered = [...entries].sort(
    (a, b) =>
      Number(a.direction === "expense") - Number(b.direction === "expense"),
  );
  for (const [leg, entry] of ordered.entries()) {
    const amount =
      minorUnits(entry.amountEUR) *
      BigInt(entry.direction === "expense" ? -1 : 1);
    await client.query(
      `insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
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
  const finance = financialSummary(state);
  const balance = await client.query<{ cash_minor: string }>(
    "update sbl_private.club_balances set reserved_minor=$3,arrears_minor=$4 where league_id=$1 and club_id=$2 returning cash_minor",
    [
      leagueId,
      clubId,
      minorUnits(
        finance.committedWagesEUR + finance.staffCommittedWagesEUR,
      ).toString(),
      minorUnits(finance.unpaidWagesEUR).toString(),
    ],
  );
  if (balance.rows[0]?.cash_minor !== minorUnits(state.budgetEur).toString())
    throw new Error("Posted cash does not match the domain result");
  const saved = await client.query(
    "update sbl_private.club_command_states set state=$3 where league_id=$1 and club_id=$2",
    [leagueId, clubId, JSON.stringify(clubState(state))],
  );
  if (saved.rowCount !== 1) throw new Error("Missing command state");
}
