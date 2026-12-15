begin;

-- Keep the existing lock order for membership revocation and scheduling.
-- Check the time interval again after any wait for the club row, before
-- the caller can read a stored receipt or advance the revision.
create or replace function sbl_private.lock_command_mandate(
  target_league uuid, target_club uuid, actor_id uuid
) returns void language plpgsql volatile security definer set search_path = ''
as $$
declare mandate_end timestamptz;
begin
  perform 1 from sbl_private.leagues l where l.id = target_league for share;
  perform 1 from sbl_private.league_memberships m
    where m.league_id = target_league and m.user_id = actor_id
      and m.status = 'active' and m.role in ('manager','commissioner') for share;
  if not found then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;
  select a.valid_until into mandate_end from sbl_private.club_assignments a
    where a.league_id = target_league and a.club_id = target_club and a.user_id = actor_id
      and a.valid_from <= clock_timestamp()
      and (a.valid_until is null or a.valid_until > clock_timestamp()) for share;
  if not found then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;
  perform 1 from sbl_private.league_clubs c
    where c.league_id = target_league and c.id = target_club for update;
  if not found or mandate_end <= clock_timestamp() then
    raise exception 'club command is not authorized' using errcode = '42501';
  end if;
end;
$$;

-- Club commands need the published score for competition and accounting.
-- Locked inputs, replays, match seeds and unrelated sensitive tables are
-- unnecessary for this service.
revoke select on sbl_private.match_results,sbl_private.catalog_ratings,
  sbl_private.locked_lineups,sbl_private.season_archives,sbl_private.league_invites from sbl_worker;
grant select(league_id,season_id,fixture_id,home_score,away_score,administrative)
  on sbl_private.match_results to sbl_worker;

commit;
