#!/usr/bin/env bash
# Disposable Supabase Auth, Data API and mail capture. No project credentials.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
scratch=$(mktemp -d)
prefix="sbl-auth-${scratch##*.}"
network="$prefix"
app_pid=
cleanup() {
  if [[ -n $app_pid ]]; then kill "$app_pid" 2>/dev/null || true; fi
  docker rm -f "$prefix-kong" "$prefix-api" "$prefix-auth" "$prefix-mail" "$prefix-templates" "$prefix-db" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -r -- "$scratch"
}
trap cleanup EXIT
app_port=${SBL_AUTH_TEST_APP_PORT:-3100}
gateway_port=${SBL_AUTH_TEST_GATEWAY_PORT:-54321}
app="http://127.0.0.1:$app_port"
gateway="http://127.0.0.1:$gateway_port"
jwt=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
password=$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')
docker network create "$network" >/dev/null
docker run --rm -d --network "$network" --name "$prefix-db" -p 127.0.0.1::5432 \
  -e "POSTGRES_PASSWORD=$password" postgres:17-alpine >/dev/null
db() { docker exec -i "$prefix-db" psql -U postgres -Xqt -v ON_ERROR_STOP=1 "$@"; }
for ((i=0;i<60;i++)); do
  if docker exec "$prefix-db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep .25
done
db -f - <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role sbl_api_gateway login noinherit;
grant anon,authenticated to sbl_api_gateway;
create schema auth;
create schema extensions;
create function auth.uid() returns uuid language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims',true),'')::jsonb ->> 'sub')::uuid;
$$;
SQL
docker run --rm -d --network "$network" --name "$prefix-mail" -p 127.0.0.1::8025 axllent/mailpit:v1.22.3 >/dev/null
install -d -m 755 "$scratch/templates"
install -m 644 supabase/templates/{confirmation,recovery}.html "$scratch/templates/"
docker create --network "$network" --name "$prefix-templates" nginx:1.28-alpine >/dev/null
docker cp "$scratch/templates/." "$prefix-templates:/usr/share/nginx/html/"
docker start "$prefix-templates" >/dev/null
for ((i=0;i<30;i++)); do
  if docker exec "$prefix-templates" wget -Y off -qO /dev/null http://127.0.0.1/confirmation.html 2>/dev/null; then break; fi
  sleep .25
done
docker exec "$prefix-templates" wget -Y off -qO /dev/null http://127.0.0.1/recovery.html
docker run --rm -d --network "$network" --name "$prefix-auth" -p 127.0.0.1::9999 \
  -e "NO_PROXY=${NO_PROXY:+$NO_PROXY,}$prefix-templates" \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e "API_EXTERNAL_URL=$gateway/auth/v1" \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_NAMESPACE=auth \
  -e "GOTRUE_DB_DATABASE_URL=postgresql://postgres:$password@$prefix-db/postgres?search_path=auth&sslmode=disable" \
  -e "GOTRUE_SITE_URL=$app" -e "GOTRUE_JWT_ISSUER=$gateway/auth/v1" \
  -e "GOTRUE_JWT_SECRET=$jwt" -e GOTRUE_JWT_EXP=35 -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e "GOTRUE_SMTP_HOST=$prefix-mail" -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=academy@example.invalid -e GOTRUE_SMTP_MAX_FREQUENCY=1s \
  -e GOTRUE_MAILER_SUBJECTS_CONFIRMATION="SBL mail confirmation" -e GOTRUE_MAILER_SUBJECTS_RECOVERY="SBL mail recovery" \
  -e "GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://$prefix-templates/confirmation.html" \
  -e "GOTRUE_MAILER_TEMPLATES_RECOVERY=http://$prefix-templates/recovery.html" \
  supabase/gotrue:v2.186.0 >/dev/null
auth_port=$(docker port "$prefix-auth" 9999/tcp)
for ((i=0;i<60;i++)); do
  if curl -fs "http://$auth_port/health" >/dev/null; then break; fi
  sleep .25
done
curl -fs "http://$auth_port/health" >/dev/null
for migration in supabase/migrations/*.sql; do db -f - < "$migration"; done
# Credentials are disposable and each login receives only its service role.
db -c "create role sbl_auth_app login password '$password'; grant sbl_account to sbl_auth_app; alter role sbl_api_gateway password '$password'"
if [[ ${1:-} == lobby ]]; then
  db -c "create role sbl_lobby_app login password '$password'; grant sbl_lobby to sbl_lobby_app;
    create role sbl_provision_app login password '$password'; grant sbl_provisioner to sbl_provision_app;
    create role sbl_test_reader login password '$password'; grant sbl_reader to sbl_test_reader;
    create role sbl_test_worker login password '$password'; grant sbl_worker to sbl_test_worker;
    create role sbl_test_scheduler login password '$password'; grant sbl_scheduler to sbl_test_scheduler"
fi
docker run --rm -d --network "$network" --name "$prefix-api" \
  -e "PGRST_DB_URI=postgresql://sbl_api_gateway:$password@$prefix-db/postgres" \
  -e PGRST_DB_SCHEMAS=sbl_api -e PGRST_DB_ANON_ROLE=anon -e "PGRST_JWT_SECRET=$jwt" \
  postgrest/postgrest:v14.3 >/dev/null
cat > "$scratch/kong.yml" <<YML
_format_version: "2.1"
services:
  - name: auth
    url: http://$prefix-auth:9999
    routes:
      - name: auth
        paths: [/auth/v1]
        strip_path: true
  - name: data
    url: http://$prefix-api:3000
    routes:
      - name: data
        paths: [/rest/v1]
        strip_path: true
YML
chmod 644 "$scratch/kong.yml"
docker run --rm -d --network "$network" --name "$prefix-kong" -p "127.0.0.1:$gateway_port:8000" \
  -e KONG_DATABASE=off -e KONG_DECLARATIVE_CONFIG=/kong.yml \
  --mount "type=bind,source=$scratch/kong.yml,target=/kong.yml,readonly" kong:2.8.1 >/dev/null
db_port=$(docker port "$prefix-db" 5432/tcp)
mail_port=$(docker port "$prefix-mail" 8025/tcp)
export SBL_TEST_DB_CONTAINER="$prefix-db" SBL_AUTH_TEST_DB="postgresql://postgres:$password@$db_port/postgres"
export SBL_AUTH_TEST_APP="$app" SBL_AUTH_TEST_MAIL="http://$mail_port"
export SBL_ONLINE_MODE=local-test SBL_ONLINE_TEST_SIGNUP=enabled SBL_ONLINE_ORIGIN="$app"
export SUPABASE_URL="$gateway" SBL_AUTH_LOCAL_JWT_SECRET="$jwt"
export SBL_AUTH_DATABASE_URL="postgresql://sbl_auth_app:$password@$db_port/postgres"
export SBL_AUTH_SESSION_KEY
SBL_AUTH_SESSION_KEY=$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')
export SUPABASE_PUBLISHABLE_KEY
SUPABASE_PUBLISHABLE_KEY=$(node -e 'const {createHmac}=require("node:crypto"); const to=v=>Buffer.from(JSON.stringify(v)).toString("base64url"); const data=to({alg:"HS256",typ:"JWT"})+"."+to({role:"anon",exp:Math.floor(Date.now()/1000)+3600}); process.stdout.write(data+"."+createHmac("sha256",process.env.SBL_AUTH_LOCAL_JWT_SECRET).update(data).digest("base64url"));')
suite=scripts/check-online-auth.mjs
if [[ ${1:-} == lobby ]]; then
  suite=scripts/check-online-lobby.mjs
  export SBL_LOBBY_DATABASE_URL="postgresql://sbl_lobby_app:$password@$db_port/postgres"
  export SBL_PROVISION_DATABASE_URL="postgresql://sbl_provision_app:$password@$db_port/postgres"
  export SBL_LOBBY_TEST_READER="postgresql://sbl_test_reader:$password@$db_port/postgres"
  export SBL_LOBBY_TEST_SCHEDULER="postgresql://sbl_test_scheduler:$password@$db_port/postgres"
  export SBL_LOBBY_TEST_WORKER="postgresql://sbl_test_worker:$password@$db_port/postgres"
fi
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p "$app_port" >"$scratch/app.log" 2>&1 &
app_pid=$!
for ((i=0;i<60;i++)); do
  if curl -fs "$app/online" >/dev/null && curl -fs "$gateway/auth/v1/health" >/dev/null; then break; fi
  sleep .25
done
curl -fs "$gateway/auth/v1/health" >/dev/null
if ! node --test "$suite"; then
  docker logs "$prefix-auth" 2>&1 | sed -n '/template_body_\(http\|parse\)_error/p' >&2
  exit 1
fi
