import type { Pool, PoolClient } from "pg";

export async function postgresTransaction<T>(
  pool: Pick<Pool, "connect">,
  apply: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let discard = false;
  const lostConnection = () => {
    discard = true;
  };
  client.on("error", lostConnection);
  try {
    await client.query("begin isolation level read committed");
    const result = await apply(client);
    await client.query("commit");
    return result;
  } catch (error) {
    // When COMMIT's outcome is unknown, the caller retries the same request.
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
