export type AuthConfig = {
  origin: string;
  issuer: string;
  publishableKey: string;
  databaseUrl: string;
  encryptionKey: Buffer;
  localJwtSecret?: Uint8Array;
  registration: boolean;
  secure: boolean;
};

function origin(value: string) {
  const url = new URL(value);
  if (!["http:","https:"].includes(url.protocol) || url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash) throw new Error("Expected an origin");
  return url.origin;
}

function isPublishable(value: string) {
  if (value.startsWith("sb_publishable_")) return true;
  try {
    const [,payload] = value.split(".");
    return JSON.parse(Buffer.from(payload,"base64url").toString()).role === "anon";
  } catch {
    return false;
  }
}

export function authConfig(env = process.env): AuthConfig | null {
  const mode = env.SBL_ONLINE_MODE;
  if (mode !== "local-test" && mode !== "approved-test" && mode !== "private") return null;
  try {
    const site = origin(env.SBL_ONLINE_ORIGIN ?? "");
    const provider = origin(env.SUPABASE_URL ?? "");
    const loopback = (url: string) => ["127.0.0.1","localhost","[::1]"].includes(new URL(url).hostname);
    if (mode === "local-test" ? !loopback(site) || !loopback(provider) :
      !site.startsWith("https://") || !provider.startsWith("https://")) return null;
    const publishableKey = env.SUPABASE_PUBLISHABLE_KEY ?? "";
    const databaseUrl = env.SBL_AUTH_DATABASE_URL ?? "";
    const key = env.SBL_AUTH_SESSION_KEY ?? "";
    const secret = env.SBL_AUTH_LOCAL_JWT_SECRET;
    if (!isPublishable(publishableKey) ||
      !/^postgres(?:ql)?:\/\//.test(databaseUrl) || !/^[0-9a-f]{64}$/i.test(key) ||
      (secret && (mode !== "local-test" || Buffer.byteLength(secret)<32))) return null;
    return {
      origin: site, issuer: `${provider}/auth/v1`, publishableKey, databaseUrl,
      encryptionKey: Buffer.from(key,"hex"), localJwtSecret: secret ? new TextEncoder().encode(secret) : undefined,
      registration: mode !== "private" && env.SBL_ONLINE_TEST_SIGNUP === "enabled",
      secure: site.startsWith("https://"),
    };
  } catch {
    return null;
  }
}
