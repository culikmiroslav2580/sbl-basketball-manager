import { createHash, randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { LeagueInitializer } from "../commands/league-initializer";
import { postgresTransaction } from "../commands/postgres-transaction";
import { invitationToken, inviteHours, publicId, scheduleHours } from "./identifiers";

type Role = "commissioner" | "manager" | "viewer";
type Membership = { role: Role; status: "active" | "revoked" };
type Club = { ref: string; template: string; name: string; manager: string | null; own: boolean; ready: boolean };
type Member = { ref: string; name: string; role: Role; assigned: boolean };
type Invitation = { ref: string; club: string | null; expires: Date; status: "active" | "expired" | "used" | "revoked" };

const activeNow = "valid_from<=statement_timestamp() and (valid_until is null or valid_until>statement_timestamp())";
const activeAtWrite = "valid_from<=clock_timestamp() and (valid_until is null or valid_until>clock_timestamp())";
const digest = (token: string) => createHash("sha256").update(token).digest();
export type LobbyAction =
  | { type: "accept"; token: string; club: string | null }
  | { type: "invite"; league: string; club: string | null; hours: number }
  | { type: "revokeInvite"; league: string; invite: string }
  | { type: "assign"; league: string; club: string; member: string }
  | { type: "revokeMandate"; league: string; club: string }
  | { type: "leave"; league: string }
  | { type: "ready"; league: string; ready: boolean }
  | { type: "schedule"; league: string; start: Date; hours: number };
type Failure = "forbidden" | "invalid" | "expired" | "occupied" | "assigned" | "started" | "limit" | "conflict";
type Result = { code: Failure } | { code: "ok"; league: string; token?: string };

async function member(client: PoolClient, league: string, actor: string) {
  return (await client.query<Membership>(
    "select role,status from sbl_private.league_memberships where (league_id,user_id)=($1,$2) for share",[league,actor],
  )).rows[0];
}

async function audit(client: PoolClient, league: string, actor: string, action: string, club?: string, subject?: string) {
  await client.query(
    "insert into sbl_private.audit_events(league_id,actor_id,action,club_id,subject_user_id) values($1,$2,$3,$4,$5)",
    [league,actor,action,club ?? null,subject ?? null],
  );
}

async function lock(client: PoolClient, ref: string) {
  return (await client.query<{id:string|null}>("select sbl_private.lock_league_lobby($1) as id",[ref])).rows[0].id;
}

async function claim(client: PoolClient, league: string, club: string, user: string) {
  const { rows:[existing] } = await client.query<{ assigned:boolean; occupied:boolean }>(
    `select exists(select 1 from sbl_private.club_assignments where (league_id,user_id)=($1,$2)
         and (valid_until is null or valid_until>clock_timestamp())) as assigned,
       exists(select 1 from sbl_private.club_assignments where (league_id,club_id)=($1,$3)
         and (valid_until is null or valid_until>clock_timestamp())) as occupied`,[league,user,club],
  );
  return existing;
}

export class LobbyStore {
  // The caller must pass the actor resolved from the verified server session.
  constructor(private readonly pool: Pool, private readonly provisioning: Pool) {}

  async create(actor: string, name: string, requestId: string): Promise<Result> {
    const initializer = new LeagueInitializer(this.provisioning, async () => actor);
    const result = await initializer.initialize(null,{name,requestId});
    if (!result.ok) return {code:result.code==="invalid-request" ? "invalid" : result.code};
    const { rows:[row] } = await this.pool.query<{ref:string}>(
      "select public_id as ref from sbl_private.leagues where id=$1",[result.leagueId],
    );
    return row ? {code:"ok",league:row.ref} : {code:"forbidden"};
  }

  async list(actor: string) {
    return (await this.pool.query<{ref:string;name:string;role:Role;club:string|null}>(
      `select l.public_id as ref,l.name,m.role,c.name as club
       from sbl_private.league_memberships m join sbl_private.leagues l on l.id=m.league_id
       left join sbl_private.club_assignments a on (a.league_id,a.user_id)=(m.league_id,m.user_id) and ${activeNow}
       left join sbl_private.league_clubs c on (c.league_id,c.id)=(a.league_id,a.club_id)
       where m.user_id=$1 and m.status='active' and l.visibility='private' order by l.name,l.public_id`,[actor],
    )).rows;
  }

  async detail(actor: string, ref: string) {
    if (!publicId(ref)) return null;
    return postgresTransaction(this.pool,async client => {
      await client.query("set transaction isolation level repeatable read read only");
      const { rows:[league] } = await client.query<{id:string;name:string;role:Role;started:boolean;start:Date|null;hours:number}>(
        `select l.id,l.name,m.role,s.proposed_start as start,coalesce(s.hours_per_day,24) as hours,
          exists(select 1 from sbl_private.season_clocks where league_id=l.id) as started
         from sbl_private.leagues l join sbl_private.league_memberships m on m.league_id=l.id
         left join sbl_private.league_lobby_settings s on s.league_id=l.id
         where l.public_id=$1 and m.user_id=$2 and m.status='active' and l.visibility='private'`,[ref,actor],
      );
      if (!league) return null;
      const { rows:clubs } = await client.query<Club>(
        `select c.public_id as ref,c.template_id as template,c.name,p.display_name as manager,
          coalesce(a.user_id=$2,false) as own,coalesce(a.ready,false) as ready
         from sbl_private.league_clubs c
         left join sbl_private.club_assignments a on (a.league_id,a.club_id)=(c.league_id,c.id) and ${activeNow}
         left join sbl_api.profiles p on p.user_id=a.user_id where c.league_id=$1 order by c.name`,[league.id,actor],
      );
      const { rows:members } = await client.query<Member>(
        `select m.public_id as ref,p.display_name as name,m.role,a.id is not null as assigned
         from sbl_private.league_memberships m join sbl_api.profiles p on p.user_id=m.user_id
         left join sbl_private.club_assignments a on (a.league_id,a.user_id)=(m.league_id,m.user_id) and ${activeNow}
         where m.league_id=$1 and m.status='active' order by p.display_name,m.public_id`,[league.id],
      );
      const invites = league.role==="commissioner" ? (await client.query<Invitation>(
        `select i.public_id as ref,c.name as club,i.expires_at as expires,
          case when i.used_at is not null then 'used' when i.revoked_at is not null then 'revoked'
            when i.expires_at<=statement_timestamp() then 'expired' else 'active' end as status
         from sbl_private.league_invites i left join sbl_private.league_clubs c on (c.league_id,c.id)=(i.league_id,i.club_id)
         where i.league_id=$1 order by i.created_at desc,i.public_id limit 50`,[league.id],
      )).rows : [];
      const {name,role,started,start,hours} = league;
      return {ref,name,role,started,start,hours,clubs,members,invites};
    });
  }

  async preview(token: string) {
    if (!invitationToken(token)) return null;
    const {rows} = await this.pool.query<{name:string;expires:Date;pinned:boolean;ref:string|null;club:string|null}>(
      `select l.name,i.expires_at as expires,i.club_id is not null as pinned,c.public_id as ref,c.name as club
       from sbl_private.league_invites i join sbl_private.leagues l on l.id=i.league_id
       left join sbl_private.league_clubs c on c.league_id=l.id and (i.club_id is null or c.id=i.club_id)
         and not exists(select 1 from sbl_private.club_assignments a where (a.league_id,a.club_id)=(l.id,c.id)
           and (a.valid_until is null or a.valid_until>statement_timestamp()))
       where i.token_digest=$1 and i.used_at is null and i.revoked_at is null
         and i.expires_at>statement_timestamp() and l.visibility='private' order by c.name`,[digest(token)],
    );
    if (!rows.length) return null;
    const {name,expires,pinned} = rows[0];
    return {name,expires,pinned,clubs:rows.flatMap(row=>row.ref && row.club ? [{ref:row.ref,name:row.club}] : [])};
  }

  private accept(actor: string, token: string, choice: string | null): Promise<Result> {
    return postgresTransaction(this.pool,async client => {
      const key = digest(token);
      const {rows:[found]} = await client.query<{ref:string}>(
        `select l.public_id as ref from sbl_private.leagues l join sbl_private.league_invites i on i.league_id=l.id
         where i.token_digest=$1 and l.visibility='private'`,[key],
      );
      if (!found) return {code:"expired"};
      const league = await lock(client,found.ref);
      if (!league) return {code:"expired"};
      const {rows:[invite]} = await client.query<{club_id:string|null}>(
        `select club_id from sbl_private.league_invites where (league_id,token_digest)=($1,$2)
         and expires_at>clock_timestamp() and used_at is null and revoked_at is null`,[league,key],
      );
      if (!invite) return {code:"expired"};
      const {rows:[club]} = await client.query<{id:string}>(
        "select id from sbl_private.league_clubs where league_id=$1 and public_id=$2",[league,choice],
      );
      if (!club || (invite.club_id && club.id!==invite.club_id)) return {code:"invalid"};
      const availability = await claim(client,league,club.id,actor);
      if (availability.assigned) return {code:"assigned"};
      if (availability.occupied) return {code:"occupied"};
      const current = await member(client,league,actor);
      if (current?.status==="revoked") return {code:"forbidden"};
      const consumed = await client.query(
        `update sbl_private.league_invites set used_by=$3,used_at=statement_timestamp()
         where (league_id,token_digest)=($1,$2) and used_at is null and revoked_at is null and expires_at>statement_timestamp()`,
        [league,key,actor],
      );
      if (!consumed.rowCount) return {code:"expired"};
      if (!current) await client.query(
        "insert into sbl_private.league_memberships(league_id,user_id,role) values($1,$2,'manager')",[league,actor],
      );
      else if (current.role==="viewer") await client.query(
        "update sbl_private.league_memberships set role='manager' where (league_id,user_id)=($1,$2)",[league,actor],
      );
      await this.assign(client,league,club.id,actor,"invitation");
      await audit(client,league,actor,"lobby.invite.accepted",club.id,actor);
      return {code:"ok",league:found.ref};
    });
  }

  private async assign(client: PoolClient, league: string, club: string, user: string, source: string) {
    await client.query(
      `insert into sbl_private.club_assignments(league_id,club_id,user_id,valid_from,source)
       values($1,$2,$3,clock_timestamp(),$4)`,[league,club,user,source],
    );
  }

  async perform(actor: string, action: LobbyAction): Promise<Result> {
    try {
      if (action.type==="accept") return await this.accept(actor,action.token,action.club);
      return await postgresTransaction(this.pool,async client => {
        const league = await lock(client,action.league);
        if (!league) return {code:"forbidden"};
        const current = await member(client,league,actor);
        if (current?.status!=="active") return {code:"forbidden"};
        const restricted = action.type!=="ready" && action.type!=="leave";
        if (restricted && current.role!=="commissioner") return {code:"forbidden"};
        const ok = {code:"ok",league:action.league} as const;
        if (action.type==="schedule" || action.type==="ready") {
          const started = await client.query("select 1 from sbl_private.season_clocks where league_id=$1 limit 1",[league]);
          if (started.rowCount) return {code:"started"};
        }
        let club: string | undefined;
        if ("club" in action && action.club) {
          const found = await client.query<{id:string}>(
            "select id from sbl_private.league_clubs where league_id=$1 and public_id=$2",[league,action.club],
          );
          club = found.rows[0]?.id;
          if (!club) return {code:"invalid"};
        }
        switch (action.type) {
          case "invite": {
            if (!inviteHours.some(hours=>hours===action.hours)) return {code:"invalid"};
            if (club && (await claim(client,league,club,actor)).occupied) return {code:"occupied"};
            const {rows:[row]} = await client.query<{count:number}>(
              `select count(*)::int as count from sbl_private.league_invites where league_id=$1
               and revoked_at is null and used_at is null and expires_at>clock_timestamp()`,[league],
            );
            if (row.count>=33) return {code:"limit"};
            const token = randomBytes(32).toString("base64url");
            await client.query(
              `insert into sbl_private.league_invites(league_id,club_id,token_digest,expires_at)
               values($1,$2,$3,clock_timestamp()+make_interval(hours=>$4))`,[league,club ?? null,digest(token),action.hours],
            );
            await audit(client,league,actor,"lobby.invite.created",club);
            return {...ok,token};
          }
          case "revokeInvite": {
            const revoked = await client.query<{club_id:string|null}>(
              `update sbl_private.league_invites set revoked_at=clock_timestamp()
               where (league_id,public_id)=($1,$2) and used_at is null and revoked_at is null
                 and expires_at>clock_timestamp() returning club_id`,[league,action.invite],
            );
            if (!revoked.rowCount) return {code:"expired"};
            await audit(client,league,actor,"lobby.invite.revoked",revoked.rows[0].club_id ?? undefined);
            return ok;
          }
          case "assign": {
            const {rows:[target]} = await client.query<{user_id:string}>(
              `select user_id from sbl_private.league_memberships where (league_id,public_id)=($1,$2)
               and status='active' and role in ('commissioner','manager') for share`,[league,action.member],
            );
            if (!target || !club) return {code:"invalid"};
            const availability = await claim(client,league,club,target.user_id);
            if (availability.assigned) return {code:"assigned"};
            if (availability.occupied) return {code:"occupied"};
            await this.assign(client,league,club,target.user_id,"commissioner");
            await audit(client,league,actor,"lobby.mandate.assigned",club,target.user_id);
            return ok;
          }
          case "leave":
          case "revokeMandate": {
            const predicate = action.type==="leave" ? "user_id=$2" : "club_id=$2";
            const { rows:[closed] } = await client.query<{club_id:string;user_id:string}>(
              `update sbl_private.club_assignments set valid_until=greatest(clock_timestamp(),valid_from+interval '1 microsecond')
               where league_id=$1 and ${predicate} and ${activeAtWrite} returning club_id,user_id`,
              [league,action.type==="leave" ? actor : club],
            );
            if (!closed) return {code:"invalid"};
            await audit(client,league,actor,action.type==="leave" ? "lobby.mandate.left" : "lobby.mandate.revoked",closed.club_id,closed.user_id);
            return ok;
          }
          case "ready": {
            const updated = await client.query(
              `update sbl_private.club_assignments set ready=$3 where (league_id,user_id)=($1,$2)
               and ${activeAtWrite}`,[league,actor,action.ready],
            );
            return updated.rowCount ? ok : {code:"forbidden"};
          }
          case "schedule": {
            if (!scheduleHours.some(hours=>hours===action.hours) || !Number.isFinite(action.start.getTime())) return {code:"invalid"};
            const updated = await client.query(
              `insert into sbl_private.league_lobby_settings(league_id,proposed_start,hours_per_day)
               select $1,$2,$3 where $2::timestamptz>clock_timestamp()
               on conflict(league_id) do update set proposed_start=excluded.proposed_start,hours_per_day=excluded.hours_per_day
               where (league_lobby_settings.proposed_start,league_lobby_settings.hours_per_day) is distinct from
                 (excluded.proposed_start,excluded.hours_per_day)`,[league,action.start,action.hours],
            );
            if (updated.rowCount) await client.query(
              `update sbl_private.club_assignments set ready=false where league_id=$1 and ready and ${activeAtWrite}`,[league],
            );
            if (!updated.rowCount && !(await client.query(
              "select 1 where $1::timestamptz>clock_timestamp()",[action.start],
            )).rowCount) return {code:"invalid"};
            return ok;
          }
        }
      });
    } catch (error) {
      // The exclusion constraints are the final arbiter, including writes from
      // any privileged client outside the lobby's league lock protocol.
      if (error && typeof error==="object" && "code" in error && error.code==="23P01") return {code:"occupied"};
      throw error;
    }
  }
}
