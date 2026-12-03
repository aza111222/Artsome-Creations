-- Quotes (task 6b-2). The Salesperson makes the quote from the confirmed brief.
-- Rules:
--   * Lines start at the default price (the From rate). Below that total = a discount, which the Sale Lead
--     approves. A discount above the Owner's max % needs the Owner too.
--   * No line may go below the minimum price. The database refuses it; Salespersons never see the minimum.
--   * Every discount has a reason.
--   * A deadline before the earliest date needs a rush fee or Sale Lead approval.
--   * Earliest date = studio busy until + work hours of this order / team hours per day (Mon to Fri).
-- Clients never read the quote tables; they get the sent quote from client_quote(), without
-- minimums, reasons or internal notes.

---------------------------------------------------------------------------------------------
-- Owner settings: numbers, production hours, capacity
---------------------------------------------------------------------------------------------

create table public.studio_numbers (
  key text primary key check (key in (
    'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day')),
  value numeric(10, 2) not null check (value >= 0),
  updated_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null
);

-- Sample values. The Owner changes them in Settings.
insert into public.studio_numbers (key, value) values
  ('rush_fee_pct', 30),
  ('quote_valid_days', 3),
  ('advance_pct', 50),
  ('max_discount_pct', 15),
  ('team_hours_per_day', 16);

-- Work hours per unit (per second or each). Set by the Owner with an artist; later timer data helps.
create table public.service_production_hours (
  service_key text primary key references public.service_types (key),
  hours_per_unit numeric(8, 2) not null check (hours_per_unit >= 0 and hours_per_unit <= 1000),
  updated_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.service_production_hours (service_key, hours_per_unit) values
  ('frame_by_frame', 6),
  ('rigged_character', 2),
  ('gif', 4),
  ('stream_overlay', 10),
  ('static_emotes', 3),
  ('animated_emotes', 6),
  ('video_editing', 0.2),
  ('other', 4);

-- One row: until when the team is already busy. Manual for now (6b-3 fills it from open orders).
create table public.studio_capacity (
  id boolean primary key default true check (id),
  busy_until date,
  updated_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.studio_capacity (id) values (true);

create function app_private.studio_number(p_key text) returns numeric
language sql stable security definer set search_path = ''
as $$ select value from public.studio_numbers where key = p_key $$;

---------------------------------------------------------------------------------------------
-- Quotes
---------------------------------------------------------------------------------------------

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  version integer not null check (version >= 1),
  -- draft -> needs_approval -> sent; rejected goes back to the Salesperson; an older sent one is superseded.
  status text not null default 'draft'
    check (status in ('draft', 'needs_approval', 'rejected', 'sent', 'superseded')),
  created_by uuid references public.profiles (id),
  target_total numeric(10, 2) check (target_total is null or (target_total > 0 and target_total <= 1000000)),
  default_total numeric(10, 2) not null default 0,
  final_total numeric(10, 2) not null default 0,
  rush boolean not null default false,
  rush_pct numeric(6, 2) not null default 0,
  rush_amount numeric(10, 2) not null default 0,
  client_total numeric(10, 2) not null default 0,
  discount_amount numeric(10, 2) not null default 0,
  discount_pct numeric(6, 2) not null default 0,
  discount_reason text check (discount_reason is null or discount_reason in (
    'client_budget', 'repeat_client', 'big_order', 'competitor', 'other')),
  deadline date,
  earliest_date date,
  work_hours numeric(10, 2) not null default 0,
  free_revisions integer not null default 2 check (free_revisions between 0 and 20),
  note_to_client text check (note_to_client is null or char_length(note_to_client) <= 1000),
  needs_discount_ok boolean not null default false,
  needs_date_ok boolean not null default false,
  needs_owner boolean not null default false,
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 1000),
  sent_at timestamptz,
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (lead_id, version),
  constraint quotes_reason_when_discount check (discount_amount <= 0 or discount_reason is not null)
);
-- Only one quote per lead can be in the works at a time.
create unique index quotes_one_open_idx on public.quotes (lead_id) where status in ('draft', 'needs_approval', 'rejected');
create index quotes_status_idx on public.quotes (status, submitted_at);
create index quotes_created_by_idx on public.quotes (created_by);
create index quotes_decided_by_idx on public.quotes (decided_by);

create table public.quote_lines (
  id bigint generated always as identity primary key,
  quote_id uuid not null references public.quotes (id) on delete cascade,
  sort integer not null,
  service_key text not null references public.service_types (key),
  qty numeric(10, 2) not null check (qty > 0 and qty <= 100000),
  unit_price numeric(10, 2) not null check (unit_price >= 0 and unit_price <= 100000),
  default_price numeric(10, 2) not null,
  -- unit_price after a "match budget" total is spread over the lines.
  final_price numeric(10, 2) not null,
  unique (quote_id, sort)
);
create index quote_lines_quote_idx on public.quote_lines (quote_id);
create index quote_lines_service_idx on public.quote_lines (service_key);

create trigger quotes_touch before update on public.quotes
for each row execute function app_private.touch_updated_at();

-- Chat cards for quotes.
alter table public.lead_messages drop constraint lead_messages_kind_check;
alter table public.lead_messages add constraint lead_messages_kind_check
  check (kind in ('text', 'brief_sent', 'brief_confirmed', 'brief_changes', 'quote_sent'));

---------------------------------------------------------------------------------------------
-- Price check: the one place quote numbers are worked out.
---------------------------------------------------------------------------------------------

-- Monday to Friday after p_from, p_days work days later.
create function app_private.add_work_days(p_from date, p_days integer) returns date
language plpgsql immutable set search_path = ''
as $$
declare d date := p_from; left_days integer := greatest(p_days, 0);
begin
  while left_days > 0 loop
    d := d + 1;
    if extract(isodow from d) < 6 then left_days := left_days - 1; end if;
  end loop;
  return d;
end
$$;

-- p_lines: [{"service": "gif", "qty": 3, "price": 12}, ...]. price may be left out (default price).
-- Returns the numbers and the problems. Minimum prices never leave this function: only which
-- services are below it.
create function app_private.price_quote(p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  item jsonb;
  n integer := 0;
  svc text;
  q numeric;
  pr numeric;
  dflt numeric;
  mn numeric;
  hrs numeric;
  lines jsonb := '[]';
  below text[] := '{}';
  default_total numeric := 0;
  lines_total numeric := 0;
  final_total numeric;
  factor numeric := 1;
  work_hours numeric := 0;
  team_hours numeric := coalesce(app_private.studio_number('team_hours_per_day'), 8);
  max_pct numeric := coalesce(app_private.studio_number('max_discount_pct'), 0);
  rush_pct numeric := case when coalesce(p_rush, false) then coalesce(app_private.studio_number('rush_fee_pct'), 0) else 0 end;
  busy date := (select busy_until from public.studio_capacity);
  earliest date;
  discount numeric;
  pct numeric;
  rush_amount numeric;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'invalid_lines' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_lines) loop
    begin
      svc := item ->> 'service';
      q := (item ->> 'qty')::numeric;
      pr := (item ->> 'price')::numeric;
    exception when others then
      raise exception 'invalid_lines' using errcode = '22023';
    end;
    select r.price_low, coalesce(f.price_min, 0), coalesce(h.hours_per_unit, 0) into dflt, mn, hrs
    from public.service_types t
    join public.service_rates r on r.service_key = t.key
    left join public.service_rate_floors f on f.service_key = t.key
    left join public.service_production_hours h on h.service_key = t.key
    where t.key = svc and t.is_active;
    if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
    pr := coalesce(pr, dflt);
    if q is null or q <= 0 or q > 100000 or round(q, 2) <> q
       or pr < 0 or pr > 100000 or round(pr, 2) <> pr then
      raise exception 'invalid_lines' using errcode = '22023';
    end if;
    n := n + 1;
    lines := lines || jsonb_build_object('sort', n, 'service', svc, 'qty', q, 'price', pr, 'default', dflt, 'min', mn);
    default_total := default_total + round(q * dflt, 2);
    lines_total := lines_total + round(q * pr, 2);
    work_hours := work_hours + q * hrs;
  end loop;

  if p_target is not null and (p_target <= 0 or p_target > 1000000 or round(p_target, 2) <> p_target) then
    raise exception 'invalid_total' using errcode = '22023';
  end if;
  final_total := coalesce(p_target, lines_total);
  if lines_total > 0 then factor := final_total / lines_total; end if;

  -- Spread the total over the lines and check each against its minimum.
  select jsonb_agg(l - 'min' || jsonb_build_object('final', round((l ->> 'price')::numeric * factor, 2)) order by (l ->> 'sort')::int),
         coalesce(array_agg(distinct l ->> 'service') filter (
           where round((l ->> 'price')::numeric * factor, 2) < (l ->> 'min')::numeric), '{}')
  into lines, below
  from jsonb_array_elements(lines) as l;

  discount := greatest(default_total - final_total, 0);
  pct := case when default_total > 0 then round(discount * 100 / default_total, 2) else 0 end;
  rush_amount := round(final_total * rush_pct / 100, 2);
  earliest := app_private.add_work_days(greatest(current_date, coalesce(busy, current_date)),
                                        ceil(work_hours / greatest(team_hours, 1))::int);

  return jsonb_build_object(
    'lines', lines,
    'default_total', default_total,
    'lines_total', lines_total,
    'final_total', final_total,
    'discount', discount,
    'discount_pct', pct,
    'max_discount_pct', max_pct,
    'over_max', pct > max_pct,
    'below_min', to_jsonb(below),
    'rush_pct', rush_pct,
    'rush_amount', rush_amount,
    'client_total', final_total + rush_amount,
    'work_hours', round(work_hours, 2),
    'earliest', earliest,
    'early', p_deadline is not null and p_deadline < earliest and not coalesce(p_rush, false)
  );
end
$$;

---------------------------------------------------------------------------------------------
-- Actions
---------------------------------------------------------------------------------------------

-- Live numbers for the quote panel (no saving).
create function app_private.preview_quote(p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return app_private.price_quote(p_lines, p_target, p_rush, p_deadline);
end
$$;

-- Create or update the open quote of a lead. Returns its id. Saving a rejected quote makes it a draft again.
create function app_private.save_quote(
  p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date,
  p_free_revisions integer, p_note text, p_reason text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  l record;
  calc jsonb;
  qid uuid;
  st text;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  ln jsonb;
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.stage in ('won', 'lost') then raise exception 'lead_closed' using errcode = '55000'; end if;
  if (select status from public.lead_briefs where lead_id = p_lead) is distinct from 'confirmed' then
    raise exception 'brief_not_confirmed' using errcode = '55000';
  end if;
  if p_free_revisions is null or p_free_revisions not between 0 and 20
     or char_length(coalesce(note, '')) > 1000
     or (p_deadline is not null and p_deadline < current_date) then
    raise exception 'invalid_quote' using errcode = '22023';
  end if;

  calc := app_private.price_quote(p_lines, p_target, p_rush, p_deadline);
  if (calc ->> 'discount')::numeric > 0 and p_reason is null then
    raise exception 'discount_reason_needed' using errcode = '22023';
  end if;
  if p_reason is not null and p_reason not in ('client_budget', 'repeat_client', 'big_order', 'competitor', 'other') then
    raise exception 'invalid_quote' using errcode = '22023';
  end if;

  select id, status into qid, st from public.quotes
  where lead_id = p_lead and status in ('draft', 'needs_approval', 'rejected') for update;
  if st = 'needs_approval' then raise exception 'quote_locked' using errcode = '55000'; end if;

  if qid is null then
    insert into public.quotes (lead_id, version, created_by)
    values (p_lead, coalesce((select max(version) from public.quotes where lead_id = p_lead), 0) + 1, me)
    returning id into qid;
  end if;

  update public.quotes set
    status = 'draft',
    target_total = p_target,
    default_total = (calc ->> 'default_total')::numeric,
    final_total = (calc ->> 'final_total')::numeric,
    rush = coalesce(p_rush, false),
    rush_pct = (calc ->> 'rush_pct')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    discount_reason = case when (calc ->> 'discount')::numeric > 0 then p_reason end,
    deadline = p_deadline,
    earliest_date = (calc ->> 'earliest')::date,
    work_hours = (calc ->> 'work_hours')::numeric,
    free_revisions = p_free_revisions,
    note_to_client = note
  where id = qid;

  delete from public.quote_lines where quote_id = qid;
  for ln in select value from jsonb_array_elements(calc -> 'lines') loop
    insert into public.quote_lines (quote_id, sort, service_key, qty, unit_price, default_price, final_price)
    values (qid, (ln ->> 'sort')::int, ln ->> 'service', (ln ->> 'qty')::numeric, (ln ->> 'price')::numeric,
            (ln ->> 'default')::numeric, (ln ->> 'final')::numeric);
  end loop;
  return qid;
end
$$;

-- Puts a quote in front of the client: older sent versions are superseded, a chat card is added.
create function app_private.deliver_quote(p_quote uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare q record; valid_days integer := coalesce(app_private.studio_number('quote_valid_days'), 3)::int;
begin
  select * into q from public.quotes where id = p_quote;
  update public.quotes set status = 'superseded' where lead_id = q.lead_id and status = 'sent' and id <> p_quote;
  update public.quotes set status = 'sent', sent_at = now(), valid_until = now() + make_interval(days => valid_days)
  where id = p_quote;
  insert into public.lead_messages (lead_id, sender_id, kind, body)
  values (q.lead_id, p_actor, 'quote_sent', 'Quote ' || q.version);
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (q.lead_id, 'quote_sent', p_actor, jsonb_build_object('quote', p_quote, 'version', q.version, 'total', q.client_total));
end
$$;

-- Returns 'sent', or 'needs_approval' when the Sale Lead must look first.
create function app_private.submit_quote(p_quote uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  q record;
  calc jsonb;
  lines jsonb;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or app_private.lead_side(q.lead_id) is distinct from 'staff' then
    raise exception 'quote_not_found' using errcode = 'P0002';
  end if;
  if q.status <> 'draft' then raise exception 'quote_locked' using errcode = '55000'; end if;
  if (select stage from public.leads where id = q.lead_id) in ('won', 'lost') then
    raise exception 'lead_closed' using errcode = '55000';
  end if;
  if q.deadline is null then raise exception 'deadline_needed' using errcode = '22023'; end if;
  if q.deadline < current_date then raise exception 'invalid_quote' using errcode = '22023'; end if;

  -- Check again with today's rates and minimums.
  select jsonb_agg(jsonb_build_object('service', service_key, 'qty', qty, 'price', unit_price) order by sort)
  into lines from public.quote_lines where quote_id = p_quote;
  calc := app_private.price_quote(lines, q.target_total, q.rush, q.deadline);
  if jsonb_array_length(calc -> 'below_min') > 0 then
    raise exception 'below_minimum' using errcode = '22023', detail = (calc -> 'below_min')::text;
  end if;
  if (calc ->> 'discount')::numeric > 0 and q.discount_reason is null then
    raise exception 'discount_reason_needed' using errcode = '22023';
  end if;

  update public.quotes set
    submitted_at = now(),
    default_total = (calc ->> 'default_total')::numeric,
    final_total = (calc ->> 'final_total')::numeric,
    rush_pct = (calc ->> 'rush_pct')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    earliest_date = (calc ->> 'earliest')::date,
    work_hours = (calc ->> 'work_hours')::numeric,
    needs_discount_ok = (calc ->> 'discount')::numeric > 0,
    needs_date_ok = (calc ->> 'early')::boolean,
    needs_owner = (calc ->> 'over_max')::boolean,
    decided_by = null, decided_at = null, decision_note = null
  where id = p_quote;

  if (calc ->> 'discount')::numeric > 0 or (calc ->> 'early')::boolean then
    update public.quotes set status = 'needs_approval' where id = p_quote;
    insert into public.lead_events (lead_id, kind, actor_id, details)
    values (q.lead_id, 'quote_needs_approval', me, jsonb_build_object(
      'quote', p_quote, 'discount', (calc ->> 'discount')::numeric > 0, 'early', (calc ->> 'early')::boolean,
      'owner', (calc ->> 'over_max')::boolean));
    return 'needs_approval';
  end if;

  perform app_private.deliver_quote(p_quote, me);
  return 'sent';
end
$$;

-- Salesperson takes a waiting quote back to edit it.
create function app_private.withdraw_quote(p_quote uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare q record;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or app_private.lead_side(q.lead_id) is distinct from 'staff' then
    raise exception 'quote_not_found' using errcode = 'P0002';
  end if;
  if q.status <> 'needs_approval' then raise exception 'quote_locked' using errcode = '55000'; end if;
  update public.quotes set status = 'draft', submitted_at = null where id = p_quote;
end
$$;

-- Sale Lead (or Owner) decides. p_total / p_deadline: optional changes made while approving.
-- A discount above the max % can only be approved by the Owner.
create function app_private.decide_quote(
  p_quote uuid, p_approve boolean, p_note text, p_total numeric, p_deadline date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  my_role text := app_private.active_role();
  q record;
  calc jsonb;
  lines jsonb;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  new_total numeric;
  new_deadline date;
  changed boolean;
  ln jsonb;
begin
  if my_role not in ('sales_lead', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into q from public.quotes where id = p_quote for update;
  if not found then raise exception 'quote_not_found' using errcode = 'P0002'; end if;
  if q.status <> 'needs_approval' then raise exception 'quote_not_waiting' using errcode = '55000'; end if;
  if p_approve is null or char_length(coalesce(note, '')) > 1000 then raise exception 'invalid_decision' using errcode = '22023'; end if;

  new_total := coalesce(p_total, q.target_total);
  new_deadline := coalesce(p_deadline, q.deadline);
  changed := new_total is distinct from q.target_total or new_deadline is distinct from q.deadline;
  if (not p_approve or changed) and note is null then raise exception 'note_needed' using errcode = '22023'; end if;
  if new_deadline < current_date then raise exception 'invalid_quote' using errcode = '22023'; end if;

  if not p_approve then
    update public.quotes set status = 'rejected', decided_by = me, decided_at = now(), decision_note = note where id = p_quote;
    insert into public.lead_events (lead_id, kind, actor_id, details)
    values (q.lead_id, 'quote_rejected', me, jsonb_build_object('quote', p_quote, 'note', note));
    return;
  end if;

  select jsonb_agg(jsonb_build_object('service', service_key, 'qty', qty, 'price', unit_price) order by sort)
  into lines from public.quote_lines where quote_id = p_quote;
  calc := app_private.price_quote(lines, new_total, q.rush, new_deadline);
  if jsonb_array_length(calc -> 'below_min') > 0 then
    raise exception 'below_minimum' using errcode = '22023', detail = (calc -> 'below_min')::text;
  end if;
  if (calc ->> 'over_max')::boolean and my_role <> 'owner' then
    raise exception 'owner_must_approve' using errcode = '42501';
  end if;

  update public.quotes set
    target_total = new_total,
    deadline = new_deadline,
    final_total = (calc ->> 'final_total')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    discount_reason = case when (calc ->> 'discount')::numeric > 0 then coalesce(q.discount_reason, 'other') end,
    earliest_date = (calc ->> 'earliest')::date,
    decided_by = me, decided_at = now(), decision_note = note
  where id = p_quote;
  if changed then
    for ln in select value from jsonb_array_elements(calc -> 'lines') loop
      update public.quote_lines set final_price = (ln ->> 'final')::numeric
      where quote_id = p_quote and sort = (ln ->> 'sort')::int;
    end loop;
  end if;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (q.lead_id, 'quote_approved', me, jsonb_build_object('quote', p_quote, 'changed', changed, 'note', note));
  perform app_private.deliver_quote(p_quote, me);
end
$$;

-- What the client sees of their latest sent quote: no minimums, reasons or internal notes.
create function app_private.client_quote(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare q record;
begin
  if app_private.lead_side(p_lead) is distinct from 'client' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into q from public.quotes where lead_id = p_lead and status = 'sent' order by version desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'id', q.id,
    'version', q.version,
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

-- Owner settings.
create function app_private.save_quote_rules(p_values jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare k text; v numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_values) is distinct from 'object' then raise exception 'invalid_setting' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_values) loop
    begin v := (p_values ->> k)::numeric; exception when others then raise exception 'invalid_setting' using errcode = '22023'; end;
    if v is null or v < 0 or round(v, 2) <> v
       or (k in ('rush_fee_pct', 'max_discount_pct') and v > 100)
       or (k = 'advance_pct' and (v < 1 or v > 100))
       or (k = 'quote_valid_days' and (v < 1 or v > 60 or v <> trunc(v)))
       or (k = 'team_hours_per_day' and (v < 1 or v > 1000)) then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
    update public.studio_numbers set value = v, updated_at = now(), updated_by = (select auth.uid()) where key = k;
    if not found then raise exception 'setting_not_found' using errcode = 'P0002'; end if;
  end loop;
end
$$;

-- p_hours: {"gif": 4, "rigged_character": 2, ...}
create function app_private.save_production_hours(p_hours jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare k text; v numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_hours) is distinct from 'object' then raise exception 'invalid_setting' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_hours) loop
    begin v := (p_hours ->> k)::numeric; exception when others then raise exception 'invalid_setting' using errcode = '22023'; end;
    if v is null or v < 0 or v > 1000 or round(v, 2) <> v then raise exception 'invalid_setting' using errcode = '22023'; end if;
    if not exists (select 1 from public.service_types where key = k) then raise exception 'service_not_found' using errcode = 'P0002'; end if;
    insert into public.service_production_hours (service_key, hours_per_unit, updated_at, updated_by)
    values (k, v, now(), (select auth.uid()))
    on conflict (service_key) do update set hours_per_unit = excluded.hours_per_unit,
      updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  end loop;
end
$$;

-- Sale Lead, PM or Owner. null clears it (team is free now).
create function app_private.set_busy_until(p_date date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() not in ('sales_lead', 'pm', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_date is not null and (p_date < current_date or p_date > current_date + 365) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update public.studio_capacity set busy_until = p_date, updated_at = now(), updated_by = (select auth.uid());
end
$$;

---------------------------------------------------------------------------------------------
-- API entry points (caller's rights, forward to the checks above)
---------------------------------------------------------------------------------------------

create function public.preview_quote(p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date)
returns jsonb language sql stable set search_path = ''
as $$ select app_private.preview_quote(p_lead, p_lines, p_target, p_rush, p_deadline) $$;
create function public.save_quote(
  p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date,
  p_free_revisions integer, p_note text, p_reason text
) returns uuid language sql set search_path = ''
as $$ select app_private.save_quote(p_lead, p_lines, p_target, p_rush, p_deadline, p_free_revisions, p_note, p_reason) $$;
create function public.submit_quote(p_quote uuid) returns text
language sql set search_path = '' as $$ select app_private.submit_quote(p_quote) $$;
create function public.withdraw_quote(p_quote uuid) returns void
language sql set search_path = '' as $$ select app_private.withdraw_quote(p_quote) $$;
create function public.decide_quote(p_quote uuid, p_approve boolean, p_note text, p_total numeric, p_deadline date)
returns void language sql set search_path = ''
as $$ select app_private.decide_quote(p_quote, p_approve, p_note, p_total, p_deadline) $$;
create function public.client_quote(p_lead uuid) returns jsonb
language sql stable set search_path = '' as $$ select app_private.client_quote(p_lead) $$;
create function public.save_quote_rules(p_values jsonb) returns void
language sql set search_path = '' as $$ select app_private.save_quote_rules(p_values) $$;
create function public.save_production_hours(p_hours jsonb) returns void
language sql set search_path = '' as $$ select app_private.save_production_hours(p_hours) $$;
create function public.set_busy_until(p_date date) returns void
language sql set search_path = '' as $$ select app_private.set_busy_until(p_date) $$;

---------------------------------------------------------------------------------------------
-- Permissions and row level security
---------------------------------------------------------------------------------------------

revoke all on function
  app_private.studio_number(text), app_private.add_work_days(date, integer),
  app_private.price_quote(jsonb, numeric, boolean, date), app_private.deliver_quote(uuid, uuid),
  app_private.preview_quote(uuid, jsonb, numeric, boolean, date),
  app_private.save_quote(uuid, jsonb, numeric, boolean, date, integer, text, text),
  app_private.submit_quote(uuid), app_private.withdraw_quote(uuid),
  app_private.decide_quote(uuid, boolean, text, numeric, date), app_private.client_quote(uuid),
  app_private.save_quote_rules(jsonb), app_private.save_production_hours(jsonb), app_private.set_busy_until(date)
from public, anon, authenticated;
grant execute on function
  app_private.preview_quote(uuid, jsonb, numeric, boolean, date),
  app_private.save_quote(uuid, jsonb, numeric, boolean, date, integer, text, text),
  app_private.submit_quote(uuid), app_private.withdraw_quote(uuid),
  app_private.decide_quote(uuid, boolean, text, numeric, date), app_private.client_quote(uuid),
  app_private.save_quote_rules(jsonb), app_private.save_production_hours(jsonb), app_private.set_busy_until(date)
to authenticated;

revoke all on function
  public.preview_quote(uuid, jsonb, numeric, boolean, date),
  public.save_quote(uuid, jsonb, numeric, boolean, date, integer, text, text),
  public.submit_quote(uuid), public.withdraw_quote(uuid),
  public.decide_quote(uuid, boolean, text, numeric, date), public.client_quote(uuid),
  public.save_quote_rules(jsonb), public.save_production_hours(jsonb), public.set_busy_until(date)
from public, anon;
grant execute on function
  public.preview_quote(uuid, jsonb, numeric, boolean, date),
  public.save_quote(uuid, jsonb, numeric, boolean, date, integer, text, text),
  public.submit_quote(uuid), public.withdraw_quote(uuid),
  public.decide_quote(uuid, boolean, text, numeric, date), public.client_quote(uuid),
  public.save_quote_rules(jsonb), public.save_production_hours(jsonb), public.set_busy_until(date)
to authenticated;

revoke all on public.studio_numbers, public.service_production_hours, public.studio_capacity,
  public.quotes, public.quote_lines from anon, authenticated;
grant select on public.studio_numbers, public.service_production_hours, public.studio_capacity,
  public.quotes, public.quote_lines to authenticated;
alter table public.studio_numbers enable row level security;
alter table public.service_production_hours enable row level security;
alter table public.studio_capacity enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;

-- Quote rules, hours and capacity: sales staff, PM and Owner/Admin. Not clients or artists.
create policy studio_numbers_read on public.studio_numbers for select to authenticated
using ((select app_private.active_role()) in ('salesperson', 'sales_lead', 'pm', 'admin', 'owner'));
create policy service_production_hours_read on public.service_production_hours for select to authenticated
using ((select app_private.active_role()) in ('salesperson', 'sales_lead', 'pm', 'admin', 'owner'));
create policy studio_capacity_read on public.studio_capacity for select to authenticated
using ((select app_private.active_role()) in ('salesperson', 'sales_lead', 'pm', 'admin', 'owner'));

-- Quotes: the lead's Salesperson, every Sale Lead, and the Owner (who approves big discounts).
-- Clients read only through client_quote().
create policy quotes_read on public.quotes for select to authenticated
using (
  case (select app_private.active_role())
    when 'owner' then true
    when 'sales_lead' then true
    when 'salesperson' then exists (select 1 from public.leads l where l.id = lead_id and l.assigned_to = (select auth.uid()))
    else false
  end
);
create policy quote_lines_read on public.quote_lines for select to authenticated
using (exists (select 1 from public.quotes q where q.id = quote_id));
