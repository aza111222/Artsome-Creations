-- Lead chat and the brief built from it.
-- A Salesperson and a client talk; the Salesperson adds chat lines to a draft brief.
-- The client sees the brief only after it is sent to them, then confirms it or asks for changes.
-- Stages move by themselves: first staff reply -> contacted, client confirms -> interested.

---------------------------------------------------------------------------------------------
-- A draft brief may start empty; it must be complete before it goes to the client.
---------------------------------------------------------------------------------------------

alter table public.lead_briefs
  drop constraint lead_briefs_project_name_check,
  drop constraint lead_briefs_overview_check,
  drop constraint lead_briefs_services_check;
alter table public.lead_briefs
  alter column project_name set default '',
  alter column overview set default '',
  alter column services set default '{}',
  add constraint lead_briefs_project_name_check check (char_length(project_name) <= 120),
  add constraint lead_briefs_overview_check check (char_length(overview) <= 4000),
  add constraint lead_briefs_services_check check (cardinality(services) <= 8),
  add constraint lead_briefs_complete_check check (
    status in ('draft', 'changes_requested')
    or (char_length(btrim(project_name)) >= 1 and char_length(btrim(overview)) >= 1 and cardinality(services) >= 1)
  ),
  add column change_note text check (change_note is null or char_length(change_note) <= 1000);

create table public.lead_messages (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  sender_id uuid references public.profiles (id),
  -- text: a chat line. brief_sent / brief_confirmed / brief_changes: cards the system writes.
  kind text not null default 'text' check (kind in ('text', 'brief_sent', 'brief_confirmed', 'brief_changes')),
  body text not null check (char_length(body) <= 4000),
  created_at timestamptz not null default now()
);
create index lead_messages_lead_idx on public.lead_messages (lead_id, id);
create index lead_messages_sender_idx on public.lead_messages (sender_id);

-- Pieces of the chat the Salesperson kept for the brief.
create table public.lead_brief_items (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  message_id bigint references public.lead_messages (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (lead_id, message_id)
);
create index lead_brief_items_lead_idx on public.lead_brief_items (lead_id, id);
create index lead_brief_items_message_idx on public.lead_brief_items (message_id);
create index lead_brief_items_creator_idx on public.lead_brief_items (created_by);

---------------------------------------------------------------------------------------------
-- Checks
---------------------------------------------------------------------------------------------

-- 'client', 'staff' or null: how the signed-in person may take part in this lead's chat.
create function app_private.lead_side(p_lead uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when app_private.active_role() = 'client' and l.client_id = (select auth.uid()) then 'client'
    when app_private.active_role() = 'salesperson' and l.assigned_to = (select auth.uid()) then 'staff'
    when app_private.active_role() = 'sales_lead' then 'staff'
  end
  from public.leads l where l.id = p_lead
$$;

-- An empty draft, made the first time staff touch the brief of a chat lead.
create function app_private.ensure_draft(p_lead uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare st text;
begin
  insert into public.lead_briefs (lead_id, status) values (p_lead, 'draft') on conflict (lead_id) do nothing;
  select status into st from public.lead_briefs where lead_id = p_lead for update;
  return st;
end
$$;

---------------------------------------------------------------------------------------------
-- Actions
---------------------------------------------------------------------------------------------

create function app_private.send_lead_message(p_lead uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  side text := app_private.lead_side(p_lead);
  text_in text := btrim(coalesce(p_body, ''));
  new_id bigint;
  l record;
begin
  if side is null then raise exception 'lead_not_found' using errcode = 'P0002'; end if;
  if char_length(text_in) not between 1 and 4000 then raise exception 'invalid_message' using errcode = '22023'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.stage in ('won', 'lost') then raise exception 'lead_closed' using errcode = '55000'; end if;
  if l.client_id is null then raise exception 'no_client_account' using errcode = '55000'; end if;

  insert into public.lead_messages (lead_id, sender_id, body) values (p_lead, me, text_in) returning id into new_id;

  if side = 'staff' then
    -- The reply is done; the first one also moves a new lead on.
    update public.leads
    set respond_by = null,
        stage = case when stage = 'new' then 'contacted' else stage end,
        stage_changed_at = case when stage = 'new' then now() else stage_changed_at end
    where id = p_lead;
    if l.stage = 'new' then
      insert into public.lead_events (lead_id, kind, actor_id, details)
      values (p_lead, 'stage', me, jsonb_build_object('from', 'new', 'to', 'contacted', 'how', 'first_reply'));
    end if;
  else
    -- The client is waiting for an answer.
    update public.leads set respond_by = coalesce(respond_by, now() + interval '24 hours') where id = p_lead;
  end if;
  return new_id;
end
$$;

create function app_private.add_to_brief(p_message bigint) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  m record;
  st text;
  new_id bigint;
begin
  select * into m from public.lead_messages where id = p_message;
  if m is null or app_private.lead_side(m.lead_id) is distinct from 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if m.kind <> 'text' then raise exception 'invalid_message' using errcode = '22023'; end if;
  st := app_private.ensure_draft(m.lead_id);
  if st not in ('draft', 'changes_requested') then raise exception 'brief_locked' using errcode = '55000'; end if;
  if (select count(*) from public.lead_brief_items where lead_id = m.lead_id) >= 100 then
    raise exception 'too_many_items' using errcode = '22023';
  end if;
  insert into public.lead_brief_items (lead_id, message_id, body, created_by)
  values (m.lead_id, m.id, m.body, me)
  on conflict (lead_id, message_id) do nothing
  returning id into new_id;
  return new_id;
end
$$;

create function app_private.remove_brief_item(p_item bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare it record;
begin
  select * into it from public.lead_brief_items where id = p_item;
  if it is null or app_private.lead_side(it.lead_id) is distinct from 'staff' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if app_private.ensure_draft(it.lead_id) not in ('draft', 'changes_requested') then
    raise exception 'brief_locked' using errcode = '55000';
  end if;
  delete from public.lead_brief_items where id = p_item;
end
$$;

create function app_private.save_brief(
  p_lead uuid, p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_wanted_by date, p_budget_usd numeric
) returns void
language plpgsql security definer set search_path = ''
as $$
declare est record;
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if app_private.ensure_draft(p_lead) not in ('draft', 'changes_requested') then
    raise exception 'brief_locked' using errcode = '55000';
  end if;
  if char_length(btrim(coalesce(p_project_name, ''))) > 120 or char_length(btrim(coalesce(p_overview, ''))) > 4000
     or coalesce(cardinality(p_services), 0) > 8 or array_position(coalesce(p_services, '{}'), null) is not null
     or exists (select 1 from unnest(coalesce(p_services, '{}')) s where not exists (select 1 from public.service_types t where t.key = s and t.is_active))
     or (p_budget_usd is not null and p_budget_usd < 0) then
    raise exception 'invalid_brief' using errcode = '22023';
  end if;
  select * into est from app_private.estimate_brief(coalesce(p_services, '{}'), p_length_seconds, p_scenes, p_characters);
  update public.lead_briefs
  set project_name = btrim(coalesce(p_project_name, '')), overview = btrim(coalesce(p_overview, '')),
      services = coalesce(p_services, '{}'), length_seconds = p_length_seconds, scenes = p_scenes,
      characters = p_characters, wanted_by = p_wanted_by, budget_usd = p_budget_usd,
      estimate_low = est.low, estimate_high = est.high
  where lead_id = p_lead;
end
$$;

create function app_private.send_brief_to_client(p_lead uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  b record;
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select client_id from public.leads where id = p_lead) is null then
    raise exception 'no_client_account' using errcode = '55000';
  end if;
  if app_private.ensure_draft(p_lead) not in ('draft', 'changes_requested') then
    raise exception 'brief_locked' using errcode = '55000';
  end if;
  select * into b from public.lead_briefs where lead_id = p_lead;
  if char_length(btrim(b.project_name)) = 0 or char_length(btrim(b.overview)) = 0 or cardinality(b.services) = 0 then
    raise exception 'brief_incomplete' using errcode = '22023';
  end if;
  update public.lead_briefs set status = 'sent', change_note = null where lead_id = p_lead;
  insert into public.lead_messages (lead_id, sender_id, kind, body) values (p_lead, me, 'brief_sent', b.project_name);
  insert into public.lead_events (lead_id, kind, actor_id) values (p_lead, 'brief_sent_to_client', me);
end
$$;

create function app_private.respond_to_brief(p_lead uuid, p_confirm boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  note text := nullif(btrim(coalesce(p_note, '')), '');
  l record;
begin
  if app_private.lead_side(p_lead) is distinct from 'client' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select status from public.lead_briefs where lead_id = p_lead for update) is distinct from 'sent' then
    raise exception 'brief_not_sent' using errcode = '55000';
  end if;
  if char_length(coalesce(note, '')) > 1000 or (not coalesce(p_confirm, false) and note is null) then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  select * into l from public.leads where id = p_lead for update;

  if p_confirm then
    update public.lead_briefs set status = 'confirmed' where lead_id = p_lead;
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (p_lead, me, 'brief_confirmed', '');
    if l.stage in ('new', 'contacted') then
      update public.leads set stage = 'interested', stage_changed_at = now() where id = p_lead;
      insert into public.lead_events (lead_id, kind, actor_id, details)
      values (p_lead, 'stage', me, jsonb_build_object('from', l.stage, 'to', 'interested', 'how', 'brief_confirmed'));
    end if;
  else
    update public.lead_briefs set status = 'changes_requested', change_note = note where lead_id = p_lead;
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (p_lead, me, 'brief_changes', note);
    update public.leads set respond_by = coalesce(respond_by, now() + interval '24 hours') where id = p_lead;
  end if;
end
$$;

---------------------------------------------------------------------------------------------
-- API entry points (caller's rights, forward to the checks above)
---------------------------------------------------------------------------------------------

create function public.send_lead_message(p_lead uuid, p_body text) returns bigint
language sql set search_path = '' as $$ select app_private.send_lead_message(p_lead, p_body) $$;
create function public.add_to_brief(p_message bigint) returns bigint
language sql set search_path = '' as $$ select app_private.add_to_brief(p_message) $$;
create function public.remove_brief_item(p_item bigint) returns void
language sql set search_path = '' as $$ select app_private.remove_brief_item(p_item) $$;
create function public.save_brief(
  p_lead uuid, p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_wanted_by date, p_budget_usd numeric
) returns void
language sql set search_path = ''
as $$ select app_private.save_brief(p_lead, p_project_name, p_overview, p_services, p_length_seconds, p_scenes, p_characters, p_wanted_by, p_budget_usd) $$;
create function public.send_brief_to_client(p_lead uuid) returns void
language sql set search_path = '' as $$ select app_private.send_brief_to_client(p_lead) $$;
create function public.respond_to_brief(p_lead uuid, p_confirm boolean, p_note text) returns void
language sql set search_path = '' as $$ select app_private.respond_to_brief(p_lead, p_confirm, p_note) $$;

---------------------------------------------------------------------------------------------
-- Permissions and row level security
---------------------------------------------------------------------------------------------

revoke all on function
  app_private.lead_side(uuid), app_private.ensure_draft(uuid),
  app_private.send_lead_message(uuid, text), app_private.add_to_brief(bigint), app_private.remove_brief_item(bigint),
  app_private.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric),
  app_private.send_brief_to_client(uuid), app_private.respond_to_brief(uuid, boolean, text)
from public, anon, authenticated;
grant execute on function
  app_private.send_lead_message(uuid, text), app_private.add_to_brief(bigint), app_private.remove_brief_item(bigint),
  app_private.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric),
  app_private.send_brief_to_client(uuid), app_private.respond_to_brief(uuid, boolean, text)
to authenticated;

revoke all on function
  public.send_lead_message(uuid, text), public.add_to_brief(bigint), public.remove_brief_item(bigint),
  public.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric),
  public.send_brief_to_client(uuid), public.respond_to_brief(uuid, boolean, text)
from public, anon;
grant execute on function
  public.send_lead_message(uuid, text), public.add_to_brief(bigint), public.remove_brief_item(bigint),
  public.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric),
  public.send_brief_to_client(uuid), public.respond_to_brief(uuid, boolean, text)
to authenticated;

revoke all on public.lead_messages, public.lead_brief_items from anon, authenticated;
grant select on public.lead_messages, public.lead_brief_items to authenticated;
alter table public.lead_messages enable row level security;
alter table public.lead_brief_items enable row level security;

-- Chat: everyone who can see the lead.
create policy lead_messages_read on public.lead_messages for select to authenticated
using (exists (select 1 from public.leads l where l.id = lead_id));

-- The client sees the brief only once it was sent to them (or they wrote it themselves).
drop policy lead_briefs_read on public.lead_briefs;
create policy lead_briefs_read on public.lead_briefs for select to authenticated
using (
  exists (select 1 from public.leads l where l.id = lead_id)
  and ((select app_private.active_role()) <> 'client' or status in ('sent', 'confirmed'))
);

create policy lead_brief_items_read on public.lead_brief_items for select to authenticated
using (
  exists (select 1 from public.leads l where l.id = lead_id)
  and (
    (select app_private.active_role()) <> 'client'
    or exists (select 1 from public.lead_briefs b where b.lead_id = lead_brief_items.lead_id and b.status in ('sent', 'confirmed'))
  )
);

-- New chat lines reach open screens at once (row level security still applies).
alter publication supabase_realtime add table public.lead_messages;
