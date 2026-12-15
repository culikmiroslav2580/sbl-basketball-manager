import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { load } from "../scripts/audit-league-season.mjs";

const { authConfig } = load("../src/server/auth/config.ts");
const { AuthProvider } = load("../src/server/auth/provider.ts");
const common = {
  SBL_ONLINE_ORIGIN:"https://accounts.example.test",
  SUPABASE_URL:"https://auth.example.test",
  SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",
  SBL_AUTH_DATABASE_URL:"postgresql://account@localhost/test",
  SBL_AUTH_SESSION_KEY:"a".repeat(64),
  SBL_ONLINE_TEST_SIGNUP:"enabled",
};

test("registration needs explicit test approval and production transport is HTTPS", () => {
  assert.equal(authConfig(common),null);
  const closed = authConfig({...common,SBL_ONLINE_MODE:"private"});
  assert.equal(closed.registration,false);
  assert.equal(closed.secure,true);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"approved-test"}).registration,true);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"approved-test",SBL_ONLINE_TEST_SIGNUP:""}).registration,false);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"local-test"}),null);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"private",SBL_ONLINE_ORIGIN:"http://accounts.example.test"}),null);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"private",SBL_AUTH_LOCAL_JWT_SECRET:"x".repeat(32)}),null);
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"private",SUPABASE_PUBLISHABLE_KEY:"sb_secret_wrong"}),null);
  const legacyKey = role => `test.${Buffer.from(JSON.stringify({role})).toString("base64url")}.test`;
  assert.equal(authConfig({...common,SBL_ONLINE_MODE:"private",SUPABASE_PUBLISHABLE_KEY:legacyKey("service_role")}),null);
  assert.ok(authConfig({...common,SBL_ONLINE_MODE:"private",SUPABASE_PUBLISHABLE_KEY:legacyKey("anon")}));

});

test("JWT verification enforces signature, issuer, audience, expiry, user and session", async t => {
  const {publicKey,privateKey} = await generateKeyPair("ES256",{extractable:true});
  const signer = await generateKeyPair("ES256");
  const server = createServer((_req,res)=>res.end(JSON.stringify({keys:[{...jwk,kid:"test-key",alg:"ES256",use:"sig"}]})));
  const jwk = await exportJWK(publicKey);
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>server.close());
  const issuer = `http://127.0.0.1:${server.address().port}/auth/v1`;
  const provider = new AuthProvider({issuer});
  const user = "00000000-0000-4000-8000-000000000001";
  const session = "00000000-0000-4000-8000-000000000002";
  const clock = Math.floor(Date.now()/1000);
  const token = (claims={},key=privateKey) => new SignJWT({
    iss:issuer,aud:"authenticated",exp:clock+60,sub:user,session_id:session,role:"authenticated",...claims,
  }).setProtectedHeader({alg:"ES256",kid:"test-key"}).sign(key);
  assert.deepEqual(await provider.identity(await token()),{userId:user,sessionId:session,expires:clock+60});
  assert.equal(await provider.identity(await token({},signer.privateKey)),null);
  for (const claims of [
    {iss:"https://another.example.test"},{aud:"anon"},{exp:clock-1},
    {sub:"forged-user"},{session_id:"forged-session"},{role:"service_role"},
  ]) assert.equal(await provider.identity(await token(claims)),null);
});
