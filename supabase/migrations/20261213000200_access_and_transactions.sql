begin;

-- Group roles are never login identities. Provision server identities separately in phase 8.4.
create role sbl_worker nologin noinherit nobypassrls;
create role sbl_scheduler nologin noinherit nobypassrls;

revoke all on schema sbl_private, sbl_api from public, anon, authenticated, service_role;
grant usage on schema sbl_api to anon, authenticated, sbl_worker;
grant usage on schema sbl_private to sbl_worker, sbl_scheduler;

-- Supabase exposes only sbl_api. These projections carry approved fields and no internal IDs,
-- seeds, raw player attributes, receipts, future lineups, storage paths, or arbitrary JSON.
create table sbl_api.league_summaries (
  league_id uuid primary key references sbl_private.leagues(id),
  title text not null,
  season_label text not null,
  phase text not null check (phase in ('offseason','preparation','league','postseason','complete')),
  virtual_day integer not null check (virtual_day >= 0)
);

create table sbl_api.league_results (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  home_club_id uuid not null,
  away_club_id uuid not null,
  home_score integer not null check (home_score >= 0),
  away_score integer not null check (away_score >= 0),
  primary key (league_id,season_id,fixture_id),
  foreign key (league_id,season_id,fixture_id) references sbl_private.match_results(league_id,season_id,fixture_id),
  foreign key (league_id,season_id,fixture_id,home_club_id,away_club_id)
    references sbl_private.fixtures(league_id,season_id,id,home_club_id,away_club_id)
);

-- Only approved global catalog identities are published at this stage.
create table sbl_api.catalog_public (
  player_ref uuid primary key default gen_random_uuid(),
  player_name text not null,
  position text not null check (position in ('PG','SG','SF','PF','C')),
  eligibility text not null check (eligibility in ('domestic','foreign','unknown'))
);

create table sbl_api.club_rosters (
  league_id uuid not null,
  club_id uuid not null,
  player_ref uuid not null default gen_random_uuid(),
  player_name text not null,
  position text not null check (position in ('PG','SG','SF','PF','C')),
  overall smallint not null check (overall between 1 and 99),
  fitness smallint not null check (fitness between 0 and 100),
  injured boolean not null,
  academy_graduate boolean not null,
  primary key (league_id,club_id,player_ref),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);

create table sbl_api.club_finances (
  league_id uuid not null,
  club_id uuid not null,
  cash_minor bigint not null check (cash_minor >= 0),
  reserved_minor bigint not null check (reserved_minor >= 0),
  arrears_minor bigint not null check (arrears_minor >= 0),
  primary key (league_id,club_id),
  foreign key (league_id,club_id) references sbl_private.club_balances(league_id,club_id)
);

create table sbl_api.club_scouting (
  league_id uuid not null,
  club_id uuid not null,
  player_ref uuid not null default gen_random_uuid(),
  report_day integer not null check (report_day >= 0),
  overall_estimate smallint not null check (overall_estimate between 1 and 99),
  potential_low smallint not null check (potential_low between 1 and 99),
  potential_high smallint not null check (potential_high between potential_low and 99),
  primary key (league_id,club_id,player_ref,report_day),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);

-- These readers are policy predicates, outside PostgREST's exposed schema.
-- The owner reads membership independently of caller grants. Search paths are fixed.
create function sbl_private.can_read_league(target_league uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from sbl_private.leagues l where l.id = target_league
    and (l.visibility = 'public' or exists (
      select 1 from sbl_private.league_memberships m
      where m.league_id = l.id and m.user_id = auth.uid() and m.status = 'active'
    ))
  );
$$;

create function sbl_private.can_manage_club(target_league uuid, target_club uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from sbl_private.club_assignments a
    join sbl_private.league_memberships m using (league_id,user_id)
    where a.league_id = target_league and a.club_id = target_club and a.user_id = auth.uid()
      and m.status = 'active' and m.role in ('manager','commissioner')
      and statement_timestamp() >= a.valid_from
      and (a.valid_until is null or statement_timestamp() < a.valid_until)
  );
$$;

-- Lock authorization rows through the commit so revocation and command acceptance
-- have a definite order. The worker obtains actor_id from verified Auth in phase 8.4.
create function sbl_private.advance_club_revision(
  target_league uuid, target_club uuid, actor_id uuid, expected_revision bigint
) returns bigint language plpgsql volatile security definer set search_path = ''
as $$
declare next_revision bigint;
begin
  perform 1 from sbl_private.leagues l where l.id = target_league for share;
  perform 1 from sbl_private.league_memberships m
    where m.league_id = target_league and m.user_id = actor_id
      and m.status = 'active' and m.role in ('manager','commissioner') for share;
  if not found then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;
  perform 1 from sbl_private.club_assignments a
    where a.league_id = target_league and a.club_id = target_club and a.user_id = actor_id
      and a.valid_from <= clock_timestamp()
      and (a.valid_until is null or a.valid_until > clock_timestamp()) for share;
  if not found then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;

  update sbl_private.league_clubs c
    set club_revision = c.club_revision + 1
    where c.league_id = target_league and c.id = target_club and c.club_revision = expected_revision
    returning c.club_revision into next_revision;
  return next_revision;
end;
$$;

create function sbl_private.advance_calendar_revision(target_league uuid, expected_revision bigint)
returns bigint language sql volatile security definer set search_path = ''
as $$
  update sbl_private.leagues
    set calendar_revision = calendar_revision + 1
    where id = target_league and calendar_revision = expected_revision
    returning calendar_revision;
$$;

create function sbl_private.post_cash_leg()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update sbl_private.club_balances b
    set cash_minor = b.cash_minor + new.amount_minor
    where b.league_id = new.league_id and b.club_id = new.club_id;
  if not found then
    raise exception 'missing balance for ledger entry' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger post_cash_leg after insert on sbl_private.ledger_entries
  for each row execute function sbl_private.post_cash_leg();

-- Posting happens only for an accepted INSERT. ON CONFLICT DO NOTHING leaves cash intact.
create function sbl_private.reject_ledger_rewrite()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'ledger entries are append-only' using errcode = '55000';
end;
$$;
create trigger reject_ledger_rewrite before update or delete or truncate on sbl_private.ledger_entries
  for each statement execute function sbl_private.reject_ledger_rewrite();

revoke all on all tables in schema sbl_private, sbl_api from public, anon, authenticated, service_role;
revoke all on all functions in schema sbl_private, sbl_api from public, anon, authenticated, service_role;
alter default privileges in schema sbl_private, sbl_api revoke all on tables from public, anon, authenticated, service_role;

do $$
declare relation record;
begin
  for relation in select schemaname, tablename from pg_tables where schemaname in ('sbl_private','sbl_api') loop
    execute format('alter table %I.%I enable row level security', relation.schemaname, relation.tablename);
    execute format('create policy worker_access on %I.%I to sbl_worker using (true) with check (true)',
      relation.schemaname, relation.tablename);
  end loop;
end;
$$;

create policy owner_profile on sbl_api.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy owner_career on sbl_api.careers for select to authenticated using (owner_id = (select auth.uid()));
create policy league_summary_read on sbl_api.league_summaries for select to anon, authenticated
  using (sbl_private.can_read_league(league_id));
create policy league_results_read on sbl_api.league_results for select to anon, authenticated
  using (sbl_private.can_read_league(league_id));
create policy roster_read on sbl_api.club_rosters for select to authenticated using (sbl_private.can_manage_club(league_id,club_id));
create policy finances_read on sbl_api.club_finances for select to authenticated using (sbl_private.can_manage_club(league_id,club_id));
create policy scouting_read on sbl_api.club_scouting for select to authenticated using (sbl_private.can_manage_club(league_id,club_id));

create policy catalog_public_read on sbl_api.catalog_public for select to anon, authenticated using (true);

grant select on sbl_api.league_summaries, sbl_api.league_results, sbl_api.catalog_public to anon, authenticated;
grant select on sbl_api.profiles, sbl_api.careers, sbl_api.club_rosters, sbl_api.club_finances, sbl_api.club_scouting to authenticated;
grant execute on function sbl_private.can_read_league(uuid) to anon, authenticated;
grant execute on function sbl_private.can_manage_club(uuid,uuid) to authenticated;

grant select on all tables in schema sbl_private, sbl_api to sbl_worker;
grant insert on sbl_private.command_receipts, sbl_private.audit_events, sbl_private.ledger_entries to sbl_worker;
grant execute on function sbl_private.advance_club_revision(uuid,uuid,uuid,bigint) to sbl_worker;
grant execute on function sbl_private.advance_calendar_revision(uuid,bigint) to sbl_scheduler;

commit;
