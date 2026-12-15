import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import pg from "pg";

const { chromium } = await import(process.env.SBL_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright");
const app = process.env.SBL_AUTH_TEST_APP;
const mail = process.env.SBL_AUTH_TEST_MAIL;
const auth = process.env.SUPABASE_URL;
assert.ok(process.env.SBL_TEST_DB_CONTAINER?.startsWith("sbl-auth-"));
for (const url of [app,mail,auth,process.env.SBL_AUTH_TEST_DB]) assert.equal(new URL(url).hostname,"127.0.0.1");

test("GoTrue and browser account lifecycle", {timeout:140_000}, async t => {
  const db = new pg.Pool({connectionString:process.env.SBL_AUTH_TEST_DB});
  const browser = await chromium.launch({executablePath:process.env.SBL_CHROMIUM || undefined});
  t.after(()=>db.end());
  t.after(()=>browser.close());
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  const desktop = await context.newPage();
  const mobile = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors = [];
  for (const page of [desktop,mobile]) page.on("pageerror",error=>errors.push(error.message));
  const nonce = randomUUID();
  const email = `academy-${nonce}@example.invalid`;
  const name = "Manažér akadémie";
  const first = "Sbl-before-2037!";
  const second = "Sbl-after-2037!";
  const screenshots = process.env.SBL_AUTH_TEST_OUTPUT;
  if (screenshots) await mkdir(screenshots,{recursive:true});

  async function fit(page,path,title,ready) {
    await page.goto(app+path);
    await page.getByRole("heading",{level:1,name:title}).waitFor();
    if (ready) await page.getByRole("button",{name:ready}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`horizontal overflow at ${path}`);
  }
  async function emailLink(path) {
    const seen = new Set();
    for (let i=0;i<60;i++) {
      const listing = await fetch(mail+"/api/v1/messages").then(r=>r.json()).catch(()=>null);
      for (const message of listing?.messages ?? []) {
        if (!message.To.some(to=>to.Address===email)) continue;
        const body = await fetch(mail+"/api/v1/message/"+message.ID).then(r=>r.json());
        const raw = body.HTML.match(/href=["']([^"']+)["']/i)?.[1];
        if (!raw) {
          seen.add("no linked URL");
          continue;
        }
        const url = new URL(raw,app);
        if (url.origin===app && url.pathname===path && url.searchParams.has("kod")) return url.href;
        seen.add(`${url.origin}${url.pathname}`);
      }
      await sleep(250);
    }
    assert.fail(`Expected a mailed link to ${path}. Observed link paths: ${[...seen].join(", ")}`);
  }
  async function status(page,text) {
    try { await page.getByText(text,{exact:false}).waitFor({timeout:8000}); }
    catch {
      const url = new URL(page.url());
      const state = url.searchParams.get("stav");
      assert.fail(`Expected "${text}" at ${url.pathname}, received status ${state ?? "none"}`);
    }
  }
  async function login(password) {
    await desktop.goto(app+"/online/prihlasenie?next=https://example.invalid");
    await desktop.getByLabel("E-mail").fill(email);
    await desktop.getByLabel("Heslo",{exact:true}).fill(password);
    await desktop.getByRole("button",{name:"Prihlásiť sa"}).click();
  }
  const forge = await context.request.post(app+"/online/formular",{
    headers:{origin:"https://example.invalid"},form:{operacia:"logout"},
  });
  assert.equal(forge.status(),403);
  const oversized = await context.request.post(app+"/online/formular",{
    headers:{origin:app,"content-type":"application/x-www-form-urlencoded"},data:"email="+"a".repeat(8192),
  });
  assert.equal(oversized.status(),400);
  await fit(desktop,"/online","Online účet");
  await fit(mobile,"/online","Online účet");
  await fit(mobile,"/online/prihlasenie","Prihlásenie","Prihlásiť sa");
  await fit(mobile,"/online/registracia","Vytvorenie účtu","Vytvoriť účet");
  if (screenshots) await mobile.screenshot({path:screenshots+"/registracia-mobile.png"});
  await fit(mobile,"/online/obnova-hesla","Obnova hesla","Poslať odkaz");
  await fit(mobile,"/online/profil?aktor=00000000-0000-4000-8000-000000000001","Manažérsky profil");
  await status(mobile,"Na otvorenie profilu sa prihlás.");

  await fit(desktop,"/online/registracia","Vytvorenie účtu");
  await desktop.getByLabel("Prezývka").fill(name);
  await desktop.getByLabel("E-mail").fill(email);
  await desktop.getByLabel("Heslo (aspoň 12 znakov)").fill(first);
  await desktop.getByRole("button",{name:"Vytvoriť účet"}).click();
  await status(desktop,"príde ti e-mail s odkazom na overenie");
  const {rows:[owner]} = await db.query("select id,email_confirmed_at from auth.users where email=$1",[email]);
  assert.ok(owner);
  assert.equal(owner.email_confirmed_at,null);
  assert.equal((await db.query("select user_id from sbl_api.profiles where user_id=$1",[owner.id])).rowCount,0);
  await login(first);
  await status(desktop,"Prihlásenie sa nepodarilo");

  await desktop.goto(await emailLink("/online/registracia"));
  await desktop.getByRole("button",{name:"Overiť e-mail"}).click();
  await status(desktop,"E-mail bol overený.");
  assert.equal((await db.query("select display_name from sbl_api.profiles where user_id=$1",[owner.id])).rows[0].display_name,name);
  assert.equal((await context.cookies()).find(c=>c.name==="sbl-account-local"),undefined);

  await login(first);
  await status(desktop,name);
  assert.equal(new URL(desktop.url()).pathname,"/online/profil");
  assert.ok(await desktop.locator("time[datetime]").getAttribute("datetime"));
  if (screenshots) await desktop.screenshot({path:screenshots+"/profil-desktop.png"});
  await desktop.setViewportSize({width:375,height:812});
  assert.ok(await desktop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"profile mobile overflow");
  if (screenshots) await desktop.screenshot({path:screenshots+"/profil-mobile.png"});
  await desktop.setViewportSize({width:1440,height:900});
  const cookie = (await context.cookies()).find(c=>c.name==="sbl-account-local");
  assert.match(cookie.value,/^[\w-]{43}$/);
  assert.equal(cookie.httpOnly,true);
  assert.equal(cookie.sameSite,"Lax");
  assert.equal(cookie.path,"/");
  await desktop.evaluate(()=>localStorage.setItem("sbl-test-offline-career","retained"));
  const profileResponse = await context.request.get(app+"/online/profil");
  assert.match(profileResponse.headers()["cache-control"],/no-store/);
  assert.equal(profileResponse.headers()["referrer-policy"],"strict-origin");
  const encrypted = async () => (await db.query("select tokens from sbl_private.online_sessions where user_id=$1",[owner.id])).rows[0].tokens;
  const before = await encrypted();
  const providerLogin = await fetch(auth+"/auth/v1/token?grant_type=password",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password:first}),
  });
  assert.ok(providerLogin.ok);
  const providerSession = await providerLogin.json();
  const jwtHeader = {authorization:`Bearer ${providerSession.access_token}`,"accept-profile":"sbl_api"};
  const ownProfile = await fetch(auth+"/rest/v1/profiles",{headers:jwtHeader});
  assert.equal(ownProfile.status,200);
  assert.deepEqual((await ownProfile.json()).map(row=>row.display_name),[name]);
  const legacy = await fetch(auth+"/rest/v1/league_summaries",{headers:jwtHeader});
  assert.equal(legacy.status,403);

  // The actual GoTrue fixture uses a 35-second access JWT. Simultaneous reads
  // after expiry must rotate once and keep the original browser session.
  await sleep(36_000);
  const renewed = await Promise.all([context.request.get(app+"/online/profil"),context.request.get(app+"/online/profil")]);
  for (const response of renewed) assert.match(await response.text(),/Manažér akadémie/);
  assert.notDeepEqual(await encrypted(),before);

  await desktop.getByRole("button",{name:"Odhlásiť sa"}).click();
  await status(desktop,"Odhlásenie prebehlo úspešne.");
  assert.equal(await desktop.evaluate(()=>localStorage.getItem("sbl-test-offline-career")),"retained");
  await context.addCookies([cookie]);
  await fit(desktop,"/online/profil","Manažérsky profil");
  await status(desktop,"Na otvorenie profilu sa prihlás.");
  await context.clearCookies();

  await login(first);
  await status(desktop,name);
  await db.query("update auth.sessions set not_after=clock_timestamp()-interval '1 second' where user_id=$1",[owner.id]);
  await desktop.reload();
  await status(desktop,"Na otvorenie profilu sa prihlás.");
  await context.clearCookies();

  await fit(desktop,"/online/obnova-hesla","Obnova hesla");
  await desktop.getByLabel("E-mail").fill(email);
  await desktop.getByRole("button",{name:"Poslať odkaz"}).click();
  await status(desktop,"dostaneš odkaz na obnovu hesla");
  const recoveryLink = await emailLink("/online/obnova-hesla");
  await desktop.goto(recoveryLink);
  await desktop.getByRole("button",{name:"Pokračovať v obnove"}).click();
  await desktop.getByLabel("Nové heslo (aspoň 12 znakov)").fill(second);
  await desktop.getByLabel("Potvrdenie hesla").fill(second);
  assert.match(await (await context.request.get(app+"/online/profil")).text(),/Na otvorenie profilu sa prihlás/);
  const repeatEmail = await context.request.post(app+"/online/formular",{
    headers:{origin:app},form:{operacia:"verifyRecovery",kod:new URL(recoveryLink).searchParams.get("kod")},maxRedirects:0,
  });
  assert.match(repeatEmail.headers().location,/stav=expired/);
  await desktop.getByRole("button",{name:"Zmeniť heslo"}).click();
  await status(desktop,"Heslo bolo zmenené.");
  await login(first);
  await status(desktop,"Prihlásenie sa nepodarilo");
  await login(second);
  await status(desktop,name);
  assert.deepEqual(errors,[]);
  t.diagnostic("Desktop 1440 px, mobile 375 px. Verified email, expiry/rotation, upstream revocation, logout and single-use recovery.");
});
