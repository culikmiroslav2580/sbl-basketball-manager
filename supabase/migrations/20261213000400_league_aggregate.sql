begin;

create table sbl_private.league_command_contexts (
  league_id uuid primary key references sbl_private.leagues(id),
  catalog_version text not null,
  generation jsonb,
  started_at timestamptz not null,
  preparation_days integer[] not null check (cardinality(preparation_days) > 0),
  check (generation is null or jsonb_typeof(generation) = 'object')
);

-- 8.4.1 processed preparation commands only. Abort rather than discard an
-- unexpected world with played matches or history from outside that pilot.
do $$
begin
  if exists (
    select 1 from sbl_private.club_command_states p
    join sbl_private.leagues l on l.id=p.league_id
    join sbl_private.seasons s on (s.league_id,s.id)=(p.league_id,p.season_id)
    join sbl_private.rulesets r on r.id=s.ruleset_id
    where p.state ?| array['league','postseason','simulation','playerMarket','seasonAccounting','seasonOpening','standingsSeed']
      or coalesce(p.state #> '{world,games}','[]'::jsonb) <> '[]'
      or p.state->>'economyRules' is distinct from '2'
      or r.economy_version <> 'economy2'
      or (p.state #>> '{calendar,day}')::integer is distinct from l.virtual_day
      or not exists (
        select 1 from sbl_private.ledger_entries e
        where (e.league_id,e.club_id)=(p.league_id,p.club_id) and e.category='opening'
          and e.amount_minor=(p.state->>'initialBudgetEur')::bigint * 100
      )
  ) then
    raise exception 'Unsupported pilot state for league aggregate migration';
  end if;
end;
$$;

insert into sbl_private.league_command_contexts(league_id,catalog_version,generation,started_at,preparation_days)
select league_id,state->>'catalogVersion',state->'generation',(state->>'startedAt')::timestamptz,
  array(select jsonb_array_elements_text(state #> '{calendar,matchDays}')::integer)
from sbl_private.club_command_states;

alter table sbl_private.club_command_states
  drop constraint club_command_states_pkey,
  drop column season_id,
  drop column career_id,
  drop column template_id,
  drop column revision,
  drop column cash_minor,
  add primary key (league_id,club_id),
  add foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id),
  add foreign key (league_id) references sbl_private.league_command_contexts(league_id);

-- Existing check required a whole CampaignCareer. Replace it with a closed
-- set of club-local fields so an accidental world, budget or calendar copy fails.
alter table sbl_private.club_command_states drop constraint club_command_states_state_check;
update sbl_private.club_command_states
set state = (state - array[
  'version','mode','careerId','name','clubId','season','budgetEur','initialBudgetEur','revision',
  'startedAt','catalogVersion','economyRules','generation','transactions','calendar','world'
]) || jsonb_build_object('teamEnergy',state #> '{calendar,teamEnergy}');

alter table sbl_private.club_command_states add check (
  jsonb_typeof(state) = 'object'
  and state ?& array['teamEnergy','contracts','confirmedMatchday']
  and jsonb_typeof(state->'contracts') = 'array'
  and jsonb_typeof(state->'confirmedMatchday') = 'array'
  and (state - array[
    'teamEnergy','contracts','departed','confirmedMatchday','tactics','payroll','commercial',
    'transferStartDay','lifecycleStart','development','academy','scouting','staff','economy','condition'
  ]) = '{}'::jsonb
);
alter table sbl_private.league_clubs drop constraint league_clubs_league_id_id_club_revision_key;
alter table sbl_private.club_balances drop constraint club_balances_league_id_club_id_cash_minor_key;

alter table sbl_private.command_receipts add column expected_calendar_revision bigint
  check (expected_calendar_revision >= 0);

create table sbl_private.league_initializations (
  owner_id uuid not null references sbl_api.profiles(user_id),
  request_id uuid not null,
  input_digest bytea not null check (octet_length(input_digest)=32),
  league_id uuid not null unique references sbl_private.leagues(id) deferrable initially deferred,
  primary key (owner_id,request_id)
);

create role sbl_provisioner nologin noinherit nobypassrls;
revoke all on sbl_private.league_command_contexts,sbl_private.league_initializations
  from public,anon,authenticated,service_role;
grant usage on schema sbl_api,sbl_private to sbl_provisioner;
alter table sbl_private.league_command_contexts enable row level security;
alter table sbl_private.league_initializations enable row level security;
create policy worker_read on sbl_private.league_command_contexts for select to sbl_worker using (true);
grant select on sbl_private.league_command_contexts to sbl_worker;

do $$
declare relation text;
begin
  foreach relation in array array[
    'sbl_api.careers','sbl_private.leagues','sbl_private.seasons','sbl_private.league_clubs',
    'sbl_private.league_memberships','sbl_private.club_balances','sbl_private.ledger_entries',
    'sbl_private.league_command_contexts','sbl_private.club_command_states','sbl_private.league_initializations'
  ] loop
    execute format('create policy provision_league on %s for insert to sbl_provisioner with check (true)',relation);
    execute format('grant insert on %s to sbl_provisioner',relation);
  end loop;
  foreach relation in array array['sbl_private.leagues','sbl_private.league_clubs','sbl_private.league_initializations'] loop
    execute format('create policy read_initialization on %s for select to sbl_provisioner using (true)',relation);
    execute format('grant select on %s to sbl_provisioner',relation);
  end loop;
end;
$$;

insert into sbl_private.rulesets values ('sbl-league-aggregate-v1','competition1','economy2','sbl-match-0.3');

commit;
