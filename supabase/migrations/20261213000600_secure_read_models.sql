begin;

-- Keep database join keys separate from stable references at the read boundary.
alter table sbl_private.leagues add column public_id uuid not null default gen_random_uuid() unique;
alter table sbl_private.league_clubs add column public_id uuid not null default gen_random_uuid(), add unique (league_id,public_id);
alter table sbl_private.fixtures add column public_id uuid not null default gen_random_uuid(), add unique (league_id,public_id);

create index ledger_read_history on sbl_private.ledger_entries(league_id,club_id,virtual_day desc,event_id,leg_no);
create index rounds_read_dates on sbl_private.rounds(league_id,season_id,virtual_day,id);
create index notices_source on sbl_private.outbox(created_at,league_id,event_id)
  where event_type in ('leagueRoundSettled','leagueSeasonCompleted');

create table sbl_private.read_notices (
  league_id uuid not null,
  event_id uuid not null,
  kind text not null check (kind in ('leagueRoundSettled','leagueSeasonCompleted')),
  occurred_at timestamptz not null,
  primary key (league_id,event_id),
  foreign key (league_id,event_id) references sbl_private.outbox(league_id,event_id)
);
create index read_notices_page on sbl_private.read_notices(league_id,occurred_at desc,event_id);
revoke all on sbl_private.read_notices from public,anon,authenticated,service_role;
alter table sbl_private.read_notices enable row level security;

create role sbl_reader nologin noinherit nobypassrls;
create role sbl_projector nologin noinherit nobypassrls;
grant usage on schema sbl_private to sbl_reader,sbl_projector;

do $$
declare relation text;
begin
  foreach relation in array array['leagues','league_clubs','league_memberships','club_assignments',
    'league_command_contexts','seasons','rounds','fixtures','match_results','match_player_lines','match_instance_refs',
    'club_command_states','club_balances','ledger_entries','read_notices']
  loop
    execute format('create policy internal_read on sbl_private.%I for select to sbl_reader using (true)',relation);
  end loop;
end;
$$;
grant select(id,public_id,name,visibility,phase,virtual_day,calendar_revision) on sbl_private.leagues to sbl_reader;
grant select(league_id,id,public_id,name,template_id,club_revision) on sbl_private.league_clubs to sbl_reader;
grant select(league_id,user_id,role,status) on sbl_private.league_memberships to sbl_reader;
grant select(league_id,club_id,user_id,valid_from,valid_until) on sbl_private.club_assignments to sbl_reader;
grant select(league_id,catalog_version,generation) on sbl_private.league_command_contexts to sbl_reader;
grant select(league_id,id,first_year,season_no,status,standings,champion_club_id) on sbl_private.seasons to sbl_reader;
grant select(league_id,season_id,id,phase,virtual_day,locks_at,settled_at) on sbl_private.rounds to sbl_reader;
grant select(league_id,season_id,id,round_id,public_id,home_club_id,away_club_id,fixture_key) on sbl_private.fixtures to sbl_reader;
grant select(league_id,season_id,fixture_id,home_score,away_score,administrative,duration,replay) on sbl_private.match_results to sbl_reader;
grant select(league_id,season_id,fixture_id,player_instance_id,club_id,statistics) on sbl_private.match_player_lines to sbl_reader;
grant select(league_id,club_id,id,instance_key) on sbl_private.match_instance_refs to sbl_reader;
grant select(league_id,club_id,state) on sbl_private.club_command_states to sbl_reader;
grant select(league_id,club_id,cash_minor,reserved_minor,arrears_minor) on sbl_private.club_balances to sbl_reader;
grant select(league_id,club_id,event_id,leg_no,virtual_day,category,amount_minor) on sbl_private.ledger_entries to sbl_reader;
grant select on sbl_private.read_notices to sbl_reader;

create policy project_safe_events on sbl_private.outbox for select to sbl_projector
  using (event_type in ('leagueRoundSettled','leagueSeasonCompleted'));
create policy project_notice_read on sbl_private.read_notices for select to sbl_projector using (true);
create policy project_notice_insert on sbl_private.read_notices for insert to sbl_projector with check (
  exists (select 1 from sbl_private.outbox o where
    (o.league_id,o.event_id,o.event_type,o.created_at)=(read_notices.league_id,read_notices.event_id,read_notices.kind,read_notices.occurred_at))
);
grant select(league_id,event_id,event_type,created_at) on sbl_private.outbox to sbl_projector;
grant select(league_id,event_id), insert(league_id,event_id,kind,occurred_at) on sbl_private.read_notices to sbl_projector;

commit;
