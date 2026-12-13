begin;

create schema sbl_private;
create schema sbl_api;
revoke all on schema sbl_private, sbl_api from public, anon, authenticated, service_role;
create extension if not exists btree_gist with schema extensions;

create table sbl_api.profiles (
  user_id uuid primary key references auth.users(id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table sbl_api.careers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references sbl_api.profiles(user_id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  mode text not null,
  provenance text not null,
  created_at timestamptz not null default now(),
  unique (id, mode, provenance),
  check ((mode = 'competitive' and provenance = 'server')
      or (mode = 'personal' and provenance in ('server', 'local-import')))
);

create table sbl_private.rulesets (
  id text primary key,
  competition_version text not null,
  economy_version text not null,
  engine_version text not null,
  unique (id,engine_version)
);

create table sbl_private.leagues (
  id uuid primary key default gen_random_uuid(),
  career_id uuid not null unique,
  career_mode text generated always as ('competitive'::text) stored,
  career_provenance text generated always as ('server'::text) stored,
  name text not null,
  visibility text not null default 'private' check (visibility in ('private','public')),
  phase text not null check (phase in ('offseason','preparation','league','postseason','complete')),
  calendar_revision bigint not null default 0 check (calendar_revision >= 0),
  virtual_day integer not null check (virtual_day >= 0),
  ruleset_id text not null references sbl_private.rulesets(id),
  foreign key (career_id, career_mode, career_provenance) references sbl_api.careers(id, mode, provenance)
);

create table sbl_private.league_clubs (
  league_id uuid not null references sbl_private.leagues(id),
  id uuid not null default gen_random_uuid(),
  template_id text not null,
  name text not null,
  club_revision bigint not null default 0 check (club_revision >= 0),
  primary key (league_id,id),
  unique (league_id,template_id)
);

create table sbl_private.league_memberships (
  league_id uuid not null references sbl_private.leagues(id),
  user_id uuid not null references sbl_api.profiles(user_id),
  role text not null check (role in ('commissioner','manager','viewer')),
  status text not null default 'active' check (status in ('active','revoked')),
  primary key (league_id,user_id)
);

create index league_memberships_user on sbl_private.league_memberships(user_id,league_id);

create table sbl_private.club_assignments (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null,
  club_id uuid not null,
  user_id uuid not null,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  source text not null,
  check (valid_until is null or valid_until > valid_from),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id),
  foreign key (league_id,user_id) references sbl_private.league_memberships(league_id,user_id)
);

-- Exclude overlapping mandates including scheduled and historical intervals.
alter table sbl_private.club_assignments add constraint one_manager_per_club exclude using gist (
  league_id extensions.gist_uuid_ops with =, club_id extensions.gist_uuid_ops with =,
  tstzrange(valid_from,valid_until,'[)') with &&
);
alter table sbl_private.club_assignments add constraint one_club_per_manager exclude using gist (
  league_id extensions.gist_uuid_ops with =, user_id extensions.gist_uuid_ops with =,
  tstzrange(valid_from,valid_until,'[)') with &&
);

create table sbl_private.league_invites (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references sbl_private.leagues(id),
  club_id uuid,
  token_digest bytea not null unique check (octet_length(token_digest) = 32),
  expires_at timestamptz not null,
  used_by uuid references sbl_api.profiles(user_id),
  used_at timestamptz,
  check ((used_by is null) = (used_at is null) and (used_at is null or used_at < expires_at)),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);

create table sbl_private.seasons (
  league_id uuid not null references sbl_private.leagues(id),
  id uuid not null default gen_random_uuid(),
  season_no integer not null check (season_no > 0),
  first_year integer not null check (first_year >= 2026),
  starts_on integer not null check (starts_on >= 0),
  ends_on integer not null check (ends_on >= starts_on),
  status text not null check (status in ('planned','active','complete','archived')),
  ruleset_id text not null references sbl_private.rulesets(id),
  primary key (league_id,id),
  unique (league_id,season_no),
  unique (league_id,id,ruleset_id),
  unique (league_id,first_year)
);
create unique index one_active_season on sbl_private.seasons(league_id) where status = 'active';

create table sbl_private.catalog_entries (
  id uuid primary key default gen_random_uuid(),
  scope text not null,
  league_id uuid references sbl_private.leagues(id),
  origin_club_id uuid,
  display_name text not null,
  position text not null check (position in ('PG','SG','SF','PF','C')),
  eligibility text not null check (eligibility in ('domestic','foreign','unknown')),
  unique (id,scope),
  unique (id,league_id),
  unique (id,league_id,origin_club_id),
  foreign key (league_id,origin_club_id) references sbl_private.league_clubs(league_id,id),
  check ((scope = 'global' and league_id is null and origin_club_id is null)
      or (scope = 'league' and league_id is not null and origin_club_id is null)
      or (scope = 'academy' and league_id is not null and origin_club_id is not null))
);

create table sbl_private.catalog_ratings (
  catalog_id uuid not null references sbl_private.catalog_entries(id),
  rating_version text not null,
  attributes jsonb not null check (jsonb_typeof(attributes) = 'object'),
  potential smallint not null check (potential between 1 and 99),
  internal_seed bytea check (octet_length(internal_seed) = 32),
  primary key (catalog_id,rating_version)
);

-- A common ownership and scouting target boundary for all three catalog scopes.
create table sbl_private.club_catalog_targets (
  league_id uuid not null,
  club_id uuid not null,
  catalog_id uuid not null,
  catalog_scope text not null,
  catalog_league_id uuid generated always as (case when catalog_scope <> 'global' then league_id end) stored,
  catalog_club_id uuid generated always as (case when catalog_scope = 'academy' then club_id end) stored,
  primary key (league_id,club_id,catalog_id),
  unique (league_id,club_id,catalog_id,catalog_scope),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id),
  foreign key (catalog_id,catalog_scope) references sbl_private.catalog_entries(id,scope),
  foreign key (catalog_id,catalog_league_id) references sbl_private.catalog_entries(id,league_id),
  foreign key (catalog_id,catalog_league_id,catalog_club_id) references sbl_private.catalog_entries(id,league_id,origin_club_id)
);

create table sbl_private.player_instances (
  league_id uuid not null,
  id uuid not null default gen_random_uuid(),
  club_id uuid not null,
  catalog_id uuid not null,
  catalog_scope text not null,
  generation integer not null default 0 check (generation >= 0),
  status text not null check (status in ('academy','active','departed','retired')),
  training_xp bigint not null default 0 check (training_xp >= 0),
  match_xp bigint not null default 0 check (match_xp >= 0),
  fitness smallint not null check (fitness between 0 and 100),
  attributes jsonb not null check (jsonb_typeof(attributes) = 'object'),
  lifecycle jsonb not null default '{}' check (jsonb_typeof(lifecycle) = 'object'),
  primary key (league_id,id),
  unique (league_id,club_id,id),
  unique (league_id,club_id,id,catalog_scope),
  unique (league_id,club_id,catalog_id,generation),
  foreign key (league_id,club_id,catalog_id,catalog_scope) references sbl_private.club_catalog_targets(league_id,club_id,catalog_id,catalog_scope),
  check (status <> 'academy' or catalog_scope = 'academy'),
  check (catalog_scope <> 'academy' or generation = 0)
);

create unique index one_owned_catalog_entry on sbl_private.player_instances(league_id,club_id,catalog_id)
  where status in ('academy','active');

create table sbl_private.academy_programs (
  league_id uuid not null,
  club_id uuid not null,
  level smallint not null check (level between 1 and 5),
  primary key (league_id,club_id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);
create table sbl_private.academy_intakes (
  league_id uuid not null,
  club_id uuid not null,
  season_id uuid not null,
  virtual_day integer not null check (virtual_day >= 0),
  generator_version text not null,
  primary key (league_id,club_id,season_id),
  foreign key (league_id,club_id) references sbl_private.academy_programs(league_id,club_id),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);
create table sbl_private.academy_members (
  league_id uuid not null,
  club_id uuid not null,
  season_id uuid not null,
  player_instance_id uuid not null,
  catalog_scope text generated always as ('academy'::text) stored,
  graduated_on integer check (graduated_on >= 0),
  primary key (league_id,player_instance_id),
  foreign key (league_id,club_id,season_id) references sbl_private.academy_intakes(league_id,club_id,season_id),
  foreign key (league_id,club_id,player_instance_id,catalog_scope) references sbl_private.player_instances(league_id,club_id,id,catalog_scope)
);

create table sbl_private.contract_terms (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  player_instance_id uuid not null,
  effective_from integer not null check (effective_from >= 0),
  effective_until integer not null check (effective_until > effective_from),
  wage_minor bigint not null check (wage_minor >= 0),
  terms_version integer not null check (terms_version > 0),
  primary key (league_id,club_id,id),
  foreign key (league_id,club_id,player_instance_id) references sbl_private.player_instances(league_id,club_id,id),
  exclude using gist (league_id extensions.gist_uuid_ops with =, player_instance_id extensions.gist_uuid_ops with =,
    int4range(effective_from,effective_until,'[)') with &&)
);

create table sbl_private.staff_terms (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  slot text not null,
  staff_catalog_ref text not null,
  effective_from integer not null check (effective_from >= 0),
  effective_until integer not null check (effective_until > effective_from),
  wage_minor bigint not null check (wage_minor >= 0),
  primary key (league_id,club_id,id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id),
  exclude using gist (league_id extensions.gist_uuid_ops with =, club_id extensions.gist_uuid_ops with =,
    slot extensions.gist_text_ops with =, int4range(effective_from,effective_until,'[)') with &&)
);

create table sbl_private.scout_assignments (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  catalog_id uuid not null,
  staff_term_id uuid not null,
  level smallint not null check (level between 0 and 2),
  started_on integer not null check (started_on >= 0),
  due_on integer not null check (due_on > started_on),
  status text not null check (status in ('pending','completed','cancelled')),
  primary key (league_id,club_id,id),
  unique (league_id,club_id,id,catalog_id),
  foreign key (league_id,club_id,catalog_id) references sbl_private.club_catalog_targets(league_id,club_id,catalog_id),
  foreign key (league_id,club_id,staff_term_id) references sbl_private.staff_terms(league_id,club_id,id)
);
create unique index one_pending_scout_report on sbl_private.scout_assignments(league_id,club_id,catalog_id)
  where status = 'pending';

create table sbl_private.scouting_reports (
  league_id uuid not null,
  club_id uuid not null,
  assignment_id uuid not null,
  catalog_id uuid not null,
  evaluated_on integer not null check (evaluated_on >= 0),
  overall_estimate smallint not null check (overall_estimate between 1 and 99),
  potential_low smallint not null check (potential_low between 1 and 99),
  potential_high smallint not null check (potential_high between potential_low and 99),
  primary key (league_id,club_id,assignment_id),
  foreign key (league_id,club_id,assignment_id,catalog_id) references sbl_private.scout_assignments(league_id,club_id,id,catalog_id)
);

create table sbl_private.shortlists (
  league_id uuid not null,
  club_id uuid not null,
  catalog_id uuid not null,
  priority smallint not null check (priority between 1 and 3),
  note text not null default '' check (char_length(note) <= 500),
  primary key (league_id,club_id,catalog_id),
  foreign key (league_id,club_id,catalog_id) references sbl_private.club_catalog_targets(league_id,club_id,catalog_id)
);

create table sbl_private.transfer_offers (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  player_instance_id uuid not null,
  gross_minor bigint not null check (gross_minor > 0),
  fee_minor bigint not null check (fee_minor between 0 and gross_minor),
  offered_on integer not null check (offered_on >= 0),
  expires_on integer not null check (expires_on > offered_on),
  status text not null check (status in ('offered','accepted','rejected','expired')),
  primary key (league_id,id),
  foreign key (league_id,club_id,player_instance_id) references sbl_private.player_instances(league_id,club_id,id)
);
create unique index one_accepted_offer on sbl_private.transfer_offers(league_id,player_instance_id) where status = 'accepted';

create table sbl_private.club_balances (
  league_id uuid not null,
  club_id uuid not null,
  cash_minor bigint not null default 0 check (cash_minor >= 0),
  reserved_minor bigint not null default 0 check (reserved_minor >= 0),
  arrears_minor bigint not null default 0 check (arrears_minor >= 0),
  primary key (league_id,club_id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);
create table sbl_private.ledger_entries (
  league_id uuid not null,
  club_id uuid not null,
  event_id uuid not null,
  leg_no smallint not null check (leg_no >= 0),
  season_id uuid not null,
  virtual_day integer not null check (virtual_day >= 0),
  category text not null check (length(category) > 0),
  currency text not null default 'EUR' check (currency = 'EUR'),
  amount_minor bigint not null check (amount_minor <> 0 and (category <> 'opening' or amount_minor > 0)),
  primary key (league_id,club_id,event_id,leg_no),
  foreign key (league_id,club_id) references sbl_private.club_balances(league_id,club_id),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);
create index ledger_by_season on sbl_private.ledger_entries(league_id,club_id,season_id,virtual_day);
create unique index one_opening_balance on sbl_private.ledger_entries(league_id,club_id) where category = 'opening';

create table sbl_private.wage_dues (
  league_id uuid not null,
  club_id uuid not null,
  id uuid not null default gen_random_uuid(),
  player_term_id uuid,
  staff_term_id uuid,
  due_on integer not null check (due_on >= 0),
  due_minor bigint not null check (due_minor > 0),
  paid_minor bigint not null default 0 check (paid_minor between 0 and due_minor),
  primary key (league_id,club_id,id),
  unique (league_id,club_id,player_term_id,due_on),
  unique (league_id,club_id,staff_term_id,due_on),
  check (num_nonnulls(player_term_id,staff_term_id) = 1),
  foreign key (league_id,club_id,player_term_id) references sbl_private.contract_terms(league_id,club_id,id),
  foreign key (league_id,club_id,staff_term_id) references sbl_private.staff_terms(league_id,club_id,id)
);
create index wage_dues_unpaid on sbl_private.wage_dues(league_id,club_id,due_on) where paid_minor < due_minor;

create table sbl_private.rounds (
  league_id uuid not null,
  season_id uuid not null,
  id uuid not null default gen_random_uuid(),
  phase text not null check (phase in ('preparation','league','play_in','playoff')),
  round_no integer not null check (round_no > 0),
  virtual_day integer not null check (virtual_day >= 0),
  locks_at timestamptz not null,
  primary key (league_id,season_id,id),
  unique (league_id,season_id,phase,round_no),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);
create table sbl_private.fixtures (
  league_id uuid not null,
  season_id uuid not null,
  id uuid not null default gen_random_uuid(),
  round_id uuid not null,
  home_club_id uuid not null,
  away_club_id uuid not null,
  primary key (league_id,season_id,id),
  unique (league_id,season_id,id,home_club_id,away_club_id),
  unique (league_id,season_id,round_id,home_club_id,away_club_id),
  foreign key (league_id,season_id,round_id) references sbl_private.rounds(league_id,season_id,id),
  foreign key (league_id,home_club_id) references sbl_private.league_clubs(league_id,id),
  foreign key (league_id,away_club_id) references sbl_private.league_clubs(league_id,id),
  check (home_club_id <> away_club_id)
);

create table sbl_private.fixture_sides (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  home_club_id uuid not null,
  away_club_id uuid not null,
  is_home boolean not null,
  club_id uuid generated always as (case when is_home then home_club_id else away_club_id end) stored,
  primary key (league_id,season_id,fixture_id,club_id),
  foreign key (league_id,season_id,fixture_id,home_club_id,away_club_id)
    references sbl_private.fixtures(league_id,season_id,id,home_club_id,away_club_id)
);

create table sbl_private.lineup_submissions (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  club_id uuid not null,
  version bigint not null check (version >= 0),
  submitted_by uuid not null,
  submitted_at timestamptz not null default now(),
  lineup jsonb not null check (jsonb_typeof(lineup) = 'object'),
  primary key (league_id,season_id,fixture_id,club_id,version),
  foreign key (league_id,season_id,fixture_id,club_id) references sbl_private.fixture_sides(league_id,season_id,fixture_id,club_id),
  foreign key (league_id,submitted_by) references sbl_private.league_memberships(league_id,user_id)
);
create table sbl_private.locked_lineups (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  club_id uuid not null,
  submitted_version bigint,
  snapshot jsonb check (jsonb_typeof(snapshot) = 'object'),
  default_reason text check (length(btrim(default_reason)) > 0),
  digest bytea not null check (octet_length(digest) = 32),
  primary key (league_id,season_id,fixture_id,club_id),
  check (num_nonnulls(snapshot,default_reason) = 1),
  check (submitted_version is null or snapshot is not null),
  foreign key (league_id,season_id,fixture_id,club_id) references sbl_private.fixture_sides(league_id,season_id,fixture_id,club_id),
  foreign key (league_id,season_id,fixture_id,club_id,submitted_version)
    references sbl_private.lineup_submissions(league_id,season_id,fixture_id,club_id,version)
);
create table sbl_private.match_results (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  home_club_id uuid not null,
  away_club_id uuid not null,
  home_score integer not null check (home_score >= 0),
  away_score integer not null check (away_score >= 0),
  administrative boolean not null default false,
  ruleset_id text not null references sbl_private.rulesets(id),
  engine_version text not null,
  input_digest bytea not null check (octet_length(input_digest) = 32),
  internal_seed bytea not null check (octet_length(internal_seed) = 32),
  primary key (league_id,season_id,fixture_id),
  foreign key (league_id,season_id,ruleset_id) references sbl_private.seasons(league_id,id,ruleset_id),
  foreign key (ruleset_id,engine_version) references sbl_private.rulesets(id,engine_version),
  foreign key (league_id,season_id,fixture_id,home_club_id,away_club_id)
    references sbl_private.fixtures(league_id,season_id,id,home_club_id,away_club_id),
  foreign key (league_id,season_id,fixture_id,home_club_id) references sbl_private.locked_lineups(league_id,season_id,fixture_id,club_id),
  foreign key (league_id,season_id,fixture_id,away_club_id) references sbl_private.locked_lineups(league_id,season_id,fixture_id,club_id)
);
create table sbl_private.match_player_lines (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  player_instance_id uuid not null,
  club_id uuid not null,
  statistics jsonb not null check (jsonb_typeof(statistics) = 'object'),
  primary key (league_id,season_id,fixture_id,player_instance_id),
  foreign key (league_id,season_id,fixture_id) references sbl_private.match_results(league_id,season_id,fixture_id),
  foreign key (league_id,season_id,fixture_id,club_id) references sbl_private.fixture_sides(league_id,season_id,fixture_id,club_id),
  foreign key (league_id,club_id,player_instance_id) references sbl_private.player_instances(league_id,club_id,id)
);
create table sbl_private.season_archives (
  league_id uuid not null,
  season_id uuid not null,
  revision bigint not null check (revision > 0),
  format_version integer not null check (format_version > 0),
  object_key text not null unique,
  byte_size bigint not null check (byte_size > 0),
  digest bytea not null check (octet_length(digest) = 32),
  sealed_at timestamptz not null default now(),
  primary key (league_id,season_id,revision),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id)
);
create table sbl_private.replay_objects (
  league_id uuid not null,
  season_id uuid not null,
  fixture_id uuid not null,
  object_key text not null unique,
  byte_size bigint not null check (byte_size > 0),
  status text not null check (status in ('pending','ready')),
  digest bytea not null check (octet_length(digest) = 32),
  primary key (league_id,season_id,fixture_id),
  foreign key (league_id,season_id,fixture_id) references sbl_private.match_results(league_id,season_id,fixture_id)
);

create table sbl_private.command_receipts (
  league_id uuid not null,
  actor_id uuid not null,
  request_id text not null check (char_length(btrim(request_id)) between 1 and 512),
  club_id uuid not null,
  command_version integer not null check (command_version > 0),
  input_digest bytea not null check (octet_length(input_digest) = 32),
  expected_revision bigint not null check (expected_revision between 0 and 9223372036854775806),
  committed_revision bigint not null check (committed_revision = expected_revision + 1),
  result_code text not null,
  created_at timestamptz not null default now(),
  primary key (league_id,actor_id,request_id),
  unique (league_id,club_id,committed_revision),
  foreign key (league_id,actor_id) references sbl_private.league_memberships(league_id,user_id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);

create table sbl_private.scheduled_jobs (
  league_id uuid not null,
  season_id uuid not null,
  job_key text not null check (length(btrim(job_key)) > 0),
  status text not null check (status in ('pending','leased','complete','failed')),
  next_run_at timestamptz not null,
  lease_expires_at timestamptz,
  lease_token uuid,
  attempts integer not null default 0 check (attempts >= 0),
  primary key (league_id,season_id,job_key),
  foreign key (league_id,season_id) references sbl_private.seasons(league_id,id),
  check ((status = 'leased') = (lease_token is not null) and (status = 'leased') = (lease_expires_at is not null))
);
create index scheduled_jobs_due on sbl_private.scheduled_jobs(status,next_run_at,league_id);
create table sbl_private.outbox (
  league_id uuid not null references sbl_private.leagues(id),
  event_id uuid not null,
  event_type text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  delivered_at timestamptz check (delivered_at >= created_at),
  primary key (league_id,event_id)
);
create index outbox_undelivered on sbl_private.outbox(created_at) where delivered_at is null;

create table sbl_private.audit_events (
  league_id uuid not null references sbl_private.leagues(id),
  id uuid not null default gen_random_uuid(),
  actor_id uuid references sbl_api.profiles(user_id),
  club_id uuid,
  action text not null,
  occurred_at timestamptz not null default now(),
  primary key (league_id,id),
  foreign key (league_id,club_id) references sbl_private.league_clubs(league_id,id)
);

commit;
