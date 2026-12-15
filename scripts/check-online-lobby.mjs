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
  const worker = new pg.Pool({connectionString:process.env.SBL_LOBBY_TEST_WORKER});
  const lobbyCredentials = new pg.Pool({connectionString:process.env.SBL_LOBBY_DATABASE_URL});
  const browser = await chromium.launch({executablePath:process.env.SBL_CHROMIUM || undefined});
  t.after(()=>Promise.all([db.end(),reader.end(),worker.end(),lobbyCredentials.end(),browser.close()]));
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
  async function invite(owner,ref,club="") {
    const result = await post(owner,{operacia:"invite",liga:ref,klub:club,hodiny:"24"});
    const created = await result.response.json();
    assert.equal(created.code,"ok");
    return created.path;
  }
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
  assert.equal((await post(third,{operacia:"invite",liga:firstRef,klub:firstClub.ref,hodiny:"24"})).status,200);
  assert.equal((await (await post(third,{operacia:"invite",liga:firstRef,klub:firstClub.ref,hodiny:"24"})).response.json()).code,"forbidden");

  await owner.page.goto(`${app}/online/ligy/${firstRef}`);
  await owner.page.getByLabel("Klub pre pozvánku").selectOption(firstClub.ref);
  await owner.page.getByRole("button",{name:"Vytvoriť pozvánku",exact:true}).click();
  const url = owner.page.getByLabel("Pozývací odkaz");
  await url.waitFor();
  const pathA = new URL(await url.inputValue()).pathname;
  const pathB = await invite(owner,firstRef,firstClub.ref);
  const tokenOf = path=>path.split("/").at(-1);
  await login(second,pathA);
  await second.page.getByRole("button",{name:"Prijať pozvánku"}).waitFor();
  await third.page.goto(app+pathB);
  await third.page.getByRole("button",{name:"Prijať pozvánku"}).waitFor();
  assert.ok(await second.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"invitation mobile overflow");
  const [a,b] = await Promise.all([
    post(second,{operacia:"accept",token:tokenOf(pathA),klub:firstClub.ref}),
    post(third,{operacia:"accept",token:tokenOf(pathB),klub:firstClub.ref}),
  ]);
  assert.deepEqual([a.code,b.code].sort(),["occupied","ok"]);
  const winner = a.code==="ok" ? second : third;
  const loser = a.code==="ok" ? third : second;
  const used = a.code==="ok" ? pathA : pathB;
  const waiting = a.code==="ok" ? pathB : pathA;
  assert.equal((await post(loser,{operacia:"accept",token:tokenOf(used),klub:firstClub.ref})).code,"expired");
  assert.equal((await post(loser,{operacia:"accept",token:tokenOf(waiting),klub:free.ref})).code,"invalid");

  const manager = winner.page;
  await manager.goto(`${app}/online/ligy/${firstRef}`);
  await manager.getByRole("heading",{level:1,name:"Súkromný pohár"}).waitFor();
  await manager.getByRole("button",{name:"Som pripravený"}).click();
  await manager.getByRole("button",{name:"Zrušiť pripravenosť"}).waitFor();
  assert.equal(await manager.getByRole("heading",{name:"Pozvánky"}).count(),0);
  assert.equal((await post(winner,{operacia:"revokeMandate",liga:firstRef,klub:firstClub.ref})).code,"forbidden");
  assert.equal(await manager.locator("[data-lobby-club]").count(),11);
  const output = process.env.SBL_AUTH_TEST_OUTPUT;
  if (output) {
    await mkdir(output,{recursive:true});
    await owner.page.screenshot({path:output+"/lobby-desktop.png",fullPage:true});
    await manager.setViewportSize({width:375,height:812});
    assert.ok(await manager.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"lobby mobile overflow");
    await manager.screenshot({path:output+"/lobby-mobile.png"});
  }

  const expires = await invite(owner,firstRef,free.ref);
  const digest = token=>createHash("sha256").update(token).digest();
  await db.query("update sbl_private.league_invites set expires_at=clock_timestamp()-interval '1 second' where token_digest=$1",[digest(tokenOf(expires))]);
  assert.equal((await post(loser,{operacia:"accept",token:tokenOf(expires),klub:free.ref})).code,"expired");
  const cancelled = await invite(owner,firstRef,free.ref);
  const {rows:[cancelledRow]} = await db.query("select public_id from sbl_private.league_invites where token_digest=$1",[digest(tokenOf(cancelled))]);
  assert.equal((await post(owner,{operacia:"revokeInvite",liga:firstRef,pozvanka:cancelledRow.public_id})).code,"ok");
  assert.equal((await post(loser,{operacia:"accept",token:tokenOf(cancelled),klub:free.ref})).code,"expired");
  assert.equal((await post(owner,{operacia:"schedule",liga:firstRef,termin:"2020-01-01T10:00",hodiny:"24"})).code,"invalid");
  const future = new Date(Date.now()+86400*1000).toISOString().slice(0,16);
  assert.equal((await post(owner,{operacia:"schedule",liga:firstRef,termin:future,hodiny:"12"})).code,"ok");
  await manager.reload();
  await manager.getByRole("button",{name:"Som pripravený"}).waitFor();

  const reads = new ClubReads(new ReadScope(reader,async actor=>actor,randomBytes(32)));
  assert.equal((await reads.finances(winner.id,firstRef,firstClub.ref)).cashMinor,"75000000");
  assert.equal(await reads.finances(owner.id,firstRef,firstClub.ref),null);
  assert.equal(await reads.lineup(owner.id,firstRef,firstClub.ref),null);
  assert.equal(await reads.scouting(owner.id,firstRef,firstClub.ref),null);
  const extra = await invite(owner,firstRef,free.ref);
  assert.equal((await post(winner,{operacia:"accept",token:tokenOf(extra),klub:free.ref})).code,"assigned");
  assert.equal((await post(owner,{operacia:"revokeMandate",liga:firstRef,klub:firstClub.ref})).code,"ok");
  assert.equal(await reads.finances(winner.id,firstRef,firstClub.ref),null);
  assert.equal((await post(loser,{operacia:"accept",token:tokenOf(waiting),klub:firstClub.ref})).code,"ok");
  assert.equal((await post(loser,{operacia:"leave",liga:firstRef})).code,"ok");
  assert.equal(await reads.finances(loser.id,firstRef,firstClub.ref),null);
  const {rows:[winnerRef]} = await db.query(
    "select public_id from sbl_private.league_memberships where (league_id,user_id)=($1,$2)",[firstClub.league_id,winner.id],
  );
  assert.equal((await post(owner,{operacia:"assign",liga:firstRef,klub:firstClub.ref,clen:winnerRef.public_id})).code,"ok");
  assert.equal((await reads.finances(winner.id,firstRef,firstClub.ref)).cashMinor,"75000000");
  assert.equal(await reads.finances(winner.id,secondRef,sameOther.ref),null);
  assert.equal((await post(owner,{operacia:"assign",liga:secondRef,klub:sameOther.ref,clen:winnerRef.public_id})).code,"invalid");
  const another = await invite(owner,secondRef);
  assert.equal((await post(winner,{operacia:"accept",token:tokenOf(another),klub:sameOther.ref})).code,"ok");

  const commands = new CommandService(new PostgresCommandStore(worker),async user=>user);
  const player = [...playerCatalog].sort((a,b)=>a.marketValueEUR-b.marketValueEUR)[0];
  const signed = await commands.execute(winner.id,{leagueId:sameOther.league_id,clubId:sameOther.id},{
    version:1,requestId:randomUUID(),expectedRevision:0,expectedCalendarRevision:0,command:{type:"signPlayer",playerId:player.id},
  });
  assert.equal(signed.ok,true);
  assert.ok(Number((await reads.finances(winner.id,secondRef,sameOther.ref)).cashMinor)<75000000);
  assert.equal((await reads.finances(winner.id,firstRef,firstClub.ref)).cashMinor,"75000000");
  const open = await invite(owner,secondRef);
  const choices = clubRows.filter(r=>r.league_ref===secondRef && r.id!==sameOther.id);
  const contenders = await Promise.all([
    post(owner,{operacia:"accept",token:tokenOf(open),klub:choices[0].ref}),
    post(loser,{operacia:"accept",token:tokenOf(open),klub:choices[1].ref}),
  ]);
  assert.deepEqual(contenders.map(result=>result.code).sort(),["expired","ok"]);
  const transitions = await db.query("select action from sbl_private.audit_events where league_id=$1",[firstClub.league_id]);
  for (const action of ["lobby.invite.accepted","lobby.invite.revoked","lobby.mandate.revoked","lobby.mandate.left","lobby.mandate.assigned"]) {
    assert.ok(transitions.rows.some(row=>row.action===action));
  }
  assert.deepEqual(errors,[]);
  t.diagnostic("Two leagues, 22 funded clubs, concurrent invitations, revocation, independent signing and desktop/mobile UI verified.");
});
