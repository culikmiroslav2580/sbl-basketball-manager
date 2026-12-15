begin;

alter table sbl_private.league_memberships
  add column public_id uuid not null default gen_random_uuid(),
  add unique (league_id,public_id);
alter table sbl_private.club_assignments add column ready boolean not null default false;
alter table sbl_private.league_invites
  add column public_id uuid not null default gen_random_uuid(),
  add column created_at timestamptz not null default clock_timestamp(),
  add column revoked_at timestamptz,
  add unique (league_id,public_id),
  add check (used_at is null or revoked_at is null);
create index lobby_invites_open on sbl_private.league_invites(league_id,expires_at)
  where used_at is null and revoked_at is null;
alter table sbl_private.audit_events add column subject_user_id uuid references sbl_api.profiles(user_id);

create table sbl_private.league_lobby_settings (
  league_id uuid primary key references sbl_private.leagues(id),
  proposed_start timestamptz not null,
  hours_per_day smallint not null check (hours_per_day in (6,12,24))
);
alter table sbl_private.league_lobby_settings enable row level security;
revoke all on sbl_private.league_lobby_settings from public,anon,authenticated,service_role;

create role sbl_lobby nologin noinherit nobypassrls;
grant usage on schema sbl_private,sbl_api to sbl_lobby;
grant select(id,public_id,name,visibility) on sbl_private.leagues to sbl_lobby;
grant select(league_id,id,public_id,name,template_id) on sbl_private.league_clubs to sbl_lobby;
grant select(user_id,display_name) on sbl_api.profiles to sbl_lobby;
grant select(league_id) on sbl_private.season_clocks to sbl_lobby;
grant select on sbl_private.league_memberships,sbl_private.club_assignments,
  sbl_private.league_invites,sbl_private.league_lobby_settings to sbl_lobby;
grant insert(league_id,user_id,role) on sbl_private.league_memberships to sbl_lobby;
grant update(role) on sbl_private.league_memberships to sbl_lobby;
grant insert(league_id,club_id,user_id,valid_from,source),
  update(valid_until,ready) on sbl_private.club_assignments to sbl_lobby;
grant insert(league_id,club_id,token_digest,expires_at),
  update(used_by,used_at,revoked_at) on sbl_private.league_invites to sbl_lobby;
grant insert,update(proposed_start,hours_per_day) on sbl_private.league_lobby_settings to sbl_lobby;
grant insert(league_id,actor_id,club_id,action,subject_user_id) on sbl_private.audit_events to sbl_lobby;

create policy lobby_read on sbl_private.leagues for select to sbl_lobby using (visibility='private');
create policy lobby_read on sbl_private.league_clubs for select to sbl_lobby using (true);
create policy lobby_read on sbl_api.profiles for select to sbl_lobby using (true);
create policy lobby_read on sbl_private.season_clocks for select to sbl_lobby using (true);
create policy lobby_members on sbl_private.league_memberships to sbl_lobby using (true) with check (true);
create policy lobby_assignments on sbl_private.club_assignments to sbl_lobby using (true) with check (true);
create policy lobby_invites on sbl_private.league_invites to sbl_lobby using (true) with check (true);
create policy lobby_settings on sbl_private.league_lobby_settings to sbl_lobby using (true) with check (true);
create policy lobby_audit on sbl_private.audit_events for insert to sbl_lobby with check (true);

-- Use the same league row and lock order as commands and the scheduler.
create function sbl_private.lock_league_lobby(public_ref uuid) returns uuid
language sql volatile security definer set search_path = '' as $$
  select id from sbl_private.leagues where public_id=public_ref and visibility='private' for update;
$$;
revoke all on function sbl_private.lock_league_lobby(uuid) from public,anon,authenticated,service_role;
grant execute on function sbl_private.lock_league_lobby(uuid) to sbl_lobby;

commit;
