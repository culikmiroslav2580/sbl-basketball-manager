-- Synthetic accounts and clubs. Run only on a disposable database or inside a rolled-back transaction.
create function pg_temp.id(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid
$$;
create function pg_temp.assert_that(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'FAIL: %', label; end if;
end
$$;
create function pg_temp.denied(command text, expected text, label text) returns void language plpgsql as $$
begin
  execute command;
  raise exception 'FAIL: % (expected SQLSTATE %)', label, expected;
exception when others then
  if sqlstate <> expected then raise; end if;
end
$$;

insert into auth.users(id,email) select pg_temp.id(n),'sandbox-' || n || '@example.invalid' from generate_series(1,4) n;
insert into sbl_api.profiles(user_id,display_name) select pg_temp.id(n),'Test ' || n from generate_series(1,4) n;
insert into sbl_api.careers(id,owner_id,name,mode,provenance) values
 (pg_temp.id(11),pg_temp.id(1),'Private league career','competitive','server'),
 (pg_temp.id(12),pg_temp.id(3),'Public league career','competitive','server'),
 (pg_temp.id(13),pg_temp.id(4),'Personal space','personal','local-import');
insert into sbl_private.rulesets values ('fixture','competition1','economy2','engine1');
insert into sbl_private.leagues(id,career_id,name,visibility,phase,virtual_day,ruleset_id) values
 (pg_temp.id(21),pg_temp.id(11),'Private league','private','league',20400,'fixture'),
 (pg_temp.id(22),pg_temp.id(12),'Public league','public','league',20400,'fixture');
insert into sbl_private.league_clubs(league_id,id,template_id,name) values
 (pg_temp.id(21),pg_temp.id(31),'levice','Levice'),
 (pg_temp.id(21),pg_temp.id(32),'inter','Inter'),
 (pg_temp.id(22),pg_temp.id(31),'levice','Levice'),
 (pg_temp.id(22),pg_temp.id(33),'svit','Svit');
insert into sbl_private.league_memberships values
 (pg_temp.id(21),pg_temp.id(1),'manager','active'),
 (pg_temp.id(21),pg_temp.id(2),'commissioner','active'),
 (pg_temp.id(21),pg_temp.id(4),'viewer','active'),
 (pg_temp.id(22),pg_temp.id(3),'manager','active');
insert into sbl_private.club_assignments(league_id,club_id,user_id,valid_from,source) values
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(1),now() - interval '1 day','fixture'),
 (pg_temp.id(22),pg_temp.id(31),pg_temp.id(3),now() - interval '1 day','fixture');
insert into sbl_private.seasons(league_id,id,season_no,first_year,starts_on,ends_on,status,ruleset_id) values
 (pg_temp.id(21),pg_temp.id(41),1,2026,20300,20500,'active','fixture'),
 (pg_temp.id(22),pg_temp.id(42),1,2026,20300,20500,'active','fixture');
insert into sbl_private.catalog_entries(id,scope,league_id,origin_club_id,display_name,position,eligibility) values
 (pg_temp.id(51),'global',null,null,'Synthetic original','PG','domestic'),
 (pg_temp.id(52),'league',pg_temp.id(21),null,'Synthetic generated','SF','foreign'),
 (pg_temp.id(53),'academy',pg_temp.id(21),pg_temp.id(31),'Synthetic graduate','C','domestic');
insert into sbl_private.catalog_ratings values (pg_temp.id(52),'fixture','{"shooting":65}',97,decode(repeat('54',32),'hex'));
insert into sbl_private.club_catalog_targets(league_id,club_id,catalog_id,catalog_scope) values
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(51),'global'),
 (pg_temp.id(21),pg_temp.id(32),pg_temp.id(51),'global'),
 (pg_temp.id(22),pg_temp.id(31),pg_temp.id(51),'global'),
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(52),'league'),
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(53),'academy');
insert into sbl_private.player_instances(league_id,id,club_id,catalog_id,catalog_scope,status,training_xp,fitness,attributes) values
 (pg_temp.id(21),pg_temp.id(61),pg_temp.id(31),pg_temp.id(51),'global','active',25,90,'{}'),
 (pg_temp.id(21),pg_temp.id(62),pg_temp.id(32),pg_temp.id(51),'global','active',90,90,'{}'),
 (pg_temp.id(22),pg_temp.id(61),pg_temp.id(31),pg_temp.id(51),'global','active',140,90,'{}'),
 (pg_temp.id(21),pg_temp.id(63),pg_temp.id(31),pg_temp.id(53),'academy','academy',0,90,'{}');
insert into sbl_private.academy_programs values (pg_temp.id(21),pg_temp.id(31),1);
insert into sbl_private.academy_intakes values (pg_temp.id(21),pg_temp.id(31),pg_temp.id(41),20300,'fixture');
insert into sbl_private.academy_members(league_id,club_id,season_id,player_instance_id) values
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(41),pg_temp.id(63));
insert into sbl_private.contract_terms values
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(71),pg_temp.id(61),20300,20400,120000,1),
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(72),pg_temp.id(61),20400,20500,125000,1);
insert into sbl_private.club_balances(league_id,club_id) select league_id,id from sbl_private.league_clubs;
insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor) values
 (pg_temp.id(21),pg_temp.id(31),pg_temp.id(81),0,pg_temp.id(41),20300,'opening',75000000),
 (pg_temp.id(22),pg_temp.id(31),pg_temp.id(81),0,pg_temp.id(42),20300,'opening',75000000),
 (pg_temp.id(21),pg_temp.id(32),pg_temp.id(81),0,pg_temp.id(41),20300,'opening',75000000);

insert into sbl_private.rounds values
 (pg_temp.id(21),pg_temp.id(41),pg_temp.id(91),'league',1,20400,now()),
 (pg_temp.id(22),pg_temp.id(42),pg_temp.id(91),'league',1,20400,now());
insert into sbl_private.fixtures values
 (pg_temp.id(21),pg_temp.id(41),pg_temp.id(92),pg_temp.id(91),pg_temp.id(31),pg_temp.id(32)),
 (pg_temp.id(22),pg_temp.id(42),pg_temp.id(92),pg_temp.id(91),pg_temp.id(31),pg_temp.id(33)),
 (pg_temp.id(21),pg_temp.id(41),pg_temp.id(93),pg_temp.id(91),pg_temp.id(32),pg_temp.id(31));
insert into sbl_private.fixture_sides(league_id,season_id,fixture_id,home_club_id,away_club_id,is_home)
 select f.league_id,f.season_id,f.id,f.home_club_id,f.away_club_id,h
 from sbl_private.fixtures f cross join (values(true),(false)) as side(h);
insert into sbl_private.locked_lineups(league_id,season_id,fixture_id,club_id,default_reason,digest)
 select league_id,season_id,fixture_id,club_id,'fixture',decode(repeat('12',32),'hex')
 from sbl_private.fixture_sides where fixture_id = pg_temp.id(92);
insert into sbl_private.match_results
 select league_id,season_id,id,home_club_id,away_club_id,52,48,true,'fixture','engine1',
   decode(repeat('12',32),'hex'),decode(repeat('57',32),'hex')
 from sbl_private.fixtures where id = pg_temp.id(92);

insert into sbl_api.league_summaries
 select id,name,'2026/27',phase,virtual_day from sbl_private.leagues;
insert into sbl_api.league_results
 select league_id,season_id,fixture_id,home_club_id,away_club_id,home_score,away_score from sbl_private.match_results;
insert into sbl_api.club_rosters(league_id,club_id,player_name,position,overall,fitness,injured,academy_graduate)
 select player_instances.league_id,club_id,catalog.display_name,catalog.position,64,fitness,false,false
 from sbl_private.player_instances join sbl_private.catalog_entries catalog on catalog_id = catalog.id;
insert into sbl_api.club_finances select * from sbl_private.club_balances;
insert into sbl_api.club_scouting(league_id,club_id,report_day,overall_estimate,potential_low,potential_high)
 select league_id,id,20400,60,65,84 from sbl_private.league_clubs;
insert into sbl_api.catalog_public(player_name,position,eligibility)
 select display_name,position,eligibility from sbl_private.catalog_entries where scope = 'global';
