-- Foundation: profiles, roles, one active role per sign-in session, and an audit log.
-- Rules: docs/role-permissions.md. Browsers may only read these tables; every change to
-- roles or account status goes through the functions below.

-- Private schema: not exposed through the API.
create schema app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

create table public.roles (
  key text primary key,
  is_staff boolean not null default true
);

insert into public.roles (key, is_staff) values
  ('client', false),
  ('salesperson', true),
  ('sales_lead', true),
  ('pm', true),
  ('artist', true),
  ('accountant', true),
  ('hr', true),
  ('admin', true),
  ('owner', true);

-- Accounts are disabled, never deleted, so history keeps its owner (hence "restrict").
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete restrict,
  role_key text not null references public.roles (key),
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_key)
);
create index user_roles_role_idx on public.user_roles (role_key);
create index user_roles_granted_by_idx on public.user_roles (granted_by);

-- Removing a role also removes it from every session that was using it.
create table public.session_roles (
  session_id uuid primary key,
  user_id uuid not null,
  role_key text not null,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  foreign key (user_id, role_key) references public.user_roles (user_id, role_key) on delete cascade
);
create index session_roles_user_role_idx on public.session_roles (user_id, role_key);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id),
  actor_role text,
  action text not null,
  target_user_id uuid references public.profiles (id),
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_events_actor_idx on public.audit_events (actor_id);
create index audit_events_target_idx on public.audit_events (target_user_id);

---------------------------------------------------------------------------------------------
-- Who is asking? Read from the database on every request, never from browser input.
---------------------------------------------------------------------------------------------

create function app_private.session_id() returns uuid
language sql stable set search_path = ''
as $$ select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

-- True while the account is active and this sign-in session still exists.
create function app_private.is_enabled() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.sessions s on s.user_id = p.id
    where p.id = (select auth.uid())
      and p.status = 'active'
      and s.id = app_private.session_id()
  )
$$;

-- The role this session is using now, or null.
create function app_private.active_role() returns text
language sql stable security definer set search_path = ''
as $$
  select sr.role_key
  from public.session_roles sr
  where sr.session_id = app_private.session_id()
    and sr.user_id = (select auth.uid())
    and app_private.is_enabled()
$$;

create function app_private.is_user_admin() returns boolean
language sql stable set search_path = ''
as $$ select coalesce(app_private.active_role() in ('owner', 'admin'), false) $$;

---------------------------------------------------------------------------------------------
-- New accounts
---------------------------------------------------------------------------------------------

-- Every new account is a client. Sign-up data is typed by the user, so it never decides a role.
create function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  chosen_name text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'New user'
  );
begin
  insert into public.profiles (id, display_name) values (new.id, btrim(left(chosen_name, 80)));
  insert into public.user_roles (user_id, role_key) values (new.id, 'client');
  return new;
end
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function app_private.handle_new_user();

create function app_private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

create trigger profiles_touch
before update on public.profiles
for each row execute function app_private.touch_updated_at();

---------------------------------------------------------------------------------------------
-- Changes
---------------------------------------------------------------------------------------------

create function app_private.set_active_role(p_role text) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  new_revision integer;
begin
  if not app_private.is_enabled() then
    raise exception 'account_unavailable' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.user_roles where user_id = (select auth.uid()) and role_key = p_role
  ) then
    raise exception 'role_not_assigned' using errcode = '42501';
  end if;

  insert into public.session_roles as current (session_id, user_id, role_key)
  values (app_private.session_id(), (select auth.uid()), p_role)
  on conflict (session_id) do update
    set role_key = excluded.role_key, revision = current.revision + 1, updated_at = now()
    where current.user_id = excluded.user_id
  returning revision into new_revision;

  return new_revision;
end
$$;

-- Shared guard for user management. The lock makes concurrent changes wait, so two requests
-- cannot together remove the last owner.
create function app_private.require_user_admin(p_target uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text;
begin
  perform pg_advisory_xact_lock(hashtext('app_private.user_admin'));
  actor_role := app_private.active_role();
  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_target) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  return actor_role;
end
$$;

create function app_private.is_last_active_owner(p_user uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  with owners as (
    select p.id
    from public.profiles p
    join public.user_roles r on r.user_id = p.id and r.role_key = 'owner'
    where p.status = 'active'
  )
  select exists (select 1 from owners where id = p_user)
     and not exists (select 1 from owners where id <> p_user)
$$;

create function app_private.admin_set_user_roles(p_user uuid, p_roles text[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text := app_private.require_user_admin(p_user);
  had_owner boolean;
  old_roles text[];
begin
  if coalesce(cardinality(p_roles), 0) = 0 or array_position(p_roles, null) is not null then
    raise exception 'roles_required' using errcode = '22023';
  end if;

  select coalesce(array_agg(role_key order by role_key), '{}') into old_roles
  from public.user_roles where user_id = p_user;
  had_owner := 'owner' = any (old_roles);

  if actor_role <> 'owner' and had_owner <> ('owner' = any (p_roles)) then
    raise exception 'owner_role_needs_owner' using errcode = '42501';
  end if;
  if not ('owner' = any (p_roles)) and app_private.is_last_active_owner(p_user) then
    raise exception 'last_owner' using errcode = '23514';
  end if;

  delete from public.user_roles where user_id = p_user and not (role_key = any (p_roles));
  insert into public.user_roles (user_id, role_key, granted_by)
  select p_user, wanted, (select auth.uid()) from unnest(p_roles) as wanted
  on conflict (user_id, role_key) do nothing;

  -- If the actor just removed their own active role, record the role they acted with.
  insert into public.audit_events (actor_id, actor_role, action, target_user_id, details)
  values ((select auth.uid()), actor_role, 'user.roles_changed', p_user,
          jsonb_build_object('from', old_roles, 'to', p_roles));
end
$$;

create function app_private.admin_set_user_status(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text := app_private.require_user_admin(p_user);
begin
  if p_status is null or p_status not in ('active', 'disabled') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if actor_role <> 'owner'
     and exists (select 1 from public.user_roles where user_id = p_user and role_key = 'owner') then
    raise exception 'owner_account_needs_owner' using errcode = '42501';
  end if;
  if p_status = 'disabled' and app_private.is_last_active_owner(p_user) then
    raise exception 'last_owner' using errcode = '23514';
  end if;

  update public.profiles set status = p_status where id = p_user;
  if p_status = 'disabled' then
    delete from public.session_roles where user_id = p_user;
  end if;

  insert into public.audit_events (actor_id, actor_role, action, target_user_id, details)
  values ((select auth.uid()), actor_role, 'user.status_changed', p_user,
          jsonb_build_object('status', p_status));
end
$$;

-- Creates the first owner. Run once by hand in the Studio SQL editor:
--   select app_private.bootstrap_owner('you@example.com');
create function app_private.bootstrap_owner(p_email text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
begin
  perform pg_advisory_xact_lock(hashtext('app_private.user_admin'));
  if exists (select 1 from public.user_roles where role_key = 'owner') then
    raise exception 'owner_already_exists';
  end if;
  select p.id into target
  from public.profiles p join auth.users u on u.id = p.id
  where lower(u.email) = lower(btrim(p_email)) and p.status = 'active';
  if target is null then
    raise exception 'no_active_account_for_this_email';
  end if;
  insert into public.user_roles (user_id, role_key) values (target, 'owner');
  insert into public.audit_events (action, target_user_id) values ('owner.bootstrapped', target);
end
$$;

-- API entry points. They run with the caller's rights and only forward to the checks above.
create function public.set_active_role(p_role text) returns integer
language sql set search_path = ''
as $$ select app_private.set_active_role(p_role) $$;

create function public.admin_set_user_roles(p_user uuid, p_roles text[]) returns void
language sql set search_path = ''
as $$ select app_private.admin_set_user_roles(p_user, p_roles) $$;

create function public.admin_set_user_status(p_user uuid, p_status text) returns void
language sql set search_path = ''
as $$ select app_private.admin_set_user_status(p_user, p_status) $$;

---------------------------------------------------------------------------------------------
-- Permissions: close everything, then open only what is needed.
---------------------------------------------------------------------------------------------

revoke all on all functions in schema app_private from public, anon, authenticated;
grant execute on function
  app_private.session_id(),
  app_private.is_enabled(),
  app_private.active_role(),
  app_private.is_user_admin(),
  app_private.set_active_role(text),
  app_private.admin_set_user_roles(uuid, text[]),
  app_private.admin_set_user_status(uuid, text)
to authenticated;

revoke all on function
  public.set_active_role(text),
  public.admin_set_user_roles(uuid, text[]),
  public.admin_set_user_status(uuid, text)
from public, anon;
grant execute on function
  public.set_active_role(text),
  public.admin_set_user_roles(uuid, text[]),
  public.admin_set_user_status(uuid, text)
to authenticated;

revoke all on public.roles, public.profiles, public.user_roles, public.session_roles, public.audit_events
from anon, authenticated;
grant select on public.roles, public.profiles, public.user_roles, public.session_roles, public.audit_events
to authenticated;
grant update (display_name) on public.profiles to authenticated;

alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.session_roles enable row level security;
alter table public.audit_events enable row level security;

create policy roles_read on public.roles for select to authenticated
using ((select app_private.is_enabled()));

-- A disabled person can still read their own name and status, so the app can explain why.
create policy profiles_read on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select app_private.is_user_admin()));

create policy profiles_rename_self on public.profiles for update to authenticated
using (id = (select auth.uid()) and (select app_private.is_enabled()))
with check (id = (select auth.uid()) and (select app_private.is_enabled()));

create policy user_roles_read on public.user_roles for select to authenticated
using (
  (user_id = (select auth.uid()) and (select app_private.is_enabled()))
  or (select app_private.is_user_admin())
);

create policy session_roles_read on public.session_roles for select to authenticated
using (
  user_id = (select auth.uid())
  and session_id = (select app_private.session_id())
  and (select app_private.is_enabled())
);

create policy audit_events_read on public.audit_events for select to authenticated
using ((select app_private.is_user_admin()));
