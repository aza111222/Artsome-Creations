-- Task 6b-3: client accepts a quote, pays the advance by bank transfer with a screenshot,
-- the Accountant (or Owner) checks it, then the project starts by itself.
-- One chat per order: every message is 'sales' or 'project'. After the start the PM joins
-- (sees only project messages) and the Salesperson leaves. Sale Lead and Owner see all.
-- The PM never sees prices: they read the scope through project_scope().

---------------------------------------------------------------------------------------------
-- Tables
---------------------------------------------------------------------------------------------

-- Studio bank account shown to clients for the advance. One row, Owner edits it.
create table public.studio_bank (
  id boolean primary key default true check (id),
  account_title text not null default '' check (char_length(account_title) <= 120),
  bank_name text not null default '' check (char_length(bank_name) <= 120),
  iban text not null default '' check (char_length(iban) <= 40),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
insert into public.studio_bank (id) values (true);

create sequence public.order_code_seq start 1001;

-- One accepted quote = one order.
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique references public.leads (id) on delete cascade,
  quote_id uuid not null unique references public.quotes (id),
  -- Short reference the client writes on the bank transfer.
  code text not null unique default ('AC-' || nextval('public.order_code_seq')),
  total numeric(10, 2) not null check (total > 0),
  advance_pct numeric(6, 2) not null check (advance_pct between 0 and 100),
  advance_amount numeric(10, 2) not null check (advance_amount >= 0),
  -- awaiting_advance -> checking -> (advance_rejected -> checking ...) -> started
  status text not null default 'awaiting_advance'
    check (status in ('awaiting_advance', 'checking', 'advance_rejected', 'started')),
  pm_id uuid references public.profiles (id),
  accepted_by uuid references public.profiles (id),
  accepted_at timestamptz not null default now(),
  started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_pm_idx on public.orders (pm_id);
create index orders_status_idx on public.orders (status);
create trigger orders_touch before update on public.orders
for each row execute function app_private.touch_updated_at();

-- Proof of payment. A new upload after "not received" is a new row; history stays.
create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  kind text not null default 'advance' check (kind in ('advance')),
  amount numeric(10, 2) not null check (amount >= 0),
  -- Path inside the private storage bucket 'payment-proofs': <order id>/<file name>.
  proof_path text not null check (char_length(proof_path) between 3 and 300),
  status text not null default 'submitted' check (status in ('submitted', 'received', 'rejected')),
  note text check (note is null or char_length(note) <= 1000),
  submitted_by uuid references public.profiles (id),
  submitted_at timestamptz not null default now(),
  checked_by uuid references public.profiles (id),
  checked_at timestamptz
);
create index order_payments_order_idx on public.order_payments (order_id, submitted_at);
create index order_payments_status_idx on public.order_payments (status);

-- Quotes can now be accepted.
alter table public.quotes drop constraint quotes_status_check;
alter table public.quotes add constraint quotes_status_check
  check (status in ('draft', 'needs_approval', 'rejected', 'sent', 'accepted', 'superseded'));
alter table public.quotes add column accepted_at timestamptz;

-- Chat: which part of the order a message belongs to, and the new cards.
alter table public.lead_messages add column phase text not null default 'sales' check (phase in ('sales', 'project'));
alter table public.lead_messages drop constraint lead_messages_kind_check;
alter table public.lead_messages add constraint lead_messages_kind_check
  check (kind in ('text', 'brief_sent', 'brief_confirmed', 'brief_changes', 'quote_sent',
                  'quote_accepted', 'advance_sent', 'advance_received', 'advance_rejected',
                  'project_started', 'pm_joined'));

-- A message written after the project started is a project message.
create function app_private.message_phase() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.phase := case
    when exists (select 1 from public.orders o where o.lead_id = new.lead_id and o.status = 'started') then 'project'
    else 'sales'
  end;
  return new;
end
$$;
create trigger lead_messages_phase before insert on public.lead_messages
for each row execute function app_private.message_phase();

-- Small lookups for policies. They skip row level security, so orders and leads policies
-- can refer to each other without going round in circles.
create function app_private.project_started(p_lead uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.orders o where o.lead_id = p_lead and o.status = 'started') $$;
create function app_private.is_project_pm(p_lead uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.orders o where o.lead_id = p_lead and o.status = 'started' and o.pm_id = (select auth.uid())) $$;
create function app_private.lead_person(p_lead uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when l.client_id = (select auth.uid()) then 'client'
    when l.assigned_to = (select auth.uid()) then 'salesperson'
  end
  from public.leads l where l.id = p_lead
$$;

---------------------------------------------------------------------------------------------
-- Who takes part in a lead's chat
---------------------------------------------------------------------------------------------

-- 'client', 'staff' (Salesperson before the start, Sale Lead, Owner), 'pm' (the order's PM) or null.
create or replace function app_private.lead_side(p_lead uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when app_private.active_role() = 'client' and l.client_id = (select auth.uid()) then 'client'
    when app_private.active_role() = 'salesperson' and l.assigned_to = (select auth.uid())
      and not exists (select 1 from public.orders o where o.lead_id = l.id and o.status = 'started') then 'staff'
    when app_private.active_role() in ('sales_lead', 'owner') then 'staff'
    when app_private.active_role() = 'pm'
      and exists (select 1 from public.orders o where o.lead_id = l.id and o.status = 'started' and o.pm_id = (select auth.uid())) then 'pm'
  end
  from public.leads l where l.id = p_lead
$$;

-- Sales chat closes when the lead is won or lost; a started project keeps talking.
create or replace function app_private.send_lead_message(p_lead uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  side text := app_private.lead_side(p_lead);
  text_in text := btrim(coalesce(p_body, ''));
  new_id bigint;
  l record;
  started boolean;
begin
  if side is null then raise exception 'lead_not_found' using errcode = 'P0002'; end if;
  if char_length(text_in) not between 1 and 4000 then raise exception 'invalid_message' using errcode = '22023'; end if;
  select * into l from public.leads where id = p_lead for update;
  started := exists (select 1 from public.orders o where o.lead_id = p_lead and o.status = 'started');
  if l.stage = 'lost' or (l.stage = 'won' and not started) then raise exception 'lead_closed' using errcode = '55000'; end if;
  if l.client_id is null then raise exception 'no_client_account' using errcode = '55000'; end if;

  insert into public.lead_messages (lead_id, sender_id, body) values (p_lead, me, text_in) returning id into new_id;
  if started then return new_id; end if;

  if side = 'staff' then
    update public.leads
    set respond_by = null,
        stage = case when stage = 'new' then 'contacted' else stage end,
        stage_changed_at = case when stage = 'new' then now() else stage_changed_at end
    where id = p_lead;
    if l.stage = 'new' then
      insert into public.lead_events (lead_id, kind, actor_id, details)
      values (p_lead, 'stage', me, jsonb_build_object('from', 'new', 'to', 'contacted', 'how', 'first_reply'));
    end if;
  elsif side = 'client' then
    update public.leads set respond_by = coalesce(respond_by, now() + interval '24 hours') where id = p_lead;
  end if;
  return new_id;
end
$$;

---------------------------------------------------------------------------------------------
-- Actions
---------------------------------------------------------------------------------------------

-- Client accepts the latest sent quote while it is valid. Makes the order.
create function app_private.accept_quote(p_quote uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  q record;
  pct numeric := coalesce(app_private.studio_number('advance_pct'), 50);
  new_id uuid;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or app_private.lead_side(q.lead_id) is distinct from 'client' then
    raise exception 'quote_not_found' using errcode = 'P0002';
  end if;
  if q.status <> 'sent' then raise exception 'quote_not_open' using errcode = '55000'; end if;
  if q.valid_until is not null and q.valid_until < now() then raise exception 'quote_expired' using errcode = '55000'; end if;
  if exists (select 1 from public.leads where id = q.lead_id and stage in ('won', 'lost')) then
    raise exception 'lead_closed' using errcode = '55000';
  end if;

  update public.quotes set status = 'accepted', accepted_at = now() where id = p_quote;
  insert into public.orders (lead_id, quote_id, total, advance_pct, advance_amount, accepted_by)
  values (q.lead_id, p_quote, q.client_total, pct, round(q.client_total * pct / 100, 2), me)
  returning id into new_id;

  insert into public.lead_messages (lead_id, sender_id, kind, body) values (q.lead_id, me, 'quote_accepted', 'Quote ' || q.version);
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (q.lead_id, 'quote_accepted', me, jsonb_build_object('quote', p_quote, 'order', new_id, 'total', q.client_total));
  return new_id;
end
$$;

-- Client sends (or replaces) the screenshot of the advance. The file is uploaded first.
create function app_private.submit_advance(p_order uuid, p_path text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  o record;
  new_id uuid;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or app_private.lead_side(o.lead_id) is distinct from 'client' then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'started' then raise exception 'order_started' using errcode = '55000'; end if;
  if p_path is null or p_path !~ ('^' || p_order::text || '/[A-Za-z0-9._-]{1,200}$') then
    raise exception 'invalid_file' using errcode = '22023';
  end if;
  -- A replaced screenshot that was not checked yet is dropped.
  delete from public.order_payments where order_id = p_order and status = 'submitted';
  insert into public.order_payments (order_id, amount, proof_path, submitted_by)
  values (p_order, o.advance_amount, p_path, me) returning id into new_id;
  update public.orders set status = 'checking' where id = p_order;
  if o.status <> 'checking' then
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, me, 'advance_sent', o.code);
  end if;
  return new_id;
end
$$;

-- Starts the project: lead won, chat becomes the project chat, PM joins if there is only one.
create function app_private.start_project(p_order uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o record;
  only_pm uuid;
  pm_count integer;
begin
  select * into o from public.orders where id = p_order for update;
  update public.orders set status = 'started', started_at = now() where id = p_order;
  update public.leads set stage = 'won', stage_changed_at = now(), respond_by = null, next_step = null, next_step_at = null
  where id = o.lead_id;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (o.lead_id, 'stage', p_actor, jsonb_build_object('to', 'won', 'how', 'advance_received', 'order', p_order));
  insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, p_actor, 'project_started', o.code);

  select count(*), min(ur.user_id::text)::uuid into pm_count, only_pm
  from public.user_roles ur join public.profiles p on p.id = ur.user_id
  where ur.role_key = 'pm' and p.status = 'active';
  if pm_count = 1 then perform app_private.join_pm(p_order, only_pm, p_actor); end if;
end
$$;

create function app_private.join_pm(p_order uuid, p_pm uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare o record; pm_name text;
begin
  select * into o from public.orders where id = p_order;
  select display_name into pm_name from public.profiles where id = p_pm;
  update public.orders set pm_id = p_pm where id = p_order;
  insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, p_actor, 'pm_joined', pm_name);
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (o.lead_id, 'pm_assigned', p_actor, jsonb_build_object('order', p_order, 'pm', p_pm));
end
$$;

-- Accountant (or Owner) checks the bank. Not received needs a note for the client.
create function app_private.decide_advance(p_payment uuid, p_received boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  pay record;
  o record;
  msg text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if app_private.active_role() not in ('accountant', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into pay from public.order_payments where id = p_payment for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if pay.status <> 'submitted' then raise exception 'payment_not_waiting' using errcode = '55000'; end if;
  if p_received is null or char_length(coalesce(msg, '')) > 1000 then raise exception 'invalid_decision' using errcode = '22023'; end if;
  if not p_received and msg is null then raise exception 'note_needed' using errcode = '22023'; end if;
  select * into o from public.orders where id = pay.order_id for update;

  update public.order_payments set status = case when p_received then 'received' else 'rejected' end,
    note = msg, checked_by = me, checked_at = now()
  where id = p_payment;

  if p_received then
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, me, 'advance_received', o.code);
    perform app_private.start_project(o.id, me);
  else
    update public.orders set status = 'advance_rejected' where id = o.id;
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, me, 'advance_rejected', msg);
  end if;
end
$$;

-- Owner gives a started project without a PM to a PM.
create function app_private.assign_pm(p_order uuid, p_pm uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare o record;
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if o.status <> 'started' or o.pm_id is not null then raise exception 'pm_already_set' using errcode = '55000'; end if;
  if not exists (
    select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
    where ur.user_id = p_pm and ur.role_key = 'pm' and p.status = 'active'
  ) then raise exception 'not_a_pm' using errcode = '22023'; end if;
  perform app_private.join_pm(p_order, p_pm, (select auth.uid()));
end
$$;

create function app_private.save_bank_details(p_title text, p_bank text, p_iban text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 1 and 120
     or char_length(btrim(coalesce(p_bank, ''))) not between 1 and 120
     or upper(regexp_replace(coalesce(p_iban, ''), '\s', '', 'g')) !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{8,30}$' then
    raise exception 'invalid_bank' using errcode = '22023';
  end if;
  update public.studio_bank set account_title = btrim(p_title), bank_name = btrim(p_bank),
    iban = upper(regexp_replace(p_iban, '\s', '', 'g')), updated_by = (select auth.uid()), updated_at = now()
  where id;
end
$$;

---------------------------------------------------------------------------------------------
-- Reads that join several tables (each checks who asks)
---------------------------------------------------------------------------------------------

-- The client's quote: now also after they accepted it.
create or replace function app_private.client_quote(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare q record;
begin
  if app_private.lead_side(p_lead) is distinct from 'client' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into q from public.quotes where lead_id = p_lead and status in ('sent', 'accepted') order by version desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', q.id,
    'version', q.version,
    'status', q.status,
    'lines', (select jsonb_agg(jsonb_build_object(
                'service', t.label, 'unit', t.unit, 'qty', ql.qty,
                'amount', round(ql.qty * greatest(ql.default_price, ql.unit_price), 2)) order by ql.sort)
              from public.quote_lines ql join public.service_types t on t.key = ql.service_key
              where ql.quote_id = q.id),
    'regular_total', (select sum(round(ql.qty * greatest(ql.default_price, ql.unit_price), 2))
                      from public.quote_lines ql where ql.quote_id = q.id),
    'discount', greatest((select sum(round(ql.qty * greatest(ql.default_price, ql.unit_price), 2))
                          from public.quote_lines ql where ql.quote_id = q.id) - q.final_total, 0),
    'rush_amount', q.rush_amount,
    'total', q.client_total,
    'deadline', q.deadline,
    'free_revisions', q.free_revisions,
    'note', q.note_to_client,
    'valid_until', q.valid_until,
    'advance_pct', app_private.studio_number('advance_pct')
  );
end
$$;

-- The order as the client (or sales staff) sees it: amounts, bank account, latest payment.
create function app_private.order_status(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare o record; pay record; b record; pm_name text; side text := app_private.lead_side(p_lead);
begin
  if side is null or side = 'pm' then
    -- A Salesperson after the start still sees the status (Leads > Won).
    if not (app_private.active_role() = 'salesperson'
            and exists (select 1 from public.leads where id = p_lead and assigned_to = (select auth.uid()))) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  select * into o from public.orders where lead_id = p_lead;
  if not found then return null; end if;
  select * into pay from public.order_payments where order_id = o.id order by submitted_at desc limit 1;
  select * into b from public.studio_bank where id;
  select display_name into pm_name from public.profiles where id = o.pm_id;
  return jsonb_build_object(
    'id', o.id, 'code', o.code, 'status', o.status, 'total', o.total,
    'advance_pct', o.advance_pct, 'advance_amount', o.advance_amount,
    'started_at', o.started_at, 'pm_name', pm_name,
    'bank', case when o.status <> 'started' then jsonb_build_object('title', b.account_title, 'bank', b.bank_name, 'iban', b.iban) end,
    'payment', case when pay.id is not null then jsonb_build_object(
      'id', pay.id, 'status', pay.status, 'note', pay.note, 'proof_path', pay.proof_path, 'submitted_at', pay.submitted_at) end
  );
end
$$;

-- Accountant's list: advances waiting for a check.
create function app_private.payments_to_check() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() not in ('accountant', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'order_id', o.id, 'code', o.code, 'amount', p.amount, 'advance_pct', o.advance_pct,
      'proof_path', p.proof_path, 'submitted_at', p.submitted_at,
      'client', l.contact_name, 'project', coalesce(nullif(b.project_name, ''), o.code)) order by p.submitted_at)
    from public.order_payments p
    join public.orders o on o.id = p.order_id
    join public.leads l on l.id = o.lead_id
    left join public.lead_briefs b on b.lead_id = o.lead_id
    where p.status = 'submitted'
  ), '[]'::jsonb);
end
$$;

-- What the PM works from: the confirmed brief (the project details), items and amounts (no prices), date, revisions.
create function app_private.project_scope(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare o record; q record; b record; pm_name text;
begin
  if app_private.lead_side(p_lead) not in ('pm', 'staff') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into o from public.orders where lead_id = p_lead and status = 'started';
  if not found then return null; end if;
  select * into q from public.quotes where id = o.quote_id;
  select * into b from public.lead_briefs where lead_id = p_lead;
  select display_name into pm_name from public.profiles where id = o.pm_id;
  return jsonb_build_object(
    'order_id', o.id, 'code', o.code, 'started_at', o.started_at, 'pm_name', pm_name,
    'project_name', b.project_name, 'overview', b.overview, 'links', to_jsonb(b.links),
    'output_formats', to_jsonb(b.output_formats),
    'items', (select jsonb_agg(jsonb_build_object('service', t.label, 'unit', t.unit, 'qty', ql.qty) order by ql.sort)
              from public.quote_lines ql join public.service_types t on t.key = ql.service_key where ql.quote_id = q.id),
    'deadline', q.deadline, 'free_revisions', q.free_revisions
  );
end
$$;

-- Owner: started projects that still need a PM, and the PMs to pick from.
create function app_private.projects_needing_pm() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object('order_id', o.id, 'lead_id', o.lead_id, 'code', o.code, 'client', l.contact_name,
        'project', b.project_name, 'deadline', q.deadline, 'started_at', o.started_at) order by o.started_at)
      from public.orders o join public.leads l on l.id = o.lead_id join public.quotes q on q.id = o.quote_id
      left join public.lead_briefs b on b.lead_id = o.lead_id
      where o.status = 'started' and o.pm_id is null), '[]'::jsonb),
    'pms', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by p.display_name)
      from public.user_roles ur join public.profiles p on p.id = ur.user_id
      where ur.role_key = 'pm' and p.status = 'active'), '[]'::jsonb)
  );
end
$$;

---------------------------------------------------------------------------------------------
-- API entry points
---------------------------------------------------------------------------------------------

create function public.accept_quote(p_quote uuid) returns uuid
language sql set search_path = '' as $$ select app_private.accept_quote(p_quote) $$;
create function public.submit_advance(p_order uuid, p_path text) returns uuid
language sql set search_path = '' as $$ select app_private.submit_advance(p_order, p_path) $$;
create function public.decide_advance(p_payment uuid, p_received boolean, p_note text) returns void
language sql set search_path = '' as $$ select app_private.decide_advance(p_payment, p_received, p_note) $$;
create function public.assign_pm(p_order uuid, p_pm uuid) returns void
language sql set search_path = '' as $$ select app_private.assign_pm(p_order, p_pm) $$;
create function public.save_bank_details(p_title text, p_bank text, p_iban text) returns void
language sql set search_path = '' as $$ select app_private.save_bank_details(p_title, p_bank, p_iban) $$;
create function public.order_status(p_lead uuid) returns jsonb
language sql stable set search_path = '' as $$ select app_private.order_status(p_lead) $$;
create function public.payments_to_check() returns jsonb
language sql stable set search_path = '' as $$ select app_private.payments_to_check() $$;
create function public.project_scope(p_lead uuid) returns jsonb
language sql stable set search_path = '' as $$ select app_private.project_scope(p_lead) $$;
create function public.projects_needing_pm() returns jsonb
language sql stable set search_path = '' as $$ select app_private.projects_needing_pm() $$;

---------------------------------------------------------------------------------------------
-- Permissions and row level security
---------------------------------------------------------------------------------------------

revoke all on function
  app_private.project_started(uuid), app_private.is_project_pm(uuid), app_private.lead_person(uuid),
  app_private.message_phase(), app_private.start_project(uuid, uuid), app_private.join_pm(uuid, uuid, uuid),
  app_private.accept_quote(uuid), app_private.submit_advance(uuid, text), app_private.decide_advance(uuid, boolean, text),
  app_private.assign_pm(uuid, uuid), app_private.save_bank_details(text, text, text),
  app_private.order_status(uuid), app_private.payments_to_check(), app_private.project_scope(uuid), app_private.projects_needing_pm()
from public, anon, authenticated;
grant execute on function
  app_private.project_started(uuid), app_private.is_project_pm(uuid), app_private.lead_person(uuid),
  app_private.accept_quote(uuid), app_private.submit_advance(uuid, text), app_private.decide_advance(uuid, boolean, text),
  app_private.assign_pm(uuid, uuid), app_private.save_bank_details(text, text, text),
  app_private.order_status(uuid), app_private.payments_to_check(), app_private.project_scope(uuid), app_private.projects_needing_pm()
to authenticated;

revoke all on function
  public.accept_quote(uuid), public.submit_advance(uuid, text), public.decide_advance(uuid, boolean, text),
  public.assign_pm(uuid, uuid), public.save_bank_details(text, text, text),
  public.order_status(uuid), public.payments_to_check(), public.project_scope(uuid), public.projects_needing_pm()
from public, anon;
grant execute on function
  public.accept_quote(uuid), public.submit_advance(uuid, text), public.decide_advance(uuid, boolean, text),
  public.assign_pm(uuid, uuid), public.save_bank_details(text, text, text),
  public.order_status(uuid), public.payments_to_check(), public.project_scope(uuid), public.projects_needing_pm()
to authenticated;

revoke all on public.studio_bank, public.orders, public.order_payments from anon, authenticated;
revoke all on sequence public.order_code_seq from anon, authenticated;
grant select on public.studio_bank, public.orders, public.order_payments to authenticated;
alter table public.studio_bank enable row level security;
alter table public.orders enable row level security;
alter table public.order_payments enable row level security;

-- Bank account: Owner and Accountant directly; clients get it through order_status().
create policy studio_bank_read on public.studio_bank for select to authenticated
using ((select app_private.active_role()) in ('owner', 'accountant'));

-- Orders hold money, so the PM does not read them (they use project_scope()).
create policy orders_read on public.orders for select to authenticated
using (
  case (select app_private.active_role())
    when 'owner' then true
    when 'sales_lead' then true
    when 'accountant' then true
    when 'salesperson' then app_private.lead_person(lead_id) = 'salesperson'
    when 'client' then app_private.lead_person(lead_id) = 'client'
    else false
  end
);
create policy order_payments_read on public.order_payments for select to authenticated
using (exists (select 1 from public.orders o where o.id = order_id));

-- Leads: the Owner now sees them too, and a PM sees the leads of their projects.
drop policy leads_read on public.leads;
create policy leads_read on public.leads for select to authenticated
using (
  case (select app_private.active_role())
    when 'client' then client_id = (select auth.uid())
    when 'salesperson' then assigned_to = (select auth.uid())
    when 'sales_lead' then true
    when 'owner' then true
    when 'pm' then app_private.is_project_pm(id)
    else false
  end
);

-- Chat: the PM reads only project messages; the Salesperson reads only sales messages and
-- loses the chat when the project starts. Client, Sale Lead and Owner read everything.
drop policy lead_messages_read on public.lead_messages;
create policy lead_messages_read on public.lead_messages for select to authenticated
using (
  exists (select 1 from public.leads l where l.id = lead_id)
  and case (select app_private.active_role())
    when 'pm' then phase = 'project'
    when 'salesperson' then phase = 'sales' and not app_private.project_started(lead_id)
    else true
  end
);

-- Lead history stays with sales staff and the Owner.
drop policy lead_events_read on public.lead_events;
create policy lead_events_read on public.lead_events for select to authenticated
using (
  (select app_private.active_role()) in ('salesperson', 'sales_lead', 'owner')
  and exists (select 1 from public.leads l where l.id = lead_id)
);

---------------------------------------------------------------------------------------------
-- Payment screenshots: private bucket, one folder per order.
---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- The order's client uploads into <order id>/ while the advance is not yet received.
create policy payment_proofs_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'payment-proofs'
  and exists (
    select 1 from public.orders o join public.leads l on l.id = o.lead_id
    where o.id::text = (storage.foldername(name))[1]
      and o.status <> 'started'
      and l.client_id = (select auth.uid())
      and (select app_private.active_role()) = 'client'
  )
);
-- The client, the Accountant, Owner, Sale Lead and the lead's Salesperson can open it.
create policy payment_proofs_read on storage.objects for select to authenticated
using (
  bucket_id = 'payment-proofs'
  and exists (select 1 from public.orders o where o.id::text = (storage.foldername(name))[1])
);
