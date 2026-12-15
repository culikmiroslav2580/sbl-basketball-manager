begin;

-- Account screens use the verified server identity. Competitive reads use DTOs.
revoke select on sbl_api.careers,sbl_api.league_summaries,sbl_api.league_results,
  sbl_api.club_rosters,sbl_api.club_finances,sbl_api.club_scouting from anon,authenticated;

create role sbl_account nologin noinherit nobypassrls;
grant usage on schema sbl_private to sbl_account;

create table sbl_private.online_sessions (
  cookie_digest bytea primary key check (octet_length(cookie_digest)=32),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('account','recovery')),
  tokens bytea not null,
  expires_at timestamptz not null
);
create index online_sessions_user on sbl_private.online_sessions(user_id);
create index online_sessions_expiry on sbl_private.online_sessions(expires_at);

create table sbl_private.online_auth_limits (
  subject bytea not null check (octet_length(subject)=32),
  window_no bigint not null,
  hits integer not null check (hits>0),
  primary key (subject,window_no)
);
create index online_auth_limits_window on sbl_private.online_auth_limits(window_no);
alter table sbl_private.online_sessions enable row level security;
alter table sbl_private.online_auth_limits enable row level security;
revoke all on sbl_private.online_sessions,sbl_private.online_auth_limits from public,anon,authenticated,service_role;
create policy account_session on sbl_private.online_sessions to sbl_account using (true) with check (true);
create policy account_limit on sbl_private.online_auth_limits to sbl_account using (true) with check (true);
grant select,insert,delete,update(tokens) on sbl_private.online_sessions to sbl_account;
grant select,insert,update(hits) on sbl_private.online_auth_limits to sbl_account;

create function sbl_private.ensure_confirmed_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nickname text;
begin
  if new.email_confirmed_at is not null then
    nickname := btrim(new.raw_user_meta_data->>'nickname');
    if nickname is null or char_length(nickname) not between 2 and 40 or nickname ~ '[[:cntrl:]]' then
      nickname := 'Manažér';
    end if;
    insert into sbl_api.profiles(user_id,display_name,created_at)
      values(new.id,nickname,coalesce(new.created_at,statement_timestamp())) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function sbl_private.ensure_confirmed_profile() from public,anon,authenticated,service_role;
create trigger sbl_confirmed_profile after insert or update of email_confirmed_at on auth.users
  for each row execute function sbl_private.ensure_confirmed_profile();

insert into sbl_api.profiles(user_id,display_name,created_at)
  select id,'Manažér',coalesce(created_at,statement_timestamp()) from auth.users
  where email_confirmed_at is not null on conflict (user_id) do nothing;

-- Supabase access JWTs can outlive logout. This query requires a still-active
-- Auth session, the same user and a confirmed, non-banned account.
create function sbl_private.active_online_account(p_user uuid,p_session uuid)
returns table (id uuid,nickname text,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id,p.display_name,p.created_at
    from auth.sessions s join auth.users u on u.id=s.user_id
    join sbl_api.profiles p on p.user_id=u.id
    where s.id=p_session and s.user_id=p_user and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
      and (s.not_after is null or s.not_after>statement_timestamp());
$$;
revoke all on function sbl_private.active_online_account(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function sbl_private.active_online_account(uuid,uuid) to sbl_account;

commit;
