set role anon;
select pg_temp.assert_that((select count(*) from sbl_api.league_summaries) = 1, 'anonymous sees public league');
select pg_temp.assert_that((select league_id from sbl_api.league_results) = pg_temp.id(22), 'anonymous sees public results only');
select pg_temp.assert_that((select player_name from sbl_api.catalog_public) = 'Synthetic original', 'anonymous catalog excludes private profiles');
select pg_temp.denied('select * from sbl_api.careers','42501','anonymous career access');
select pg_temp.denied('select * from sbl_api.club_rosters','42501','anonymous roster access');
reset role;

set role authenticated;
select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(1)),false);
select pg_temp.assert_that((select user_id from sbl_api.profiles) = pg_temp.id(1), 'manager sees only own profile');
select pg_temp.assert_that((select id from sbl_api.careers) = pg_temp.id(11), 'manager sees only own career');
select pg_temp.assert_that((select count(*) from sbl_api.league_summaries) = 2, 'active manager sees private and public summaries');
select pg_temp.assert_that((select count(*) from sbl_api.club_rosters) = 2, 'manager sees own roster');
select pg_temp.assert_that((select league_id from sbl_api.club_finances) = pg_temp.id(21), 'manager sees only own finances even with same club UUID across leagues');
select pg_temp.assert_that((select count(*) from sbl_api.club_scouting) = 1, 'manager sees only own scouting');
select pg_temp.assert_that((select potential_high from sbl_api.club_scouting) = 84, 'only estimate is disclosed');
select pg_temp.assert_that(not exists(select 1 from sbl_api.club_scouting where club_id = pg_temp.id(32)), 'rival club hidden');
select pg_temp.denied('update sbl_api.club_finances set cash_minor = 1','42501','projection is read-only');
select pg_temp.denied('update sbl_private.club_balances set cash_minor = 1','42501','cannot write authoritatively');
select pg_temp.denied('update sbl_private.player_instances set training_xp = 1, attributes = ''{}''','42501','no direct XP or attribute writes');
select pg_temp.denied('update sbl_api.league_results set home_score = 1','42501','no direct score writes');
select pg_temp.denied('select internal_seed,potential from sbl_private.catalog_ratings','42501','no seeds or hidden potential');
select pg_temp.denied('select internal_seed from sbl_private.match_results','42501','no match seeds');
select pg_temp.denied('select * from sbl_private.lineup_submissions','42501','no unpublished lineups');
select pg_temp.denied('select * from sbl_private.command_receipts','42501','no receipt access');
select pg_temp.denied('select * from sbl_private.scheduled_jobs','42501','no job access');
select pg_temp.denied('select * from sbl_private.audit_events','42501','no audit access');
select pg_temp.denied('update sbl_api.careers set mode = ''competitive'', provenance = ''server''','42501','cannot upgrade provenance');
select pg_temp.denied('insert into sbl_api.careers values (default,pg_temp.id(1),''injected'',''competitive'',''server'',now())','42501','cannot import competitive snapshot');
select pg_temp.denied('select sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),0)','42501','no client CAS');
select pg_temp.assert_that(not has_schema_privilege('sbl_private','usage'), 'no private schema usage');
select pg_temp.assert_that(not has_function_privilege((select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'sbl_private' and p.proname = 'advance_club_revision'),'execute'), 'no implicit PUBLIC function grant');

select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(2)),false);
select pg_temp.assert_that((select count(*) from sbl_api.league_results) = 2, 'commissioner sees own league results');
select pg_temp.assert_that((select count(*) from sbl_api.club_finances) = 0, 'commissioner without mandate has no finance access');

select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(3)),false);
select pg_temp.assert_that((select league_id from sbl_api.league_summaries) = pg_temp.id(22), 'other manager cannot see private league');
select pg_temp.assert_that((select league_id from sbl_api.club_finances) = pg_temp.id(22), 'other manager sees own finance only');

select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(4)),false);
select pg_temp.assert_that((select id from sbl_api.careers) = pg_temp.id(13), 'viewer reads own personal career only');
select pg_temp.assert_that((select count(*) from sbl_api.league_results) = 2, 'league viewer sees published results');
select pg_temp.assert_that((select count(*) from sbl_api.club_rosters) = 0, 'viewer never sees private rosters');
reset role;

set role service_role;
select pg_temp.denied('select * from sbl_private.catalog_ratings','42501','BYPASSRLS is not a schema grant');
select pg_temp.denied('select * from sbl_api.club_finances','42501','service key is not a projection role');
reset role;

select pg_temp.denied($sql$insert into sbl_private.leagues(id,career_id,name,phase,virtual_day,ruleset_id)
 values (pg_temp.id(23),pg_temp.id(13),'Imported league','league',20400,'fixture')$sql$,'23503','personal import cannot back a league');
select pg_temp.denied($sql$insert into sbl_private.club_catalog_targets(league_id,club_id,catalog_id,catalog_scope)
 values (pg_temp.id(22),pg_temp.id(31),pg_temp.id(52),'league')$sql$,'23503','generated player cannot cross leagues');
select pg_temp.denied($sql$insert into sbl_private.club_catalog_targets(league_id,club_id,catalog_id,catalog_scope)
 values (pg_temp.id(21),pg_temp.id(32),pg_temp.id(53),'academy')$sql$,'23503','graduate cannot cross clubs');
select pg_temp.denied($sql$insert into sbl_private.club_catalog_targets(league_id,club_id,catalog_id,catalog_scope)
 values (pg_temp.id(22),pg_temp.id(33),pg_temp.id(53),'global')$sql$,'23503','cannot reclassify graduate as global');
select pg_temp.assert_that((select count(distinct training_xp) from sbl_private.player_instances where catalog_id = pg_temp.id(51)) = 3, 'independent copies across clubs and leagues');
select pg_temp.denied($sql$insert into sbl_private.player_instances(league_id,club_id,catalog_id,catalog_scope,generation,status,fitness,attributes)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(51),'global',1,'active',90,'{}')$sql$,'23505','same club cannot own duplicate active copies');
select pg_temp.denied($sql$insert into sbl_private.contract_terms
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(75),pg_temp.id(61),20390,20410,130000,1)$sql$,'23P01','contract periods cannot overlap');
select pg_temp.denied($sql$insert into sbl_private.contract_terms
 values (pg_temp.id(21),pg_temp.id(32),pg_temp.id(75),pg_temp.id(61),20500,20600,130000,1)$sql$,'23503','contract cannot use another club instance');
select pg_temp.denied($sql$insert into sbl_private.club_assignments(league_id,club_id,user_id,source)
 values (pg_temp.id(21),pg_temp.id(32),pg_temp.id(1),'fixture')$sql$,'23P01','second simultaneous mandate');
select pg_temp.denied($sql$insert into sbl_private.match_results
 select league_id,season_id,id,home_club_id,away_club_id,52,48,true,'fixture','engine1',
        decode(repeat('12',32),'hex'),decode(repeat('57',32),'hex')
 from sbl_private.fixtures where id = pg_temp.id(93)$sql$,'23503','result requires both locked sides');

insert into sbl_private.wage_dues(league_id,club_id,id,player_term_id,due_on,due_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(85),pg_temp.id(71),20400,120050);
select pg_temp.denied($sql$insert into sbl_private.wage_dues(league_id,club_id,player_term_id,due_on,due_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(71),20400,120050)$sql$,'23505','only one wage due per contract and date');
select pg_temp.denied('update sbl_private.wage_dues set paid_minor = due_minor + 1','23514','cannot overpay a wage due');

set role sbl_worker;
select pg_temp.assert_that(sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),0) = 1, 'worker CAS accepts current authorized revision');
select pg_temp.assert_that(sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),0) is null, 'stale CAS refused');
select pg_temp.denied('select sbl_private.advance_club_revision(pg_temp.id(22),pg_temp.id(31),pg_temp.id(1),0)','42501','worker sees actor has no foreign mandate');
select pg_temp.denied('select sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(2),1)','42501','commissioner without club mandate rejected');
select pg_temp.denied('update sbl_private.league_clubs set club_revision = 99','42501','no worker revision overwrite');
select pg_temp.denied('select sbl_private.advance_calendar_revision(pg_temp.id(21),0)','42501','worker is not scheduler');
select pg_temp.denied('update sbl_private.club_balances set cash_minor = 1','42501','worker cash changes require ledger');

insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(82),0,pg_temp.id(41),20400,'wage',-120050);
insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(82),0,pg_temp.id(41),20400,'wage',-120050) on conflict do nothing;
select pg_temp.assert_that((select cash_minor from sbl_private.club_balances where league_id = pg_temp.id(21) and club_id = pg_temp.id(31)) = 74879950,
 'integer cents, duplicate not paid');
select pg_temp.denied($sql$insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(83),0,pg_temp.id(42),20400,'wage',-1)$sql$,'23503','foreign-season ledger rejected');
select pg_temp.denied($sql$insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(84),0,pg_temp.id(41),20400,'wage',-90000000)$sql$,'23514','insufficient cash rolls back posting');
select pg_temp.denied($sql$insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(86),0,pg_temp.id(41),20400,'fixture',-101),
        (pg_temp.id(21),pg_temp.id(31),pg_temp.id(86),1,pg_temp.id(41),20400,'fixture',-90000000)$sql$,'23514','all legs roll back on failed second posting');
select pg_temp.denied($sql$insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(87),0,pg_temp.id(41),20400,'opening',75000000)$sql$,'23505','cannot repeat opening balance even with another key');
select pg_temp.assert_that(not exists(select 1 from sbl_private.ledger_entries where event_id in (pg_temp.id(83),pg_temp.id(84),pg_temp.id(86),pg_temp.id(87))), 'failed posts leave no ledger');
select pg_temp.assert_that((select cash_minor from sbl_private.club_balances where league_id = pg_temp.id(21) and club_id = pg_temp.id(31)) = 74879950,
 'failed posts leave cash intact');
select pg_temp.denied('delete from sbl_private.ledger_entries','42501','worker has append-only access');
insert into sbl_private.command_receipts(league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code)
 values (pg_temp.id(21),pg_temp.id(1),'fixture-request',pg_temp.id(31),1,decode(repeat('12',32),'hex'),0,1,'committed');
select pg_temp.denied($sql$insert into sbl_private.command_receipts(league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code)
 values (pg_temp.id(21),pg_temp.id(1),'fixture-request',pg_temp.id(31),1,decode(repeat('13',32),'hex'),0,1,'committed')$sql$,'23505','duplicate receipt refused');
select pg_temp.denied('update sbl_private.command_receipts set result_code = ''replacement''','42501','receipts append-only for worker');

-- Simulate a later error after the revision was reserved and cash was posted.
do $$
begin
  perform sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),1);
  insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
    values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(88),0,pg_temp.id(41),20400,'fixture',-101);
  insert into sbl_private.command_receipts(league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code)
    values (pg_temp.id(21),pg_temp.id(1),'fixture-request',pg_temp.id(31),1,decode(repeat('12',32),'hex'),1,2,'committed');
  raise exception 'expected duplicate receipt';
exception when unique_violation then null;
end
$$;
select pg_temp.assert_that((select club_revision from sbl_private.league_clubs where league_id = pg_temp.id(21) and id = pg_temp.id(31)) = 1
 and not exists(select 1 from sbl_private.ledger_entries where event_id = pg_temp.id(88))
 and (select cash_minor from sbl_private.club_balances where league_id = pg_temp.id(21) and club_id = pg_temp.id(31)) = 74879950,
 'late duplicate receipt rolls back revision, ledger and cash');
reset role;

set role sbl_scheduler;
select pg_temp.assert_that(sbl_private.advance_calendar_revision(pg_temp.id(21),0) = 1,'scheduler CAS');
select pg_temp.assert_that(sbl_private.advance_calendar_revision(pg_temp.id(21),0) is null,'scheduler stale CAS refused');
select pg_temp.denied('select sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),1)','42501','scheduler cannot impersonate worker');
reset role;

select pg_temp.denied('delete from sbl_private.ledger_entries','55000','append-only guard also applies to migration owner');
select pg_temp.assert_that(not exists (
  select 1 from sbl_private.club_balances b
  where b.cash_minor <> coalesce((select sum(amount_minor) from sbl_private.ledger_entries e
    where e.league_id = b.league_id and e.club_id = b.club_id),0)), 'all league-club balances reconcile');
update sbl_private.league_memberships set status = 'revoked' where league_id = pg_temp.id(21) and user_id = pg_temp.id(1);
set role authenticated;
select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(1)),false);
select pg_temp.assert_that((select count(*) from sbl_api.club_scouting) = 0, 'revocation applies with same JWT');
select pg_temp.assert_that((select league_id from sbl_api.league_results) = pg_temp.id(22), 'revocation removes private results, public remain');
reset role;
set role sbl_worker;
select pg_temp.denied('select sbl_private.advance_club_revision(pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),1)','42501','revoked actor cannot use valid revision');
reset role;

-- Mandate revocation is independent of retaining active membership.
update sbl_private.club_assignments set valid_until = clock_timestamp()
 where league_id = pg_temp.id(22) and user_id = pg_temp.id(3);
set role authenticated;
select set_config('request.jwt.claims',format('{"sub":"%s","role":"authenticated"}',pg_temp.id(3)),false);
select pg_temp.assert_that((select count(*) from sbl_api.club_finances) = 0, 'ended assignment immediately removes finance access');
reset role;
\echo PASS policies, grants, fixture locks, provenance, scope, revision, revocation and ledger invariants
