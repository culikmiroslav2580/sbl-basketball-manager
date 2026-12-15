import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AuthConfig } from "./config";

export type Tokens = { access_token: string; refresh_token: string };
export type Identity = { userId: string; sessionId: string; expires: number };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function sessionTokens(value: unknown): Tokens | null {
  if (!value || typeof value !== "object") return null;
  const { access_token, refresh_token } = value as Partial<Tokens>;
  return typeof access_token === "string" && access_token.length < 8192 &&
    typeof refresh_token === "string" && refresh_token.length < 1024 && refresh_token
    ? {access_token,refresh_token} : null;
}

export class AuthProvider {
  private readonly keys;
  constructor(private readonly config: AuthConfig) {
    this.keys = createRemoteJWKSet(new URL(`${config.issuer}/.well-known/jwks.json`),{timeoutDuration:3000});
  }

  async identity(accessToken: string): Promise<Identity|null> {
    const options = {issuer:this.config.issuer,audience:"authenticated",
      requiredClaims:["sub","exp","session_id"],clockTolerance:0};
    try {
      const { payload } = this.config.localJwtSecret
        ? await jwtVerify(accessToken,this.config.localJwtSecret,{...options,algorithms:["HS256"]})
        : await jwtVerify(accessToken,this.keys,{...options,algorithms:["ES256","RS256","EdDSA"]});
      return payload.role === "authenticated" && payload.sub && uuid.test(payload.sub) &&
        typeof payload.session_id === "string" && uuid.test(payload.session_id) && typeof payload.exp === "number"
        ? {userId:payload.sub,sessionId:payload.session_id,expires:payload.exp} : null;
    } catch (error) {
      // Invalid credentials are anonymous. An unavailable JWKS endpoint must
      // fail closed without attempting a destructive refresh of the session.
      if (error instanceof Error && "code" in error &&
        ["ERR_JWT_EXPIRED","ERR_JWT_CLAIM_VALIDATION_FAILED","ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
         "ERR_JWS_INVALID","ERR_JWT_INVALID","ERR_JOSE_ALG_NOT_ALLOWED","ERR_JWKS_NO_MATCHING_KEY"].includes(String(error.code)))
        return null;
      throw error;
    }
  }

  async request(path: string, method: "POST" | "PUT", body?: object, token?: string) {
    const headers: Record<string,string> = {apikey:this.config.publishableKey,"Content-Type":"application/json"};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${this.config.issuer}${path}`,{
      method,headers,body:body ? JSON.stringify(body) : undefined,
      cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000),
    });
    if (response.status >= 500) throw new Error("Auth provider unavailable");
    return response;
  }

  async exchange(path: string, body: object) {
    const response = await this.request(path,"POST",body);
    return response.ok ? sessionTokens(await response.json()) : null;
  }
}
