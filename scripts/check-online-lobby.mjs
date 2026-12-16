import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import test from "node:test";
import pg from "pg";
import { SignJWT } from "jose";
import { load } from "./audit-league-season.mjs";

const { chromium } = await import(process.env.SBL_PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.SBL_PLAYWRIGHT_MODULE).href : "playwright");
const { LeagueScheduler } = load("../src/server/scheduling/league-scheduler.ts");
const { CommandService } = load("../src/server/commands/command-service.ts");
const { PostgresCommandStore } = load("../src/server/commands/postgres-command-store.ts");
const { ReadScope } = load("../src/server/read-models/read-scope.ts");
const { ClubReads } = load("../src/server/read-models/club-reads.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const app = process.env.SBL_AUTH_TEST_APP;
const auth = process.env.SUPABASE_URL;
assert.ok(process.env.SBL_TEST_DB_CONTAINER?.startsWith("sbl-auth-"));
for (const url of [app,auth,process.env.SBL_AUTH_TEST_DB,process.env.SBL_LOBBY_TEST_READER,process.env.SBL_LOBBY_TEST_WORKER]) {
  assert.equal(new URL(url).hostname,"127.0.0.1");
}

test("Authenticated lobby, competitive assignments and private finances", {timeout:140_000}, async t => {
  const db = new pg.Pool({connectionString:process.env.SBL_AUTH_TEST_DB});
  const reader = new pg.Pool({connectionString:process.env.SBL_LOBBY_TEST_READER});
  const schedulerPool = new pg.Pool({connectionString:process.env.SBL_LOBBY_TEST_SCHEDULER});
  const worker = new pg.Pool({connectionString:process.env.SBL_LOBBY_TEST_WORKER});
  const lobbyCredentials = new pg.Pool({connectionString:process.env.SBL_LOBBY_DATABASE_URL});
  const browser = await chromium.launch({executablePath:process.env.SBL_CHROMIUM || undefined});
  t.after(()=>Promise.all([db.end(),reader.end(),worker.end(),schedulerPool.end(),lobbyCredentials.end(),browser.close()]));
  const errors = [];
  const secret = new TextEncoder().encode(process.env.SBL_AUTH_LOCAL_JWT_SECRET);
  const adminJwt = await new SignJWT({role:"service_role"}).setProtectedHeader({alg:"HS256"}).setExpirationTime("5m").sign(secret);
  const password = "Local-Test-Manager-2028!";
  async function account(name, width=1440) {
    const email = `lobby-${randomUUID()}@example.invalid`;
    const create = await fetch(auth+"/auth/v1/admin/users",{
      method:"POST",headers:{authorization:`Bearer ${adminJwt}`,"content-type":"application/json"},
      body:JSON.stringify({email,password,email_confirm:true,user_metadata:{nickname:name}}),
    });
    assert.ok(create.ok,`GoTrue admin fixture failed with ${create.status}`);
    const {id} = await create.json();
    const context = await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600});
    const page = await context.newPage();
    page.on("pageerror",error=>errors.push(error.message));
    return {name,email,id,context,page};
  }
  async function login(user, invite) {
    await user.page.goto(app+(invite ?? "/online/prihlasenie"));
    await user.page.getByLabel("E-mail").fill(user.email);
    await user.page.getByLabel("Heslo",{exact:true}).fill(password);
    await user.page.getByRole("button",{name:invite ? "Prihlásiť sa k pozvánke" : "Prihlásiť sa",exact:true}).click();
    await user.page.waitForURL(invite ? url=>url.pathname===invite && url.searchParams.get("stav")==="signedIn" : "**/online/profil?stav=signedIn");
  }
  async function post(user, form, origin=app) {
    const response = await user.context.request.post(app+"/online/ligy/formular",{
      headers:{origin},form,maxRedirects:0,
    });
    const location = response.headers().location;
    return {status:response.status(),code:location ? new URL(location).searchParams.get("stav") : undefined,response};
  }
  async function league(user,name) {
    await user.page.goto(app+"/online/ligy/nova");
    await user.page.getByLabel("Názov ligy").fill(name);
    const requestId = await user.page.locator('input[name="ziadost"]').inputValue();
    await user.page.getByRole("button",{name:"Vytvoriť ligu",exact:true}).click();
    await user.page.waitForURL(/\/online\/ligy\/[a-f0-9-]+\?stav=ok$/);
    await user.page.getByRole("heading",{level:1,name}).waitFor();
    assert.equal(await user.page.locator("[data-lobby-club]").count(),11);
    assert.equal(await user.page.locator("[data-club-logo-frame]").count(),11);
    const ref = new URL(user.page.url()).pathname.split("/").at(-1);
    const replay = await post(user,{operacia:"create",nazov:name,ziadost:requestId});
    assert.equal(new URL(replay.response.headers().location).pathname,`/online/ligy/${ref}`);
    assert.equal((await post(user,{operacia:"create",nazov:name+" zmenená",ziadost:requestId})).code,"conflict");
    return ref;
  }
  async function invite(owner,ref) {
    const result = await post(owner,{operacia:"invite",liga:ref,hodiny:"24"});
    const created = await result.response.json();
    assert.equal(created.code,"ok");
    return created.path;
  }
  const choose = (user,liga,klub)=>post(user,{operacia:"choose",liga,klub});
  const owner = await account("Komisár basketbalu");
  const second = await account("Manažér akadémie",375);
  const third = await account("Manažér obrany");
  await login(owner);
  await login(third);
  const firstRef = await league(owner,"Súkromný pohár");
  const secondRef = await league(owner,"Nezávislá liga");
  assert.notEqual(firstRef,secondRef);
  await owner.page.goto(app+"/online/ligy");
  await owner.page.getByText("Súkromný pohár",{exact:true}).waitFor();
  await owner.page.getByText("Nezávislá liga",{exact:true}).waitFor();

  const {rows:clubRows} = await db.query(
    `select l.id as league_id,l.public_id as league_ref,c.id,c.public_id as ref,c.template_id,c.name
     from sbl_private.leagues l join sbl_private.league_clubs c on c.league_id=l.id
     where l.public_id=any($1::uuid[]) order by c.template_id`,[[firstRef,secondRef]],
  );
  const firstClub = clubRows.find(r=>r.league_ref===firstRef);
  const sameOther = clubRows.find(r=>r.league_ref===secondRef && r.template_id===firstClub.template_id);
  const free = clubRows.find(r=>r.league_ref===firstRef && r.id!==firstClub.id);
  assert.notEqual(firstClub.ref,sameOther.ref);
  const funding = await db.query(
    `select count(*)::int as count from sbl_private.club_balances b join sbl_private.club_command_states s
       on (s.league_id,s.club_id)=(b.league_id,b.club_id)
     where b.league_id=any($1::uuid[]) and b.cash_minor=75000000 and s.state->'contracts'='[]'::jsonb`,
    [[firstClub.league_id,sameOther.league_id]],
  );
  assert.equal(funding.rows[0].count,22);
  await assert.rejects(()=>lobbyCredentials.query("select * from sbl_private.club_balances"),{code:"42501"});
  assert.equal((await post(owner,{operacia:"leave",liga:firstRef},"https://example.invalid")).status,403);
  const strangerView = await third.context.request.get(`${app}/online/ligy/${firstRef}`);
  const strangerHtml = await strangerView.text();
  assert.ok(strangerHtml.includes("dostupné členom") && !strangerHtml.includes("Súkromný pohár"));
  assert.equal((await (await post(third,{operacia:"invite",liga:firstRef,hodiny:"24"})).response.json()).code,"forbidden");
  assert.equal((await choose(third,firstRef,firstClub.ref)).code,"forbidden");
  const leagues = [firstClub.league_id,sameOther.league_id];
  assert.equal((await db.query("select 1 from sbl_private.club_assignments where league_id=any($1::uuid[])",[leagues])).rowCount,0);
  assert.equal((await db.query("select 1 from sbl_private.league_ai_clubs where league_id=any($1::uuid[])",[leagues])).rowCount,0);

  await owner.page.goto(`${app}/online/ligy/${firstRef}`);
  await owner.page.getByRole("button",{name:"Vytvoriť pozvánku",exact:true}).click();
  const url = owner.page.getByLabel("Pozývací odkaz");
  await url.waitFor();
  const path = new URL(await url.inputValue()).pathname;
  const tokenOf = path=>path.split("/").at(-1);
  await login(second,path);
  await second.page.getByRole("button",{name:"Prijať pozvánku"}).waitFor();
  assert.ok(await second.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"invitation mobile overflow");
  assert.equal((await post(second,{operacia:"accept",token:tokenOf(path),klub:firstClub.ref})).code,"invalid");
  const acceptResults = await Promise.all([
    post(second,{operacia:"accept",token:tokenOf(path)}),
    post(third,{operacia:"accept",token:tokenOf(path)}),
  ]);
  assert.deepEqual(acceptResults.map(r=>r.code).sort(),["expired","ok"]);
  const manager = acceptResults[0].code==="ok" ? second : third;
  const outsider = manager===second ? third : second;
  assert.equal((await db.query("select 1 from sbl_private.club_assignments where league_id=$1",[firstClub.league_id])).rowCount,0);
  assert.equal((await choose(manager,firstRef,sameOther.ref)).code,"invalid");

  const reads = new ClubReads(new ReadScope(reader,async actor=>actor,randomBytes(32)));
  assert.equal(await reads.finances(owner.id,firstRef,firstClub.ref),null);
  const picks = await Promise.all([choose(owner,firstRef,firstClub.ref),choose(manager,firstRef,firstClub.ref)]);
  assert.deepEqual(picks.map(r=>r.code).sort(),["occupied","ok"]);
  const winner = picks[0].code==="ok" ? owner : manager;
  const loser = winner===owner ? manager : owner;
  assert.equal((await reads.finances(winner.id,firstRef,firstClub.ref)).cashMinor,"75000000");
  assert.equal(await reads.finances(loser.id,firstRef,firstClub.ref),null);
  assert.equal(await reads.lineup(loser.id,firstRef,firstClub.ref),null);
  assert.equal(await reads.scouting(loser.id,firstRef,firstClub.ref),null);
  assert.equal((await choose(loser,firstRef,free.ref)).code,"ok");
  assert.equal((await choose(winner,firstRef,free.ref)).code,"occupied");
  assert.equal((await reads.finances(winner.id,firstRef,firstClub.ref)).cashMinor,"75000000");

  await winner.page.goto(`${app}/online/ligy/${firstRef}`);
  await winner.page.getByRole("button",{name:"Som pripravený"}).click();
  await winner.page.getByRole("button",{name:"Zrušiť pripravenosť"}).waitFor();
  assert.equal((await post(owner,{operacia:"revokeMandate",liga:firstRef,klub:free.ref})).code,"ok");
  assert.equal(await reads.finances(loser.id,firstRef,free.ref),null);
  await winner.page.reload();
  await winner.page.getByLabel("Voľný klub").selectOption(free.ref);
  await winner.page.getByRole("button",{name:"Zmeniť klub"}).click();
  await winner.page.getByRole("button",{name:"Som pripravený"}).waitFor();
  assert.equal(await reads.finances(winner.id,firstRef,firstClub.ref),null);
  assert.equal((await reads.finances(winner.id,firstRef,free.ref)).cashMinor,"75000000");
  assert.equal((await choose(loser,firstRef,firstClub.ref)).code,"ok");
  assert.equal((await post(loser,{operacia:"leave",liga:firstRef})).code,"ok");
  assert.equal(await reads.finances(loser.id,firstRef,firstClub.ref),null);

  const expires = await invite(owner,firstRef);
  const digest = token=>createHash("sha256").update(token).digest();
  await db.query("update sbl_private.league_invites set expires_at=clock_timestamp()-interval '1 second' where token_digest=$1",[digest(tokenOf(expires))]);
  assert.equal((await post(outsider,{operacia:"accept",token:tokenOf(expires)})).code,"expired");
  const cancelled = await invite(owner,firstRef);
  const {rows:[cancelledRow]} = await db.query("select public_id from sbl_private.league_invites where token_digest=$1",[digest(tokenOf(cancelled))]);
  assert.equal((await post(owner,{operacia:"revokeInvite",liga:firstRef,pozvanka:cancelledRow.public_id})).code,"ok");
  assert.equal((await post(outsider,{operacia:"accept",token:tokenOf(cancelled)})).code,"expired");
  const future = new Date(Date.now()+86400*1000).toISOString().slice(0,16);
  assert.equal((await post(owner,{operacia:"schedule",liga:firstRef,termin:future,hodiny:"12"})).code,"ok");

  assert.equal(await reads.finances(winner.id,secondRef,sameOther.ref),null);
  if (winner!==owner) {
    const another = await invite(owner,secondRef);
    assert.equal((await post(winner,{operacia:"accept",token:tokenOf(another)})).code,"ok");
  }
  assert.equal((await choose(winner,secondRef,sameOther.ref)).code,"ok");
  const output = process.env.SBL_AUTH_TEST_OUTPUT;
  if (output) {
    await mkdir(output,{recursive:true});
    await owner.page.goto(`${app}/online/ligy/${firstRef}`);
    await owner.page.getByRole("heading",{level:1,name:"Súkromný pohár"}).waitFor();
    await owner.page.screenshot({path:output+"/lobby-desktop.png",fullPage:true});
    await manager.page.setViewportSize({width:375,height:812});
    await manager.page.goto(`${app}/online/ligy/${firstRef}`);
    await manager.page.getByRole("heading",{level:1,name:"Súkromný pohár"}).waitFor();
    assert.ok(await manager.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"lobby mobile overflow");
    await manager.page.screenshot({path:output+"/lobby-mobile.png"});
  }

  const commands = new CommandService(new PostgresCommandStore(worker),async user=>user);
  const player = [...playerCatalog].sort((a,b)=>a.marketValueEUR-b.marketValueEUR)[0];
  const signed = await commands.execute(winner.id,{leagueId:sameOther.league_id,clubId:sameOther.id},{
    version:1,requestId:randomUUID(),expectedRevision:0,expectedCalendarRevision:0,command:{type:"signPlayer",playerId:player.id},
  });
  assert.equal(signed.ok,true);
  assert.ok(Number((await reads.finances(winner.id,secondRef,sameOther.ref)).cashMinor)<75000000);
  assert.equal((await reads.finances(winner.id,firstRef,free.ref)).cashMinor,"75000000");

  // Start the calendar through the existing scheduler without processing a day.
  const scheduler = new LeagueScheduler(schedulerPool);
  assert.ok(await scheduler.start(firstClub.league_id,0));
  const ai = await db.query("select club_id from sbl_private.league_ai_clubs where league_id=$1",[firstClub.league_id]);
  assert.equal(ai.rowCount,10);
  assert.ok(ai.rows.every(row=>row.club_id!==free.id));
  assert.equal((await choose(winner,firstRef,firstClub.ref)).code,"started");
  const transitions = await db.query("select action from sbl_private.audit_events where league_id=$1",[firstClub.league_id]);
  for (const action of ["lobby.invite.accepted","lobby.invite.revoked","lobby.mandate.revoked","lobby.mandate.left","lobby.mandate.assigned"]) {
    assert.ok(transitions.rows.some(row=>row.action===action));
  }
  assert.deepEqual(errors,[]);
  t.diagnostic("Two leagues, 22 funded clubs, concurrent invitations, revocation, independent signing and desktop/mobile UI verified.");
});
