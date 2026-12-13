begin;

alter table sbl_private.rounds
  add column locked_at timestamptz,
  add column settled_at timestamptz,
  add check (settled_at is null or locked_at is not null and settled_at >= locked_at);
alter table sbl_private.fixtures
  add column fixture_key text,
  add column stage text check (stage in ('preparation','league','play-in','quarterfinal','semifinal','final')),
  add column batch_order smallint,
  add unique (league_id,season_id,fixture_key),
  add unique (league_id,season_id,round_id,batch_order),
  add check (num_nonnulls(fixture_key,stage,batch_order) in (0,3));

alter table sbl_private.locked_lineups add column repair_reason text;
alter table sbl_private.match_results
  add column duration smallint check (duration >= 0),
  add column administrative_side text check (administrative_side in ('first','second','both')),
  add column replay jsonb,
  add check (duration is null or
    (home_score <> away_score and administrative = (administrative_side is not null)
    and (administrative = (duration = 0))));

-- References hold immutable identity only. Live attributes and contracts still
-- have a single source, club_command_states.
create table sbl_private.match_instance_refs (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  instance_key text not null,
  primary key (league_id,club_id,id),
  unique (league_id,club_id,instance_key),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);
insert into sbl_private.match_instance_refs(league_id,club_id,id,instance_key)
  select distinct league_id,club_id,player_instance_id,player_instance_id::text
    from sbl_private.match_player_lines;
alter table sbl_private.match_player_lines
  drop constraint match_player_lines_league_id_club_id_player_instance_id_fkey,
  add foreign key (league_id,club_id,player_instance_id) references sbl_private.match_instance_refs(league_id,club_id,id);

alter table sbl_private.seasons
  add column standings jsonb check (jsonb_typeof(standings) = 'array'),
  add column champion_club_id uuid,
  add foreign key (league_id,champion_club_id) references sbl_private.league_clubs(league_id,id);

create table sbl_private.season_clocks (
  league_id uuid not null,
  season_id uuid not null,
  starts_at timestamptz not null,
  seconds_per_day integer not null check (seconds_per_day between 0 and 86400),
  match_secret bytea not null check (octet_length(match_secret)=32),
  primary key (league_id,season_id),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);

-- Enforce exact lease hand-off at both lock and final publication.
create index scheduled_jobs_expired on sbl_private.scheduled_jobs(lease_expires_at)
  where status='leased';
create index fixtures_pending_round on sbl_private.fixtures(league_id,season_id,round_id);
create index fixture_sides_club on sbl_private.fixture_sides(league_id,season_id,club_id);

revoke all on sbl_private.match_instance_refs,sbl_private.season_clocks from public,anon,authenticated,service_role;
alter table sbl_private.match_instance_refs enable row level security;
alter table sbl_private.season_clocks enable row level security;

do $$
declare relation text;
begin
  foreach relation in array array['leagues','league_clubs','league_command_contexts','club_command_states',
    'club_balances','ledger_entries','rounds','fixtures','fixture_sides','locked_lineups',
    'match_results','match_player_lines','match_instance_refs','outbox','scheduled_jobs',
    'seasons','season_clocks','rulesets']
  loop
    execute format('create policy scheduling on sbl_private.%I to sbl_scheduler using (true) with check (true)',relation);
    execute format('grant select on sbl_private.%I to sbl_scheduler',relation);
  end loop;
end;
$$;
grant insert on sbl_private.rounds,sbl_private.fixtures,sbl_private.fixture_sides,
  sbl_private.locked_lineups,sbl_private.match_results,sbl_private.match_player_lines,sbl_private.match_instance_refs,
  sbl_private.outbox,sbl_private.ledger_entries,sbl_private.scheduled_jobs,sbl_private.season_clocks to sbl_scheduler;
grant update(phase,virtual_day,calendar_revision) on sbl_private.leagues to sbl_scheduler;
grant update(club_revision) on sbl_private.league_clubs to sbl_scheduler;
grant update(state) on sbl_private.club_command_states to sbl_scheduler;
grant update(reserved_minor,arrears_minor) on sbl_private.club_balances to sbl_scheduler;
grant update(locked_at,settled_at) on sbl_private.rounds to sbl_scheduler;
grant update(status,next_run_at,lease_expires_at,lease_token,attempts) on sbl_private.scheduled_jobs to sbl_scheduler;
grant update(status,standings,champion_club_id,ends_on) on sbl_private.seasons to sbl_scheduler;

commit;
