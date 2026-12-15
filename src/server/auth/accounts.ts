import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { postgresTransaction } from "../commands/postgres-transaction";
import { authConfig, type AuthConfig } from "./config";
import { AuthProvider, sessionTokens, type Identity, type Tokens } from "./provider";

export type Purpose = "account" | "recovery";
export type Profile = { id: string; nickname: string; created_at: Date };
type Sealed = Tokens & Identity;
type Session = { user_id: string; purpose: Purpose; tokens: Buffer };
const lifetime = {account:7*86400,recovery:15*60};
const digest = (cookie: string) => /^[\w-]{43}$/.test(cookie) ? createHash("sha256").update(cookie).digest() : null;

export class OnlineAccounts {
  readonly provider: AuthProvider;
  private readonly pool: Pool;
  private readonly rateKey: Buffer;
  constructor(readonly config: AuthConfig) {
    this.provider = new AuthProvider(config);
    this.rateKey = createHmac("sha256",config.encryptionKey).update("sbl/auth-rate/v1").digest();
    this.pool = new Pool({connectionString:config.databaseUrl,max:8,
      connectionTimeoutMillis:3000,statement_timeout:8000});
    this.pool.on("error", () => { /* An idle connection is discarded by pg. */ });
  }

  cookie(purpose: Purpose = "account") {
    return {name:this.config.secure ? "__Host-sbl-account" : "sbl-account-local",
      options:{httpOnly:true,secure:this.config.secure,sameSite:"lax" as const,path:"/",maxAge:lifetime[purpose]}};
  }

  private encrypt(tokens: Sealed, key: Buffer, purpose: Purpose) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm",this.config.encryptionKey,nonce);
    cipher.setAAD(Buffer.concat([key,Buffer.from(purpose)]));
    const data = Buffer.concat([cipher.update(JSON.stringify(tokens)),cipher.final()]);
    return Buffer.concat([nonce,cipher.getAuthTag(),data]);
  }

  private decrypt(data: Buffer, key: Buffer, purpose: Purpose): Sealed | null {
    try {
      const cipher = createDecipheriv("aes-256-gcm",this.config.encryptionKey,data.subarray(0,12));
      cipher.setAAD(Buffer.concat([key,Buffer.from(purpose)]));
      cipher.setAuthTag(data.subarray(12,28));
      const value = JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString());
      return sessionTokens(value) && typeof value.userId === "string" && typeof value.sessionId === "string" &&
        typeof value.expires === "number" ? value : null;
    } catch {
      return null;
    }
  }

  private async profile(identity: Identity, client: Pick<Pool,"query"> = this.pool) {
    const {rows:[profile]} = await client.query<Profile>(
      "select * from sbl_private.active_online_account($1,$2)",[identity.userId,identity.sessionId],
    );
    return profile ?? null;
  }

  async create(tokens: Tokens, purpose: Purpose) {
    const identity = await this.provider.identity(tokens.access_token);
    if (!identity || !await this.profile(identity)) return null;
    const cookie = randomBytes(32).toString("base64url");
    const key = digest(cookie)!;
    await this.pool.query(
      `insert into sbl_private.online_sessions(cookie_digest,user_id,purpose,tokens,expires_at)
       values ($1,$2,$3,$4,statement_timestamp()+make_interval(secs=>$5))`,
      [key,identity.userId,purpose,this.encrypt({...tokens,...identity},key,purpose),lifetime[purpose]],
    );
    return cookie;
  }

  async authenticated(cookie: string | undefined, purpose: "account"): Promise<Profile|null>;
  async authenticated(cookie: string | undefined, purpose: "recovery"): Promise<{profile:Profile;accessToken:string}|null>;
  async authenticated(cookie: string | undefined, purpose: Purpose) {
    const key = cookie ? digest(cookie) : null;
    if (!key) return null;
    const select = `select user_id,purpose,tokens from sbl_private.online_sessions
       where cookie_digest=$1 and expires_at>statement_timestamp() and purpose=$2`;
    const {rows:[row]} = await this.pool.query<Session>(select,[key,purpose]);
    if (!row) return null;
    let tokens = this.decrypt(row.tokens,key,row.purpose);
    if (!tokens || tokens.userId!==row.user_id) return null;
    if (tokens.expires <= Math.floor(Date.now()/1000)+15) {
      tokens = await postgresTransaction(this.pool,async client => {
        const {rows:[locked]} = await client.query<Session>(`${select} for update`,[key,purpose]);
        const current = locked && this.decrypt(locked.tokens,key,locked.purpose);
        if (!current || current.userId!==locked.user_id || !await this.profile(current,client)) return null;
        if (current.expires > Math.floor(Date.now()/1000)+15) return current;
        const renewed = await this.provider.exchange("/token?grant_type=refresh_token",{refresh_token:current.refresh_token});
        const identity = renewed && await this.provider.identity(renewed.access_token);
        if (!renewed || !identity || identity.userId!==current.userId || identity.sessionId!==current.sessionId) return null;
        const updated = {...renewed,...identity};
        await client.query("update sbl_private.online_sessions set tokens=$2 where cookie_digest=$1",[key,this.encrypt(updated,key,purpose)]);
        return updated;
      });
    }
    const identity = tokens && await this.provider.identity(tokens.access_token);
    if (!tokens || !identity || identity.userId!==row.user_id || identity.sessionId!==tokens.sessionId) return null;
    const profile = await this.profile(identity);
    if (!profile) return null;
    return purpose === "account" ? profile : {profile,accessToken:tokens.access_token};
  }

  async close(cookie: string | undefined) {
    const key = cookie ? digest(cookie) : null;
    if (!key) return;
    const {rows:[row]} = await this.pool.query<{tokens:Buffer;purpose:Purpose}>(
      "delete from sbl_private.online_sessions where cookie_digest=$1 returning tokens,purpose",[key],
    );
    const tokens = row && this.decrypt(row.tokens,key,row.purpose);
    if (tokens) await this.provider.request("/logout?scope=local","POST",undefined,tokens.access_token).catch(()=>{});
  }

  async reset(cookie: string | undefined, password: string) {
    const recovery = await this.authenticated(cookie,"recovery");
    if (!recovery || !cookie) return false;
    const consumed = await this.pool.query(
      "delete from sbl_private.online_sessions where cookie_digest=$1 and purpose='recovery' and expires_at>statement_timestamp()",
      [digest(cookie)],
    );
    if (!consumed.rowCount) return false;
    const response = await this.provider.request("/user","PUT",{password},recovery.accessToken);
    if (!response.ok) return false;
    await this.pool.query("delete from sbl_private.online_sessions where user_id=$1",[recovery.profile.id]);
    await this.provider.request("/logout?scope=global","POST",undefined,recovery.accessToken).catch(()=>{});
    return true;
  }

  async rateLimit(action: string, subject?: string) {
    // Shared across app workers. Always consume the global bucket first so
    // unbounded identifiers cannot create an unbounded number of rows.
    const consume = async (label: string, max: number) => {
      const key = createHmac("sha256",this.rateKey).update(label).digest();
      const {rows:[row]} = await this.pool.query<{hits:number}>(
        `insert into sbl_private.online_auth_limits(subject,window_no,hits)
         values($1,(extract(epoch from statement_timestamp())::bigint / 600),1)
         on conflict(subject,window_no) do update set hits=case when online_auth_limits.hits<$2+1
           then online_auth_limits.hits+1 else online_auth_limits.hits end returning hits`,[key,max],
      );
      return row.hits<=max;
    };
    return await consume(action,240) && (!subject || await consume(JSON.stringify([action,subject]),8));
  }
}

let accounts: OnlineAccounts | undefined;
export function onlineAccounts() {
  const config = authConfig();
  if (!config) return null;
  return accounts ??= new OnlineAccounts(config);
}
