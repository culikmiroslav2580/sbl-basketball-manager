import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

const standalone = process.argv[2] === "postgrest";
const port = standalone ? Number(process.env.SBL_TEST_API_PORT) : 54321;
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const base = `http://127.0.0.1:${port}${standalone ? "" : "/rest/v1"}`;
const gatewayHeaders = {};
if (!standalone) {
  const cli = process.env.SBL_SUPABASE_CLI ?? "supabase";
  const status = execFileSync(cli, ["status", "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const { ANON_KEY: key } = JSON.parse(status);
  assert.ok(typeof key === "string" && key.length > 0, "local anonymous API key missing");
  gatewayHeaders.apikey = key;
  gatewayHeaders.authorization = `Bearer ${key}`;
}

async function request(path, headers = {}, method = "GET", body) {
  return fetch(`${base}/${path}`, {
    method,
    headers: { ...gatewayHeaders, ...headers },
    body,
    signal: AbortSignal.timeout(10_000),
  });
}

const summaryHeaders = { "Accept-Profile": "sbl_api" };
let summary;
for (let attempt = 0; attempt < 30; attempt++) {
  summary = await request("league_summaries", summaryHeaders).catch(() => undefined);
  if (summary?.ok) break;
  await sleep(250);
}
assert.equal(summary?.status, 200);
const rows = await summary.json();
assert.ok(Array.isArray(rows));
if (standalone) {
  assert.deepEqual(rows.map(row => row.title), ["Public league"]);
  const secret = process.env.SBL_TEST_JWT_SECRET;
  assert.ok(secret?.length >= 32, "disposable JWT signer missing");
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  function signedManager(user) {
    const subject = `00000000-0000-4000-8000-${String(user).padStart(12, "0")}`;
    const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
      role: "authenticated", sub: subject, exp: Math.floor(Date.now() / 1000) + 60,
    })}`;
    const signature = createHmac("sha256", secret).update(content).digest("base64url");
    return { ...summaryHeaders, authorization: `Bearer ${content}.${signature}` };
  }
  for (const [user, league] of [[1, 21], [3, 22]]) {
    const finances = await request("club_finances", signedManager(user));
    assert.equal(finances.status, 200);
    const visible = await finances.json();
    assert.equal(visible.length, 1);
    assert.ok(visible[0].league_id.endsWith(String(league)));
  }
}
const unexposed = await request("catalog_ratings", { "Accept-Profile": "sbl_private" });
assert.equal(unexposed.status, 406);
assert.equal((await unexposed.json()).code, "PGRST106");
const denied = await request("club_finances", summaryHeaders);
assert.ok([401, 403].includes(denied.status));
assert.equal((await denied.json()).code, "42501");
const write = await request("league_summaries", {
  "Content-Profile": "sbl_api",
  "Content-Type": "application/json",
}, "POST", "{}");
assert.ok([401, 403].includes(write.status));
assert.equal((await write.json()).code, "42501");
console.log(`PASS ${standalone ? "standalone" : "Supabase"} PostgREST allowlist and SQL grants`);
