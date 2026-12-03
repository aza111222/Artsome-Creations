-- Minimal stand-in for the parts of Supabase the migrations use, for machines without Docker.
-- Never run this on a Supabase database. The real check is: npm run db:test
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade);

create function auth.jwt() returns jsonb language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable
as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;

create schema extensions;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;

-- Supabase makes this publication for Realtime.
create publication supabase_realtime;
