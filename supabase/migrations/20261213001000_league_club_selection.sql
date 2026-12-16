begin;

-- Keep previously issued links usable and remove their club reservation.
update sbl_private.league_invites set club_id=null
  where used_at is null and revoked_at is null and club_id is not null;
revoke insert(club_id) on sbl_private.league_invites from sbl_lobby;

create table sbl_private.league_ai_clubs (
  league_id uuid not null,
  club_id uuid not null,
  season_id uuid not null,
  primary key (league_id,club_id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id),
  foreign key (league_id,season_id) references sbl_private.season_clocks(league_id,season_id)
);
alter table sbl_private.league_ai_clubs enable row level security;
revoke all on sbl_private.league_ai_clubs from public,anon,authenticated,service_role;
grant select on sbl_private.league_ai_clubs to sbl_lobby;
create policy lobby_ai_clubs on sbl_private.league_ai_clubs for select to sbl_lobby using (true);

create function sbl_private.assign_ai_clubs_at_start() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from sbl_private.leagues where id=new.league_id for update;
  insert into sbl_private.league_ai_clubs(league_id,club_id,season_id)
    select c.league_id,c.id,new.season_id from sbl_private.league_clubs c
    where c.league_id=new.league_id and not exists(
      select 1 from sbl_private.club_assignments a
      join sbl_private.league_memberships m on (m.league_id,m.user_id)=(a.league_id,a.user_id)
      where (a.league_id,a.club_id)=(c.league_id,c.id)
        and m.status='active' and m.role in ('commissioner','manager')
        and a.valid_from<=new.starts_at and (a.valid_until is null or a.valid_until>new.starts_at)
    ) on conflict (league_id,club_id) do nothing;
  return new;
end;
$$;
revoke all on function sbl_private.assign_ai_clubs_at_start() from public,anon,authenticated,service_role;
create trigger assign_ai_clubs_at_start after insert on sbl_private.season_clocks
  for each row execute function sbl_private.assign_ai_clubs_at_start();

commit;
