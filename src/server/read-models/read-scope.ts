import { createHmac } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { ActorResolver } from "../commands/command-service";
import { postgresTransaction } from "../commands/postgres-transaction";
import type { Page, Paging } from "./dto";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const validRef = (value: string) => typeof value === "string" && uuid.test(value);

export type LeagueScope = { id: string; public_id: string; name: string; phase: string; virtual_day: number; calendar_revision: string };
export type OwnScope = { id: string; template_id: string; club_revision: string };

export class ReadScope<Context> {
  private readonly key: Buffer;
  constructor(private readonly pool: Pick<Pool, "connect">, private readonly resolveActor: ActorResolver<Context>, key: Buffer) {
    if (key.length < 32) throw new Error("Read model identity key is too short");
    this.key = Buffer.from(key);
  }

  ref(type: "market" | "academy" | "instance" | "notice", leagueId: string, value: string, clubId?: string) {
    return createHmac("sha256", this.key).update(JSON.stringify([1,type,leagueId,clubId ?? null,value])).digest("base64url");
  }

  async league<T>(
    context: Context, ref: string, read: (client: PoolClient, league: LeagueScope, actor: string | null) => Promise<T>,
  ): Promise<T | null> {
    if (!validRef(ref)) return null;
    try {
      const actor = await this.resolveActor(context);
      if (actor !== null && !validRef(actor)) return null;
      return await postgresTransaction(this.pool, async client => {
        // The first SELECT fixes the same committed snapshot for authorization and data.
        await client.query("set transaction isolation level repeatable read, read only");
        const { rows:[league] } = await client.query<LeagueScope>(
          `select l.id,l.public_id,l.name,l.phase,l.virtual_day,l.calendar_revision
           from sbl_private.leagues l where l.public_id=$1 and
           (l.visibility='public' or exists (select 1 from sbl_private.league_memberships m
            where m.league_id=l.id and m.user_id=$2 and m.status='active'))`, [ref,actor],
        );
        return league ? read(client,league,actor) : null;
      });
    } catch {
      throw new Error("Read model unavailable");
    }
  }

  async club<T>(
    context: Context, leagueRef: string, clubRef: string,
    read: (client: PoolClient, league: LeagueScope, club: OwnScope) => Promise<T>,
  ): Promise<T | null> {
    if (!validRef(clubRef)) return null;
    return this.league(context, leagueRef, async (client,league,actor) => {
      if (!actor) return null;
      const { rows:[club] } = await client.query<OwnScope>(
        `select c.id,c.template_id,c.club_revision from sbl_private.league_clubs c
         join sbl_private.league_memberships m on m.league_id=c.league_id
         join sbl_private.club_assignments a on (a.league_id,a.club_id,a.user_id)=(c.league_id,c.id,m.user_id)
         where c.league_id=$1 and c.public_id=$2 and m.user_id=$3 and m.status='active'
           and m.role in ('commissioner','manager') and a.valid_from<=statement_timestamp()
           and (a.valid_until is null or a.valid_until>statement_timestamp())`,
        [league.id,clubRef,actor],
      );
      return club ? read(client,league,club) : null;
    });
  }
}

export function pageWindow(options: Paging) {
  if (!options || typeof options !== "object" || Array.isArray(options)) return null;
  const { page = 1, limit = 20 } = options;
  return Number.isInteger(page) && page >= 1 && page <= 5000 && Number.isInteger(limit) && limit >= 1 && limit <= 30
    ? {page,limit,offset:(page-1)*limit} : null;
}
export function pageOf<T>(rows: T[], window: NonNullable<ReturnType<typeof pageWindow>>): Page<T> {
  return { items: rows.slice(0,window.limit), nextPage: rows.length > window.limit && window.page < 5000 ? window.page+1 : null };
}
