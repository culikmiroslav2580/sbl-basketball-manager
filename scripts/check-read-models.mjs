import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { load } from "./audit-league-season.mjs";

const { LeagueInitializer } = load("../src/server/commands/league-initializer.ts");
const { PostgresCommandStore } = load("../src/server/commands/postgres-command-store.ts");
const { CommandService } = load("../src/server/commands/command-service.ts");
const { clubSources, persistClub } = load("../src/server/commands/club-persistence.ts");
const { materializeClub } = load("../src/server/commands/league-club-state.ts");
const { postgresTransaction } = load("../src/server/commands/postgres-transaction.ts");
const { LeagueScheduler } = load("../src/server/scheduling/league-scheduler.ts");
const { playedFixtures, projectCompetition } = load("../src/server/scheduling/competition.ts");
const { outbox, sportingEntry } = load("../src/server/scheduling/schedule-store.ts");
const { ReadScope } = load("../src/server/read-models/read-scope.ts");
const { LeagueReads } = load("../src/server/read-models/league-reads.ts");
const { ClubReads } = load("../src/server/read-models/club-reads.ts");
const { projectReadNotices } = load("../src/server/read-models/notice-projector.ts");
const { playerCatalog } = load("../src/data/players/catalog.ts");
const { gameForeignStatus } = load("../src/lib/players/roster.ts");
const { generateCohort, youthProfile } = load("../src/lib/players/generation.ts");
const { transactContract, transferEntries } = load("../src/lib/players/transfers.ts");
const { gameDate } = load("../src/lib/game-calendar.ts");
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const domestic = playerCatalog.filter(p => gameForeignStatus(p) === "domestic")
  .sort((a,b) => a.marketValueEUR-b.marketValueEUR).slice(0,7);

test("PostgreSQL read boundaries, settlement, transfer and recoverable outbox", {timeout:60_000}, async t => {
  const connection = {host:"127.0.0.1",port:Number(process.env.SBL_TEST_DB_PORT),database:"postgres"};
  assert.ok(connection.port && process.env.SBL_TEST_DB_PASSWORD);
  const admin = new pg.Pool({...connection,user:"postgres",password:process.env.SBL_TEST_DB_PASSWORD});
  const pools = [admin];
  t.after(() => Promise.all(pools.map(p => p.end())));
  async function connectRole(role) {
    const password = randomBytes(24).toString("hex");
    const user = `test_${role}`;
    await admin.query(`create role ${user} login password '${password}'; grant ${role} to ${user}`);
    const pool = new pg.Pool({...connection,user,password});
    pools.push(pool);
    return pool;
  }
  const [provisioner, worker, scheduling, reader, projector] = await Promise.all(
    ["sbl_provisioner","sbl_worker","sbl_scheduler","sbl_reader","sbl_projector"].map(connectRole),
  );
  const resolve = async actor => actor;
  const initializer = new LeagueInitializer(provisioner,resolve);
  const service = new CommandService(new PostgresCommandStore(worker),resolve);
  const scheduler = new LeagueScheduler(scheduling);
  const scope = new ReadScope(reader,resolve,randomBytes(32));
  const reads = new LeagueReads(scope);
  const own = new ClubReads(scope);
  const [a,b] = await Promise.all([
    initializer.initialize(id(1),{requestId:randomUUID(),name:"Private test league"}),
    initializer.initialize(id(3),{requestId:randomUUID(),name:"Public test league"}),
  ]);
  assert.ok(a.ok && b.ok);
  const leagueId = a.leagueId;
  await admin.query("update sbl_private.leagues set visibility='public' where id=$1",[b.leagueId]);
  const {rows:[publicA]} = await admin.query("select public_id from sbl_private.leagues where id=$1",[leagueId]);
  const {rows:[publicB]} = await admin.query("select public_id from sbl_private.leagues where id=$1",[b.leagueId]);
  const ref = publicA.public_id;
  const otherRef = publicB.public_id;
  await admin.query("insert into sbl_private.league_memberships(league_id,user_id,role) values ($1,$2,'manager'),($1,$3,'commissioner')",[leagueId,id(2),id(4)]);
  assert.equal(await reads.overview(null,ref),null);
  assert.equal(await reads.overview(id(3),ref),null);
  assert.equal(await reads.overview(id(1),leagueId),null);
  assert.equal((await reads.overview(null,otherRef)).name,"Public test league");
  assert.equal((await reads.overview(id(4),ref)).clubs.length,11);
  const guards = [
    [reader,"select internal_seed from sbl_private.match_results"],
    [reader,"select * from sbl_private.outbox"],
    [projector,"select payload from sbl_private.outbox"],
    [reader,"update sbl_private.leagues set name='tampered'"],
  ];
  for (const [pool,query] of guards) await assert.rejects(() => pool.query(query),{code:"42501"});
  await assert.rejects(() => postgresTransaction(admin,async client => {
    await client.query("set local role authenticated");
    await client.query("select * from sbl_private.read_notices");
  }),{code:"42501"});
  const broken = new LeagueReads(new ReadScope({connect:async () => { throw new Error("PRIVATE_SQL_PARAMETER"); }},resolve,randomBytes(32)));
  await assert.rejects(() => broken.overview(id(1),ref),{message:"Read model unavailable"});

  assert.ok(await scheduler.start(leagueId,0));
  const {rows:[fixture]} = await admin.query(
    `select f.id,f.public_id,f.round_id,f.home_club_id,f.away_club_id,c.public_id as home_ref,d.public_id as away_ref,l.calendar_revision
     from sbl_private.fixtures f join sbl_private.leagues l on l.id=f.league_id
     join sbl_private.rounds r on (r.league_id,r.season_id,r.id)=(f.league_id,f.season_id,f.round_id)
     join sbl_private.league_clubs c on (c.league_id,c.id)=(f.league_id,f.home_club_id)
     join sbl_private.league_clubs d on (d.league_id,d.id)=(f.league_id,f.away_club_id)
     where f.league_id=$1 order by r.virtual_day,f.id limit 1`,[leagueId],
  );
  await admin.query("update sbl_private.rounds set locks_at=clock_timestamp()+interval '10 minutes' where id=$1",[fixture.round_id]);
  for (const [actor,clubId] of [[id(1),fixture.home_club_id],[id(2),fixture.away_club_id]]) {
    await admin.query("insert into sbl_private.club_assignments(league_id,club_id,user_id,source) values ($1,$2,$3,'read-model-test')",[leagueId,clubId,actor]);
    for (const [revision,player] of domestic.entries()) {
      const result = await service.execute(actor,{leagueId,clubId},{
        version:1,requestId:randomUUID(),expectedRevision:revision,
        expectedCalendarRevision:Number(fixture.calendar_revision),command:{type:"signPlayer",playerId:player.id},
      });
      assert.ok(result.ok,JSON.stringify(result));
    }
  }
  const club = fixture.home_ref;
  const match = fixture.public_id;
  const beforeMatchFinance = await own.finances(id(1),ref,club);
  const roster = await own.roster(id(1),ref,club,{limit:2});
  assert.equal(roster.items.length,2);
  assert.equal(roster.nextPage,2);
  assert.equal(roster.clubRevision,"7");
  assert.deepEqual(Object.keys(roster.items[0]).sort(),["contract","fitness","injured","name","overall","positions","ref"]);
  for (const [actor,target] of [[id(4),club],[id(2),club],[id(1),fixture.away_ref],[id(1),fixture.home_club_id],[id(3),club]]) {
    for (const name of ["roster","contractHistory","finances","academy","scouting","lineup"])
      assert.equal(await own[name](actor,ref,target),null);
  }
  assert.notEqual((await own.roster(id(2),ref,fixture.away_ref)).items[0].ref,roster.items[0].ref);
  assert.equal(await own.finances(id(1),otherRef,club),null);
  assert.equal(await reads.fixtures(id(1),ref,null),null);
  assert.equal(await reads.fixtures(id(1),ref,{limit:31}),null);
  assert.equal(await reads.statistics(id(1),ref,fixture.id),null);
  assert.equal(await reads.statistics(id(1),otherRef,match),null);

  await admin.query("update sbl_private.rounds set locks_at=clock_timestamp()-interval '1 second' where id=$1",[fixture.round_id]);
  let roundJob;
  for (let i=0;i<8;i++) {
    const job = await scheduler.claim(leagueId);
    assert.ok(job);
    if (job.job_key.startsWith("round:")) { roundJob=job; break; }
    await scheduler.process(job);
  }
  assert.ok(roundJob);
  await scheduler.freezeRound(roundJob);
  assert.equal((await reads.fixtures(id(1),ref)).items.find(f => f.ref === match).result,null);
  assert.equal(await reads.statistics(id(1),ref,match),null);
  assert.equal(await reads.replay(id(1),ref,match),null);
  assert.equal(await projectReadNotices(projector),0);
  await scheduler.process(roundJob);
  const schedule = await reads.fixtures(id(1),ref);
  const historical = await reads.statistics(id(1),ref,match);
  const replay = await reads.replay(id(1),ref,match);
  assert.equal(schedule.items.filter(f=>f.result).length,5);
  assert.ok(schedule.items.find(f => f.ref === match).result.home > 25);
  assert.equal((await reads.overview(id(1),ref)).standings.length,11);
  assert.ok(historical.items.some(p => p.club === club && p.player === roster.items[0].ref));
  assert.ok(replay.items.some(p => historical.items.some(line => line.player === p.player)));
  assert.equal(replay.nextPage,2);
  assert.deepEqual(Object.keys(replay.items[0]).sort(),["awayScore","elapsedSeconds","homeScore","kind","period","player","points","side"]);
  assert.deepEqual(Object.keys(historical.items[0]).sort(),["assists","blocks","club","minutes","name","player","points","rebounds","steals","turnovers"]);

  await admin.query("insert into sbl_private.outbox(league_id,event_id,event_type,payload) values ($1,gen_random_uuid(),'privateScoutReport','{\"potential\":97}')",[leagueId]);
  const discarded = new Error("uncommitted public notice");
  await assert.rejects(() => postgresTransaction(admin,async client => {
    await outbox(client,leagueId,"leagueRoundSettled",{privateSentinel:"rollback"});
    assert.equal(await projectReadNotices(projector),1);
    throw discarded;
  }), e => e === discarded);
  await admin.query("delete from sbl_private.read_notices where league_id=$1",[leagueId]);
  const counts = await Promise.all([projectReadNotices(projector),projectReadNotices(projector)]);
  assert.equal(counts.reduce((a,b)=>a+b),1);
  const notices = await reads.notices(id(1),ref);
  assert.equal(notices.items.length,1);
  assert.equal(notices.items[0].kind,"leagueRoundSettled");
  assert.deepEqual((await reads.notices(null,otherRef)).items,[]);
  await admin.query("delete from sbl_private.read_notices where league_id=$1",[leagueId]);
  assert.equal(await projectReadNotices(projector),1);
  assert.deepEqual(await reads.notices(id(1),ref),notices);

  // The online transfer command is outside this phase. Exercise the original
  // accept operation with a fixture offer, then the production persistence.
  const [source] = await clubSources(admin,leagueId,fixture.home_club_id);
  const games = await playedFixtures(admin,leagueId,source.season_id);
  const { sport } = projectCompetition("2026/27",source.season_start,source.career_id,games);
  const before = materializeClub(source,sport);
  const originalFinance = await own.finances(id(1),ref,club);
  assert.notEqual(beforeMatchFinance.cashMinor,originalFinance.cashMinor);
  assert.ok(originalFinance.items.some(e=>e.category==="matchIncome"));
  assert.ok(originalFinance.items.some(e=>e.category==="matchCost"));
  const old = before.contracts[0];
  const day = before.calendar.day;
  const offer = {id:"private-transfer-source",created:day,expires:day+2,price:16000,fee:800,market:19000,rights:18000};
  const withOffer = {...before,contracts:before.contracts.map(row => row===old ? {...row,market:{history:[],listed:day-1,offer}} : row)};
  const sold = transactContract(withOffer,old.instance.id,"accept",offer.id);
  const legs = transferEntries(sold).map(e => sportingEntry(sold,e.day,e.source,e.category,Math.abs(e.amount),e.amount<0?"expense":"income"));
  async function transfer(client) {
    await persistClub(client,{leagueId,clubId:fixture.home_club_id},source.season_id,randomUUID(),sold,legs);
    await client.query("update sbl_private.league_clubs set club_revision=club_revision+1 where (league_id,id)=($1,$2)",[leagueId,fixture.home_club_id]);
    await outbox(client,leagueId,"privateTransferSettled",{source:offer.id});
  }
  const uncommitted = new Error("test rollback");
  await assert.rejects(() => postgresTransaction(admin,async client => {
    await transfer(client);
    assert.deepEqual(await own.finances(id(1),ref,club),originalFinance);
    assert.deepEqual((await own.contractHistory(id(1),ref,club)).items,[]);
    throw uncommitted;
  }), e => e === uncommitted);
  assert.deepEqual(await own.finances(id(1),ref,club),originalFinance);
  await postgresTransaction(admin,transfer);
  const finance = await own.finances(id(1),ref,club,{limit:30});
  const departed = await own.contractHistory(id(1),ref,club);
  assert.equal(finance.cashMinor,(BigInt(originalFinance.cashMinor)+1520000n).toString());
  assert.equal(departed.clubRevision,finance.clubRevision);
  assert.equal(departed.items[0].ref,roster.items[0].ref);
  assert.equal(departed.items[0].reason,"sale");
  assert.ok(!(await own.roster(id(1),ref,club)).items.some(p=>p.ref===departed.items[0].ref));
  for (const entry of finance.items) assert.deepEqual(Object.keys(entry).sort(),["amountMinor","category","day"]);
  assert.deepEqual((await reads.statistics(id(1),ref,match)).items,historical.items);
  assert.deepEqual((await reads.replay(id(1),ref,match)).items,replay.items);
  assert.ok((await own.lineup(id(1),ref,club)).nominated.every(p=>p!==departed.items[0].ref));
  assert.equal(await projectReadNotices(projector),0);

  const {rows:[context]} = await admin.query("select generation from sbl_private.league_command_contexts where league_id=$1",[b.leagueId]);
  await admin.query("update sbl_private.seasons set first_year=$2 where league_id=$1",[b.leagueId,context.generation.firstYear]);
  const talent = generateCohort(context.generation,context.generation.firstYear)[0];
  const market = await reads.market(null,otherRef,{name:talent.fullName,position:talent.positions[0]});
  const publicTalent = market.items.find(p=>p.generated);
  assert.ok(publicTalent);
  assert.deepEqual(Object.keys(publicTalent).sort(),["generated","name","positions","ref"]);
  assert.ok(!JSON.stringify(market).includes(talent.id) && !JSON.stringify(market).includes(context.generation.seed));
  assert.equal(await reads.market(null,otherRef,{potential:88}),null);
  assert.equal(await own.compare(id(1),ref,club,[publicTalent.ref]),null);
  const options = {name:domestic[0].fullName};
  const [publicOriginal] = (await reads.market(id(1),ref,options)).items;
  assert.notEqual(publicOriginal.ref,(await reads.market(null,otherRef,options)).items[0].ref);

  const academySeed = randomUUID();
  const level = 1;
  const year = 2026;
  const academyProfile = youthProfile(academySeed,source.template_id,year,gameDate(day),0,level);
  const academy = {version:1,seed:academySeed,through:day,payments:[],intakes:[{
    year,day,level,players:[{fitness:80,injuryStatus:"healthy",instance:{potential:[66,75,95,1]}}],
  }]};
  const scouting = {version:1,shortlist:[],readThrough:0,tasks:[
    {playerId:domestic[0].id,due:day,report:{overall:61,low:67,high:77,potential:97,seed:academySeed,price:29000}},
    {playerId:academyProfile.id,due:day+1,report:{overall:61,low:67,high:77}},
  ]};
  await admin.query(
    "update sbl_private.club_command_states set state=state || $3::jsonb where (league_id,club_id)=($1,$2)",
    [leagueId,fixture.home_club_id,JSON.stringify({academy,scouting})],
  );
  const prospects = await own.academy(id(1),ref,club);
  assert.deepEqual(prospects.items.map(p=>[p.name,p.estimate]),[[academyProfile.fullName,null]]);
  const reports = await own.scouting(id(1),ref,club);
  assert.deepEqual(reports.items.map(r=>r.estimate),[null,{overallEstimate:61,potentialRange:[67,77]}]);
  const comparison = await own.compare(id(1),ref,club,[publicOriginal.ref,prospects.items[0].ref]);
  assert.deepEqual(comparison.players.map(p=>p.estimate),[{overallEstimate:61,potentialRange:[67,77]},null]);
  assert.ok(!JSON.stringify({prospects,reports,comparison}).includes(academySeed));
  assert.equal(await own.compare(id(2),ref,fixture.away_ref,[prospects.items[0].ref]),null);
  assert.deepEqual((await own.compare(id(2),ref,fixture.away_ref,[publicOriginal.ref])).players.map(p=>p.estimate),[null]);

  await admin.query("update sbl_private.club_assignments set valid_until=clock_timestamp() where (league_id,club_id,user_id)=($1,$2,$3)",[leagueId,fixture.home_club_id,id(1)]);
  assert.equal(await own.finances(id(1),ref,club),null);
  assert.equal(await own.scouting(id(1),ref,club),null);
  assert.ok(await reads.overview(id(1),ref));
  await admin.query("update sbl_private.league_memberships set status='revoked' where (league_id,user_id)=($1,$2)",[leagueId,id(1)]);
  assert.equal(await reads.overview(id(1),ref),null);
  assert.equal(await reads.statistics(id(1),ref,match),null);
});
