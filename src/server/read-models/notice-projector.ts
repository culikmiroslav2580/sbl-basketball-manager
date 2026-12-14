import type { Pool } from "pg";

/** One recoverable batch. The primary key is the consumer's receipt. */
export async function projectReadNotices(pool: Pick<Pool, "query">): Promise<number> {
  const result = await pool.query(
    `insert into sbl_private.read_notices(league_id,event_id,kind,occurred_at)
     select o.league_id,o.event_id,o.event_type,o.created_at from sbl_private.outbox o
     where o.event_type in ('leagueRoundSettled','leagueSeasonCompleted')
       and not exists (select 1 from sbl_private.read_notices n where (n.league_id,n.event_id)=(o.league_id,o.event_id))
     order by o.created_at,o.league_id,o.event_id limit 100
     on conflict (league_id,event_id) do nothing`,
  );
  return result.rowCount ?? 0;
}
