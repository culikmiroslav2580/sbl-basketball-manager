import type { Pool, PoolClient } from "pg";
import { postgresTransaction } from "../commands/postgres-transaction";

export type Lease = {
  league_id: string;
  season_id: string;
  job_key: string;
  lease_token: string;
  attempts: number;
};
export class LostLease extends Error {
  constructor() {
    super("Scheduled job lease expired or changed owner");
  }
}

export function claimJob(
  pool: Pick<Pool, "connect">,
  leagueId: string | null,
  seconds: number,
) {
  return postgresTransaction(pool, async (client) => {
    const { rows } = await client.query<Lease>(
      `with candidate as (
          select league_id,season_id,job_key from sbl_private.scheduled_jobs
          where ($1::uuid is null or league_id=$1) and (job_key like 'day:%' or job_key like 'round:%')
            and ((status='pending' and next_run_at<=clock_timestamp())
              or (status='leased' and lease_expires_at<=clock_timestamp()))
          order by next_run_at,league_id,season_id,job_key limit 1 for update skip locked
        )
        update sbl_private.scheduled_jobs j set status='leased',attempts=j.attempts+1,
          lease_token=gen_random_uuid(),lease_expires_at=clock_timestamp()+make_interval(secs=>$2)
        from candidate c where (j.league_id,j.season_id,j.job_key)=(c.league_id,c.season_id,c.job_key)
        returning j.league_id,j.season_id,j.job_key,j.lease_token,j.attempts`,
      [leagueId, seconds],
    );
    return rows[0] ?? null;
  });
}

export function leaseKey(job: Lease) {
  return [job.league_id, job.season_id, job.job_key, job.lease_token];
}

export async function lockLease(client: PoolClient, job: Lease) {
  await client.query(
    "select id from sbl_private.leagues where id=$1 for update",
    [job.league_id],
  );
  const result = await client.query(
    `select job_key from sbl_private.scheduled_jobs where (league_id,season_id,job_key,lease_token)=($1,$2,$3,$4)
       and status='leased' and lease_expires_at>clock_timestamp() for update`,
    leaseKey(job),
  );
  if (!result.rowCount) throw new LostLease();
}

export async function finishJob(client: PoolClient, job: Lease) {
  const result = await client.query(
    `update sbl_private.scheduled_jobs set status='complete',lease_token=null,lease_expires_at=null
      where (league_id,season_id,job_key,lease_token)=($1,$2,$3,$4)
        and status='leased' and lease_expires_at>clock_timestamp()`,
    leaseKey(job),
  );
  if (!result.rowCount) throw new LostLease();
}

export function retryJob(pool: Pick<Pool, "connect">, job: Lease) {
  return postgresTransaction(pool, async (client) => {
    const result = await client.query(
      `update sbl_private.scheduled_jobs
        set status='pending',lease_token=null,lease_expires_at=null,
            next_run_at=clock_timestamp()+make_interval(secs=>least(60, power(2, least(attempts,6))))
        where (league_id,season_id,job_key,lease_token)=($1,$2,$3,$4)
          and status='leased' and lease_expires_at>clock_timestamp()`,
      leaseKey(job),
    );
    return result.rowCount === 1;
  });
}
