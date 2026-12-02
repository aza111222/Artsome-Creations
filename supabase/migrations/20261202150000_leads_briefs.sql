-- Leads and briefs (task 6a): a client sends a brief, a lead is created and given to a Salesperson.
-- Rules: docs/requirements.md (lead flow, auto assignment) and docs/role-permissions.md.
-- Browsers may only read these tables; every change goes through the functions below.
-- The rates in service_rates are SAMPLE numbers. Owner or Admin sets the real ones later.

---------------------------------------------------------------------------------------------
-- Services and sample rates
---------------------------------------------------------------------------------------------

create table public.service_types (
  key text primary key,
  label text not null,
  sort integer not null,
  -- "second": price is per second of animation. "each": price is per scene, emote or piece.
  unit text not null check (unit in ('second', 'each')),
  is_active boolean not null default true
);

insert into public.service_types (key, label, sort, unit) values
  ('frame_by_frame', 'Frame by frame animation', 1, 'second'),
  ('rigged_character', 'Rigged character animation', 2, 'second'),
  ('gif', 'GIF', 3, 'each'),
  ('stream_overlay', 'Stream overlay', 4, 'each'),
  ('static_emotes', 'Static emotes', 5, 'each'),
  ('animated_emotes', 'Animated emotes', 6, 'each'),
  ('video_editing', 'Video editing', 7, 'second'),
  ('other', 'Something else', 8, 'each');

-- Prices are kept apart from the service list, so only staff can read them.
create table public.service_rates (
  service_key text primary key references public.service_types (key),
  price_low numeric(10, 2) not null check (price_low >= 0),
  price_high numeric(10, 2) not null check (price_high >= price_low)
);

insert into public.service_rates (service_key, price_low, price_high) values
  ('frame_by_frame', 9, 16),
  ('rigged_character', 4, 7),
  ('gif', 15, 30),
  ('stream_overlay', 40, 90),
  ('static_emotes', 6, 12),
  ('animated_emotes', 12, 25),
  ('video_editing', 2, 4),
  ('other', 0, 0);

---------------------------------------------------------------------------------------------
-- Leads, briefs, history
---------------------------------------------------------------------------------------------

-- Used for automatic lead assignment: a Salesperson who is away gets no new leads.
create table public.salesperson_status (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  is_available boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.profiles (id) on delete restrict,
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 80),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9 +()-]{6,20}$'),
  source text not null check (source in ('brief', 'quote_request', 'chat', 'invite')),
  -- Stages move by themselves when the client or the Salesperson acts. Nobody drags them.
  stage text not null default 'new' check (stage in ('new', 'contacted', 'interested', 'invited', 'won', 'lost')),
  stage_changed_at timestamptz not null default now(),
  lost_reason text check (lost_reason is null or char_length(lost_reason) <= 200),
  assigned_to uuid references public.profiles (id) on delete restrict,
  next_step text check (next_step is null or char_length(next_step) <= 120),
  next_step_at timestamptz,
  respond_by timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leads_client_idx on public.leads (client_id);
create index leads_assigned_stage_idx on public.leads (assigned_to, stage);
create index leads_stage_changed_idx on public.leads (stage, stage_changed_at);

create table public.lead_briefs (
  lead_id uuid primary key references public.leads (id) on delete cascade,
  project_name text not null check (char_length(btrim(project_name)) between 1 and 120),
  overview text not null check (char_length(btrim(overview)) between 1 and 4000),
  services text[] not null check (cardinality(services) between 1 and 8),
  length_seconds integer check (length_seconds is null or length_seconds between 1 and 36000),
  scenes integer check (scenes is null or scenes between 0 and 200),
  characters integer check (characters is null or characters between 0 and 50),
  output_formats text[] not null default '{}' check (cardinality(output_formats) <= 12),
  wanted_by date,
  links text[] not null default '{}' check (cardinality(links) <= 5),
  budget_usd numeric(10, 2) check (budget_usd is null or budget_usd >= 0),
  estimate_low numeric(10, 2),
  estimate_high numeric(10, 2),
  status text not null default 'draft' check (status in ('draft', 'sent', 'changes_requested', 'confirmed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lead_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 40),
  actor_id uuid references public.profiles (id),
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index lead_events_lead_idx on public.lead_events (lead_id, created_at desc);
create index lead_events_actor_idx on public.lead_events (actor_id);
create index leads_created_idx on public.leads (created_at);

create trigger leads_touch before update on public.leads
for each row execute function app_private.touch_updated_at();
create trigger lead_briefs_touch before update on public.lead_briefs
for each row execute function app_private.touch_updated_at();
create trigger salesperson_status_touch before update on public.salesperson_status
for each row execute function app_private.touch_updated_at();

---------------------------------------------------------------------------------------------
-- Estimate, assignment, create
---------------------------------------------------------------------------------------------

-- A guide, not a price. Rough rule: "second" services cost rate x seconds x characters;
-- "each" services cost rate x scenes (at least 1). Rounded to whole dollars.
create function app_private.estimate_brief(
  p_services text[], p_length integer, p_scenes integer, p_characters integer
) returns table (low numeric, high numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app_private.is_enabled() then
    raise exception 'account_unavailable' using errcode = '42501';
  end if;
  return query
  select
    round(coalesce(sum(case t.unit
      when 'second' then r.price_low * greatest(coalesce(p_length, 5), 1) * greatest(coalesce(p_characters, 1), 1)
      else r.price_low * greatest(coalesce(p_scenes, 1), 1) end), 0)),
    round(coalesce(sum(case t.unit
      when 'second' then r.price_high * greatest(coalesce(p_length, 5), 1) * greatest(coalesce(p_characters, 1), 1)
      else r.price_high * greatest(coalesce(p_scenes, 1), 1) end), 0))
  from public.service_types t
  join public.service_rates r on r.service_key = t.key
  where t.key = any (p_services) and t.is_active;
end
$$;

-- Fewest open leads first. A tie goes to whoever has waited longest for a lead.
-- Nobody available: null, and the lead waits in the unassigned list.
create function app_private.pick_salesperson() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id
  from public.profiles p
  join public.user_roles r on r.user_id = p.id and r.role_key = 'salesperson'
  left join public.salesperson_status s on s.user_id = p.id
  where p.status = 'active' and coalesce(s.is_available, true)
  order by
    (select count(*) from public.leads l
      where l.assigned_to = p.id and l.stage in ('new', 'contacted', 'interested', 'invited')),
    (select max(l.created_at) from public.leads l where l.assigned_to = p.id) nulls first,
    p.id
  limit 1
$$;

create function app_private.create_brief(
  p_project_name text,
  p_overview text,
  p_services text[],
  p_length_seconds integer,
  p_scenes integer,
  p_characters integer,
  p_output_formats text[],
  p_wanted_by date,
  p_links text[],
  p_budget_usd numeric,
  p_phone text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  new_lead uuid;
  assignee uuid;
  my_name text;
  my_email text;
  est record;
  link text;
begin
  if app_private.active_role() is distinct from 'client' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_project_name, ''))) not between 1 and 120
     or char_length(btrim(coalesce(p_overview, ''))) not between 1 and 4000 then
    raise exception 'invalid_brief' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_services), 0) not between 1 and 8
     or array_position(p_services, null) is not null
     or exists (
       select 1 from unnest(p_services) as s
       where not exists (select 1 from public.service_types t where t.key = s and t.is_active)
     ) then
    raise exception 'invalid_services' using errcode = '22023';
  end if;
  foreach link in array coalesce(p_links, '{}') loop
    if link is null or char_length(link) > 500 or link !~* '^https?://[^ ]+$' then
      raise exception 'invalid_link' using errcode = '22023';
    end if;
  end loop;
  if exists (
    select 1 from public.leads l
    join public.lead_briefs b on b.lead_id = l.id
    where l.client_id = me and b.project_name = btrim(p_project_name)
      and l.created_at > now() - interval '5 minutes'
  ) then
    raise exception 'duplicate_brief' using errcode = '23505';
  end if;

  select p.display_name, u.email::text into my_name, my_email
  from public.profiles p join auth.users u on u.id = p.id where p.id = me;
  select * into est from app_private.estimate_brief(p_services, p_length_seconds, p_scenes, p_characters);

  -- One lead at a time picks a Salesperson, so two leads never see the same counts.
  perform pg_advisory_xact_lock(hashtext('app_private.lead_assignment'));
  assignee := app_private.pick_salesperson();

  insert into public.leads (client_id, contact_name, contact_email, contact_phone, source, assigned_to, respond_by)
  values (me, my_name, my_email, nullif(btrim(p_phone), ''), 'brief', assignee, now() + interval '24 hours')
  returning id into new_lead;

  insert into public.lead_briefs (
    lead_id, project_name, overview, services, length_seconds, scenes, characters,
    output_formats, wanted_by, links, budget_usd, estimate_low, estimate_high, status
  ) values (
    new_lead, btrim(p_project_name), btrim(p_overview), p_services, p_length_seconds, p_scenes, p_characters,
    coalesce(p_output_formats, '{}'), p_wanted_by, coalesce(p_links, '{}'), p_budget_usd, est.low, est.high, 'confirmed'
  );

  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (new_lead, 'brief_sent', me, jsonb_build_object('source', 'brief'));
  if assignee is not null then
    insert into public.lead_events (lead_id, kind, details)
    values (new_lead, 'assigned', jsonb_build_object('to', assignee, 'how', 'auto'));
  end if;

  return new_lead;
end
$$;

-- API entry points. They run with the caller's rights and only forward to the checks above.
create function public.estimate_brief(
  p_services text[], p_length integer, p_scenes integer, p_characters integer
) returns table (low numeric, high numeric)
language sql stable set search_path = ''
as $$ select * from app_private.estimate_brief(p_services, p_length, p_scenes, p_characters) $$;

create function public.create_brief(
  p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_output_formats text[], p_wanted_by date,
  p_links text[], p_budget_usd numeric, p_phone text
) returns uuid
language sql set search_path = ''
as $$
  select app_private.create_brief(
    p_project_name, p_overview, p_services, p_length_seconds, p_scenes, p_characters,
    p_output_formats, p_wanted_by, p_links, p_budget_usd, p_phone)
$$;

---------------------------------------------------------------------------------------------
-- Permissions
---------------------------------------------------------------------------------------------

revoke all on function
  app_private.estimate_brief(text[], integer, integer, integer),
  app_private.pick_salesperson(),
  app_private.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text)
from public, anon, authenticated;
grant execute on function
  app_private.estimate_brief(text[], integer, integer, integer),
  app_private.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text)
to authenticated;

revoke all on function
  public.estimate_brief(text[], integer, integer, integer),
  public.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text)
from public, anon;
grant execute on function
  public.estimate_brief(text[], integer, integer, integer),
  public.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text)
to authenticated;

revoke all on public.service_types, public.service_rates, public.salesperson_status,
  public.leads, public.lead_briefs, public.lead_events from anon, authenticated;
grant select on public.service_types, public.service_rates, public.salesperson_status,
  public.leads, public.lead_briefs, public.lead_events to authenticated;

alter table public.service_types enable row level security;
alter table public.service_rates enable row level security;
alter table public.salesperson_status enable row level security;
alter table public.leads enable row level security;
alter table public.lead_briefs enable row level security;
alter table public.lead_events enable row level security;

-- Anyone signed in may see the service list (the client form needs it). Prices are staff only.
create policy service_types_read on public.service_types for select to authenticated
using ((select app_private.is_enabled()));

create policy service_rates_read on public.service_rates for select to authenticated
using ((select app_private.active_role()) in ('salesperson', 'sales_lead', 'admin', 'owner'));

create policy salesperson_status_read on public.salesperson_status for select to authenticated
using (
  user_id = (select auth.uid()) and (select app_private.is_enabled())
  or (select app_private.active_role()) in ('sales_lead', 'admin', 'owner')
);

-- Who sees a lead: its client, the Salesperson it is assigned to, and every Sale Lead.
-- Artists, PM, Accountant, HR, Admin and Owner (in those roles) do not.
create policy leads_read on public.leads for select to authenticated
using (
  case (select app_private.active_role())
    when 'client' then client_id = (select auth.uid())
    when 'salesperson' then assigned_to = (select auth.uid())
    when 'sales_lead' then true
    else false
  end
);

create policy lead_briefs_read on public.lead_briefs for select to authenticated
using (exists (select 1 from public.leads l where l.id = lead_id));

-- History is for staff only; the client does not see internal notes about their lead.
create policy lead_events_read on public.lead_events for select to authenticated
using (
  (select app_private.active_role()) in ('salesperson', 'sales_lead')
  and exists (select 1 from public.leads l where l.id = lead_id)
);
