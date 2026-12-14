#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
mode=${1:-postgres}

if [[ $mode == supabase ]]; then
  # The CLI resolves this local container name from the committed project_id.
  # Fixtures are rolled back. No URL or project credential is accepted.
  {
    printf 'begin;\n'
    cat supabase/tests/fixtures.sql supabase/tests/rls-and-integrity.sql
    printf 'rollback;\n'
  } | docker exec -i supabase_db_sbl-basketball-manager psql -U postgres -Xqt -v ON_ERROR_STOP=1 -f - | sed -n '/^PASS/p'
  node scripts/check-database-api.mjs
  exit
fi
if [[ $mode != postgres && $mode != postgrest && $mode != commands && $mode != scheduler && $mode != reads ]]; then
  printf 'Usage: %s [postgres|postgrest|supabase|commands|scheduler|reads]\n' "$0" >&2
  exit 2
fi

scratch=$(mktemp -d)
container="sbl-db-test-${scratch##*.}"
network=none
cleanup() {
  if [[ $mode == postgrest ]]; then
    docker rm -f "$container-api" >/dev/null 2>&1 || true
  fi
  docker rm -f "$container" >/dev/null 2>&1 || true
  if [[ $mode == postgrest ]]; then
    docker network rm "$network" >/dev/null 2>&1 || true
  fi
  rm -r -- "$scratch"
}
trap cleanup EXIT
if [[ $mode == postgrest ]]; then
  network="$container-net"
  docker network create "$network" >/dev/null
fi
database_options=(-e POSTGRES_HOST_AUTH_METHOD=trust)
if [[ $mode == commands || $mode == scheduler || $mode == reads ]]; then
  network=bridge
  password=$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')
  database_options=(-p 127.0.0.1::5432 -e "POSTGRES_PASSWORD=$password" -e POSTGRES_HOST_AUTH_METHOD=scram-sha-256)
fi
docker run --rm -d --network "$network" --name "$container" "${database_options[@]}" postgres:17-alpine >/dev/null
db() {
  docker exec -i "$container" psql -U postgres -Xqt -v ON_ERROR_STOP=1 "$@"
}
for ((attempt=0; attempt<60; attempt++)); do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 0.25
done
db -c 'select version()'
db -f - < supabase/tests/bootstrap-postgresql.sql
for migration in supabase/migrations/*.sql; do db -f - < "$migration"; done
{
  printf 'begin;\n'
  cat supabase/tests/fixtures.sql supabase/tests/rls-and-integrity.sql
  printf 'rollback;\n'
} | db -f - | sed -n '/^PASS/p'
db -f - < supabase/tests/fixtures.sql

if [[ $mode == commands || $mode == scheduler || $mode == reads ]]; then
  gateway=$(docker port "$container" 5432/tcp)
  suite=scripts/check-command-transactions.mjs
  if [[ $mode == scheduler ]]; then suite=scripts/check-league-scheduler.mjs; fi
  if [[ $mode == reads ]]; then suite=scripts/check-read-models.mjs; fi
  SBL_TEST_DB_PORT="${gateway##*:}" SBL_TEST_DB_PASSWORD="$password" node --test "$suite"
  exit
fi

if [[ $mode == postgrest ]]; then
  db -c 'create role sbl_api_test login noinherit; grant anon, authenticated to sbl_api_test'
  jwt_secret=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
  docker run --rm -d --network "$network" --name "$container-api" -p 127.0.0.1::3000 \
    -e "PGRST_DB_URI=postgresql://sbl_api_test@$container/postgres" \
    -e PGRST_DB_SCHEMAS=sbl_api -e PGRST_DB_ANON_ROLE=anon -e "PGRST_JWT_SECRET=$jwt_secret" \
    postgrest/postgrest:v14.3 >/dev/null
  gateway=$(docker port "$container-api" 3000/tcp)
  SBL_TEST_API_PORT="${gateway##*:}" SBL_TEST_JWT_SECRET="$jwt_secret" node scripts/check-database-api.mjs postgrest
  exit
fi

# Hold a named advisory lock in a dedicated connection. Synchronize on the
# contenders' actual PostgreSQL lock waits rather than a guessed race window.
coproc GATE { db -At; }
exec {gate_in}>&"${GATE[1]}"
exec {gate_out}<&"${GATE[0]}"
gate() {
  printf '%s; select %s;\n' "$1" "'$2'" >&"$gate_in"
  local line
  while read -r -t 10 -u "$gate_out" line; do
    if [[ $line == "$2" ]]; then return; fi
  done
  printf 'Test gate failed: %s\n' "$2" >&2
  exit 1
}
await_lock() {
  local name=$1
  for ((attempt=0; attempt<80; attempt++)); do
    if [[ $(db -Atc "select exists (select 1 from pg_stat_activity where application_name = '$name' and wait_event_type = 'Lock')") == t ]]; then
      return
    fi
    sleep 0.1
  done
  printf 'Expected PostgreSQL lock wait for %s\n' "$name" >&2
  cat "$scratch"/*.log >&2
  exit 1
}

gate 'select pg_advisory_lock(83001)' held
db -f - >"$scratch/winner.log" 2>&1 <<'SQL' &
set application_name = 'sbl-winner';
begin;
set local role sbl_worker;
select sbl_private.advance_club_revision('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000031',
 '00000000-0000-4000-8000-000000000001',0) as next_revision \gset
insert into sbl_private.command_receipts(league_id,actor_id,request_id,club_id,command_version,input_digest,expected_revision,committed_revision,result_code)
 values ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','race',
 '00000000-0000-4000-8000-000000000031',1,decode(repeat('12',32),'hex'),0,:next_revision,'committed');
insert into sbl_private.ledger_entries(league_id,club_id,event_id,leg_no,season_id,virtual_day,category,amount_minor)
 values ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000083',
 0,'00000000-0000-4000-8000-000000000041',20400,'fixture',-101);
select pg_advisory_xact_lock(83001);
commit;
SQL
winner=$!
await_lock sbl-winner
db -Atf - >"$scratch/stale.log" 2>&1 <<'SQL' &
set application_name = 'sbl-stale';
set role sbl_worker;
select (sbl_private.advance_club_revision('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000031',
 '00000000-0000-4000-8000-000000000001',0) is null)::text;
SQL
stale=$!
await_lock sbl-stale
# A different league (even with the same club UUID) is free to progress.
db -Atf - >"$scratch/independent.log" <<'SQL'
set statement_timeout = '3s';
set role sbl_worker;
select sbl_private.advance_club_revision('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000031',
 '00000000-0000-4000-8000-000000000003',0);
SQL
grep -qx '1' "$scratch/independent.log"
gate 'select pg_advisory_unlock(83001)' released
wait "$winner" || { cat "$scratch/winner.log" >&2; exit 1; }
wait "$stale" || { cat "$scratch/stale.log" >&2; exit 1; }
grep -qx true "$scratch/stale.log"
printf 'PASS concurrent CAS, atomic finance and receipt, independent league progress\n'

# An uncommitted revocation holds the row lock. After the revocation wins, the
# waiting command must not receive a new revision or change any other record.
gate 'select pg_advisory_lock(83002)' held
db -f - >"$scratch/revoke.log" 2>&1 <<'SQL' &
set application_name = 'sbl-revoke';
begin;
update sbl_private.league_memberships set status = 'revoked'
where league_id = '00000000-0000-4000-8000-000000000021' and user_id = '00000000-0000-4000-8000-000000000001';
select pg_advisory_xact_lock(83002);
commit;
SQL
revocation=$!
await_lock sbl-revoke
db -f - >"$scratch/revoked-command.log" 2>&1 <<'SQL' &
set application_name = 'sbl-revoked';
set role sbl_worker;
do $$
begin
  perform sbl_private.advance_club_revision('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000031',
   '00000000-0000-4000-8000-000000000001',1);
  raise exception 'revoked command succeeded';
exception when insufficient_privilege then
  raise notice 'revocation took precedence';
end
$$;
SQL
revoked=$!
await_lock sbl-revoked
gate 'select pg_advisory_unlock(83002)' released
wait "$revocation" || { cat "$scratch/revoke.log" >&2; exit 1; }
wait "$revoked" || { cat "$scratch/revoked-command.log" >&2; exit 1; }
grep -q 'revocation took precedence' "$scratch/revoked-command.log"
printf '%s\n' '\q' >&"$gate_in"

db -f - <<'SQL'
do $$
begin
  if (select count(*) from sbl_private.command_receipts) <> 1
  or (select count(*) from sbl_private.ledger_entries) <> 4
  or (select cash_minor from sbl_private.club_balances where league_id = '00000000-0000-4000-8000-000000000021'
      and club_id = '00000000-0000-4000-8000-000000000031') <> 74999899
  or (select club_revision from sbl_private.league_clubs where league_id = '00000000-0000-4000-8000-000000000021'
      and id = '00000000-0000-4000-8000-000000000031') <> 1 then
    raise exception 'concurrent commands left an invalid state';
  end if;
end
$$;
SQL
printf 'PASS revocation racing against an authorized command\n'
