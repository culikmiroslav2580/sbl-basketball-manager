-- Minimal Supabase auth contract for the disposable plain PostgreSQL harness.
-- Supabase uses its own Auth schema and JWT extraction on the local stack.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
                  nullif(current_setting('request.jwt.claims',true),'')::jsonb ->> 'sub')::uuid;
$$;
