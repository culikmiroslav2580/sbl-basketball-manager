begin;

-- A single pilot club per league stores a CampaignCareer snapshot. The
-- deferred references require revision and ledger cash to agree at commit.
alter table sbl_private.leagues add unique (id,career_id);
alter table sbl_private.league_clubs add unique (league_id,id,template_id);
alter table sbl_private.league_clubs add unique (league_id,id,club_revision);
alter table sbl_private.club_balances add unique (league_id,club_id,cash_minor);

create table sbl_private.club_command_states (
  league_id uuid primary key,
  club_id uuid not null,
  season_id uuid not null,
  state jsonb not null check (jsonb_typeof(state) = 'object'
    and (state->>'mode') is not distinct from 'campaign'
    and (state->>'version') is not distinct from '3'),
  career_id uuid generated always as ((state->>'careerId')::uuid) stored not null,
  template_id text generated always as (state->>'clubId') stored not null,
  revision bigint generated always as ((state->>'revision')::bigint) stored not null,
  cash_minor bigint generated always as ((state->>'budgetEur')::bigint * 100) stored not null,
  foreign key (league_id,career_id) references sbl_private.leagues(id,career_id),
  foreign key (league_id,club_id,template_id) references sbl_private.league_clubs(league_id,id,template_id),
  foreign key (league_id,club_id,revision) references sbl_private.league_clubs(league_id,id,club_revision)
    deferrable initially deferred,
  foreign key (league_id,club_id,cash_minor) references sbl_private.club_balances(league_id,club_id,cash_minor)
    deferrable initially deferred,
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);

alter table sbl_private.command_receipts add column ledger_event_id uuid unique;

alter table sbl_private.outbox
  add column actor_id uuid,
  add column request_id text,
  add column ordinal smallint check (ordinal >= 0),
  add check (num_nonnulls(actor_id,request_id,ordinal) in (0,3)),
  add unique (league_id,actor_id,request_id,ordinal),
  add foreign key (league_id,actor_id,request_id)
    references sbl_private.command_receipts(league_id,actor_id,request_id);

-- Authorization must precede both receipt reads and changes. Holding the
-- league, membership, assignment and club in that order serializes revocation
-- and simultaneous writes. FOR UPDATE on the club does not change revision.
create function sbl_private.lock_command_mandate(
  target_league uuid, target_club uuid, actor_id uuid
) returns void language plpgsql volatile security definer set search_path = ''
as $$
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
  perform 1 from sbl_private.league_clubs c
    where c.league_id = target_league and c.id = target_club for update;
  if not found then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;
end;
$$;

create or replace function sbl_private.advance_club_revision(
  target_league uuid, target_club uuid, actor_id uuid, expected_revision bigint
) returns bigint language plpgsql volatile security definer set search_path = ''
as $$
declare next_revision bigint;
begin
  perform sbl_private.lock_command_mandate(target_league,target_club,actor_id);
  update sbl_private.league_clubs c
    set club_revision = c.club_revision + 1
    where c.league_id = target_league and c.id = target_club and c.club_revision = expected_revision
    returning c.club_revision into next_revision;
  return next_revision;
end;
$$;

revoke all on sbl_private.club_command_states from public, anon, authenticated, service_role;
revoke all on function sbl_private.lock_command_mandate(uuid,uuid,uuid) from public, anon, authenticated, service_role;
alter table sbl_private.club_command_states enable row level security;
create policy worker_access on sbl_private.club_command_states to sbl_worker using (true) with check (true);
grant select, update(state) on sbl_private.club_command_states to sbl_worker;
grant update(reserved_minor,arrears_minor) on sbl_private.club_balances to sbl_worker;
grant insert on sbl_private.outbox to sbl_worker;
grant execute on function sbl_private.lock_command_mandate(uuid,uuid,uuid) to sbl_worker;

commit;
