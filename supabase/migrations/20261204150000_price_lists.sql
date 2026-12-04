-- Two price lists (owner, 4 Dec): Pakistan pays in PKR at Pakistan prices, everyone else in USD.
-- * The Owner sets both lists. A service without a PKR price is not offered to PKR clients.
-- * The currency of a lead is guessed from signals the client never sees: network country and
--   company (Cloudflare), time zone, browser language, phone code. Unsure or VPN-like means USD.
-- * Nobody picks the region. The first quote a client gets locks it. A Salesperson can ask for the other
--   list with a reason (a client who insists); the Sale Lead or Owner approves or declines. The Accountant can mark a PKR payment as "paid from abroad": the client moves to USD.
-- * The signals are kept for the Owner's numbers (where clients come from); staff screens don't show them.
-- * Money columns of the PKR list allow bigger numbers (rupees).

---------------------------------------------------------------------------------------------
-- Rates in PKR
---------------------------------------------------------------------------------------------

alter table public.service_rates
  add column price_low_pkr numeric(12, 2),
  add column price_high_pkr numeric(12, 2),
  add constraint service_rates_pkr_check check (
    (price_low_pkr is null and price_high_pkr is null)
    or (price_low_pkr >= 0 and price_high_pkr >= price_low_pkr and price_high_pkr <= 10000000));
alter table public.service_rate_floors
  add column price_min_pkr numeric(12, 2) check (price_min_pkr is null or price_min_pkr >= 0);

-- p_rates: [{"key": "gif", "low": 15, "high": 30, "min": 12, "low_pkr": 3000, "high_pkr": 6000, "min_pkr": 2500}, ...]
-- The three PKR numbers are all given or all left out (no PKR price yet).
create or replace function app_private.save_service_rates(p_rates jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  item jsonb;
  k text;
  lo numeric; hi numeric; mn numeric;
  plo numeric; phi numeric; pmn numeric;
begin
  if app_private.active_role() is distinct from 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rates) is distinct from 'array' or jsonb_array_length(p_rates) = 0 then
    raise exception 'invalid_rate' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_rates) loop
    begin
      k := item ->> 'key';
      lo := (item ->> 'low')::numeric;
      hi := (item ->> 'high')::numeric;
      mn := (item ->> 'min')::numeric;
      plo := (item ->> 'low_pkr')::numeric;
      phi := (item ->> 'high_pkr')::numeric;
      pmn := (item ->> 'min_pkr')::numeric;
    exception when others then
      raise exception 'invalid_rate' using errcode = '22023';
    end;
    if k is null or lo is null or hi is null or mn is null
      or mn < 0 or mn > lo or lo > hi or hi > 100000
      or round(lo, 2) <> lo or round(hi, 2) <> hi or round(mn, 2) <> mn then
      raise exception 'invalid_rate' using errcode = '22023';
    end if;
    if num_nulls(plo, phi, pmn) not in (0, 3)
      or (plo is not null and (pmn < 0 or pmn > plo or plo > phi or phi > 10000000
          or round(plo, 2) <> plo or round(phi, 2) <> phi or round(pmn, 2) <> pmn)) then
      raise exception 'invalid_rate' using errcode = '22023';
    end if;
    if not exists (select 1 from public.service_types where key = k) then
      raise exception 'service_not_found' using errcode = 'P0002';
    end if;

    insert into public.service_rates (service_key, price_low, price_high, price_low_pkr, price_high_pkr, updated_at, updated_by)
    values (k, lo, hi, plo, phi, now(), me)
    on conflict (service_key) do update
      set price_low = excluded.price_low, price_high = excluded.price_high,
          price_low_pkr = excluded.price_low_pkr, price_high_pkr = excluded.price_high_pkr,
          updated_at = excluded.updated_at, updated_by = excluded.updated_by;
    insert into public.service_rate_floors (service_key, price_min, price_min_pkr)
    values (k, mn, pmn)
    on conflict (service_key) do update set price_min = excluded.price_min, price_min_pkr = excluded.price_min_pkr;
  end loop;
end
$$;

---------------------------------------------------------------------------------------------
-- Region of a lead and of a client
---------------------------------------------------------------------------------------------

alter table public.leads
  add column currency text not null default 'USD' check (currency in ('PKR', 'USD')),
  -- What the region guess saw: {"country": "PK", "network": "PTCL", "datacenter": false, "tz": "Asia/Karachi", "lang": "en-PK"}
  add column region_signals jsonb,
  -- The signals did not agree (or looked like a VPN): the Salesperson sees "check region".
  add column region_check boolean not null default false,
  -- Salesperson asks for the other list (e.g. a Pakistani abroad who insists on Pakistan rates).
  -- The Sale Lead or Owner approves or declines; the answer note goes back to the Salesperson.
  add column region_request text check (region_request in ('PKR', 'USD')),
  add column region_request_note text check (char_length(region_request_note) <= 300),
  add column region_requested_by uuid references public.profiles (id) on delete set null,
  add column region_requested_at timestamptz,
  add column region_decision_note text check (char_length(region_decision_note) <= 300);
create index leads_region_requested_by_idx on public.leads (region_requested_by);

-- Set by the first quote; later only by the Sale Lead, Owner or the "paid from abroad" mark.
create table public.client_regions (
  client_id uuid primary key references public.profiles (id) on delete cascade,
  currency text not null check (currency in ('PKR', 'USD')),
  reason text not null check (char_length(reason) between 1 and 300),
  set_by uuid references public.profiles (id) on delete set null,
  set_at timestamptz not null default now()
);
create index client_regions_set_by_idx on public.client_regions (set_by);
revoke all on public.client_regions from anon, authenticated;
alter table public.client_regions enable row level security;

create function app_private.client_currency(p_client uuid) returns text
language sql stable security definer set search_path = ''
as $$ select currency from public.client_regions where client_id = p_client $$;

-- Keeps only the known signal fields, short.
create function app_private.clean_signals(p jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(p) = 'object' then jsonb_strip_nulls(jsonb_build_object(
    'country', left(upper(p ->> 'country'), 2),
    'network', left(p ->> 'network', 80),
    'datacenter', case when jsonb_typeof(p -> 'datacenter') = 'boolean' then (p ->> 'datacenter')::boolean end,
    'tz', left(p ->> 'tz', 60),
    'lang', left(p ->> 'lang', 20))) end
$$;

-- PKR only when every signal that is there points to Pakistan and at least the network or the
-- time zone does. Any foreign signal, or a data-center network (VPN), gives USD.
-- check = true when the signals disagree or look like a VPN.
create function app_private.region_guess(p_signals jsonb, p_phone text) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  s jsonb := coalesce(app_private.clean_signals(p_signals), '{}');
  phone text := regexp_replace(coalesce(p_phone, ''), '[ ()-]', '', 'g');
  pk integer := 0;
  away integer := 0;
  vpn boolean := coalesce((s ->> 'datacenter')::boolean, false);
begin
  if s ->> 'country' = 'PK' then pk := pk + 1; elsif s ? 'country' and s ->> 'country' not in ('', 'XX', 'T1') then away := away + 1; end if;
  if s ->> 'tz' = 'Asia/Karachi' then pk := pk + 1; elsif s ? 'tz' and s ->> 'tz' <> '' then away := away + 1; end if;
  if phone ~ '^(\+92|0092|03)' then pk := pk + 1; elsif phone ~ '^(\+|00)' then away := away + 1; end if;

  if vpn then return jsonb_build_object('currency', 'USD', 'check', true); end if;
  if pk > 0 and away = 0 and (s ->> 'country' = 'PK' or s ->> 'tz' = 'Asia/Karachi') then
    -- Network country unknown (not behind Cloudflare): PKR, but worth a look.
    return jsonb_build_object('currency', 'PKR', 'check', coalesce(s ->> 'country', '') <> 'PK');
  end if;
  return jsonb_build_object('currency', 'USD', 'check', pk > 0);
end
$$;

---------------------------------------------------------------------------------------------
-- Quotes, orders and payments carry the currency
---------------------------------------------------------------------------------------------

alter table public.quotes add column currency text not null default 'USD' check (currency in ('PKR', 'USD'));
alter table public.quote_lines drop constraint quote_lines_unit_price_check;
alter table public.quote_lines add constraint quote_lines_unit_price_check check (unit_price >= 0 and unit_price <= 10000000);
alter table public.quotes drop constraint quotes_target_total_check;
alter table public.quotes add constraint quotes_target_total_check
  check (target_total is null or (target_total > 0 and target_total <= 100000000));

-- An order takes the currency of its quote.
create function app_private.order_currency() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.currency := coalesce((select currency from public.quotes where id = new.quote_id), new.currency);
  return new;
end
$$;
create trigger orders_currency before insert on public.orders
for each row execute function app_private.order_currency();

alter table public.order_payments add column from_abroad boolean not null default false;
-- The client's network when they sent the payment (country, company). A PKR payment from a foreign
-- network is marked for the Accountant.
alter table public.order_payments add column signals jsonb;


-- The guide price in a currency. A service without a price in that currency is left out.
create function app_private.estimate_brief(
  p_services text[], p_length integer, p_scenes integer, p_characters integer, p_currency text
) returns table (low numeric, high numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not app_private.is_enabled() then
    raise exception 'account_unavailable' using errcode = '42501';
  end if;
  if p_currency not in ('PKR', 'USD') then raise exception 'invalid_currency' using errcode = '22023'; end if;
  return query
  with r as (
    select t.key, t.unit,
           case when p_currency = 'PKR' then x.price_low_pkr else x.price_low end as lo,
           case when p_currency = 'PKR' then x.price_high_pkr else x.price_high end as hi
    from public.service_types t join public.service_rates x on x.service_key = t.key
    where t.key = any (p_services) and t.is_active
  )
  select
    round(coalesce(sum(case r.unit
      when 'second' then r.lo * greatest(coalesce(p_length, 5), 1) * greatest(coalesce(p_characters, 1), 1)
      else r.lo * greatest(coalesce(p_scenes, 1), 1) end), 0)),
    round(coalesce(sum(case r.unit
      when 'second' then r.hi * greatest(coalesce(p_length, 5), 1) * greatest(coalesce(p_characters, 1), 1)
      else r.hi * greatest(coalesce(p_scenes, 1), 1) end), 0))
  from r where r.lo is not null;
end
$$;

-- The old four-argument form stays for anything still calling it: USD.
create or replace function app_private.estimate_brief(
  p_services text[], p_length integer, p_scenes integer, p_characters integer
) returns table (low numeric, high numeric)
language sql stable security definer set search_path = ''
as $$ select * from app_private.estimate_brief(p_services, p_length, p_scenes, p_characters, 'USD') $$;


drop function public.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text);
drop function app_private.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text);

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
  p_phone text,
  p_signals jsonb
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
  region jsonb;
  cur text;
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
  -- Currency: the client's locked region, else a guess from the signals (unsure means USD).
  region := app_private.region_guess(p_signals, p_phone);
  cur := coalesce(app_private.client_currency(me), region ->> 'currency');
  if cur = 'PKR' and exists (
    select 1 from unnest(p_services) s join public.service_rates x on x.service_key = s where x.price_low_pkr is null
  ) then
    raise exception 'invalid_services' using errcode = '22023';
  end if;
  select * into est from app_private.estimate_brief(p_services, p_length_seconds, p_scenes, p_characters, cur);

  -- One lead at a time picks a Salesperson, so two leads never see the same counts.
  perform pg_advisory_xact_lock(hashtext('app_private.lead_assignment'));
  assignee := app_private.pick_salesperson();

  insert into public.leads (client_id, contact_name, contact_email, contact_phone, source, assigned_to, respond_by,
                            currency, region_signals, region_check)
  values (me, my_name, my_email, nullif(btrim(p_phone), ''), 'brief', assignee, now() + interval '24 hours',
          cur, app_private.clean_signals(p_signals),
          app_private.client_currency(me) is null and (region ->> 'check')::boolean)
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


create or replace function app_private.save_brief(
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
  select * into est from app_private.estimate_brief(coalesce(p_services, '{}'), p_length_seconds, p_scenes, p_characters,
    (select currency from public.leads where id = p_lead));
  update public.lead_briefs
  set project_name = btrim(coalesce(p_project_name, '')), overview = btrim(coalesce(p_overview, '')),
      services = coalesce(p_services, '{}'), length_seconds = p_length_seconds, scenes = p_scenes,
      characters = p_characters, wanted_by = p_wanted_by, budget_usd = p_budget_usd,
      estimate_low = est.low, estimate_high = est.high
  where lead_id = p_lead;
end
$$;


create function app_private.price_quote(p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date, p_currency text)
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
  if p_currency is null or p_currency not in ('PKR', 'USD') then raise exception 'invalid_currency' using errcode = '22023'; end if;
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
    select case when p_currency = 'PKR' then r.price_low_pkr else r.price_low end,
           coalesce(case when p_currency = 'PKR' then f.price_min_pkr else f.price_min end, 0),
           coalesce(h.hours_per_unit, 0) into dflt, mn, hrs
    from public.service_types t
    join public.service_rates r on r.service_key = t.key
    left join public.service_rate_floors f on f.service_key = t.key
    left join public.service_production_hours h on h.service_key = t.key
    where t.key = svc and t.is_active;
    if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
    -- No price in this currency yet: the Owner sets it on the Rates page first.
    if dflt is null then raise exception 'no_rate' using errcode = '22023', detail = svc; end if;
    pr := coalesce(pr, dflt);
    if q is null or q <= 0 or q > 100000 or round(q, 2) <> q
       or pr < 0 or pr > 10000000 or round(pr, 2) <> pr then
      raise exception 'invalid_lines' using errcode = '22023';
    end if;
    n := n + 1;
    lines := lines || jsonb_build_object('sort', n, 'service', svc, 'qty', q, 'price', pr, 'default', dflt, 'min', mn);
    default_total := default_total + round(q * dflt, 2);
    lines_total := lines_total + round(q * pr, 2);
    work_hours := work_hours + q * hrs;
  end loop;

  if p_target is not null and (p_target <= 0 or p_target > 100000000 or round(p_target, 2) <> p_target) then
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
    'currency', p_currency,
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


create or replace function app_private.preview_quote(p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return app_private.price_quote(p_lines, p_target, p_rush, p_deadline, (select currency from public.leads where id = p_lead));
end
$$;


create or replace function app_private.save_quote(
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

  calc := app_private.price_quote(p_lines, p_target, p_rush, p_deadline, l.currency);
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
    currency = l.currency,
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


create or replace function app_private.submit_quote(p_quote uuid) returns text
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
  calc := app_private.price_quote(lines, q.target_total, q.rush, q.deadline, q.currency);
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


create or replace function app_private.decide_quote(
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
  calc := app_private.price_quote(lines, new_total, q.rush, new_deadline, q.currency);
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


revoke all on function app_private.price_quote(jsonb, numeric, boolean, date, text) from public, anon, authenticated;
drop function app_private.price_quote(jsonb, numeric, boolean, date);


create or replace function app_private.deliver_quote(p_quote uuid, p_actor uuid) returns void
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
  -- The first quote a client gets fixes their region. Later only the Sale Lead or Owner changes it.
  insert into public.client_regions (client_id, currency, reason, set_by)
  select l.client_id, q.currency, 'first_quote', p_actor from public.leads l where l.id = q.lead_id and l.client_id is not null
  on conflict (client_id) do nothing;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (q.lead_id, 'quote_sent', p_actor, jsonb_build_object('quote', p_quote, 'version', q.version, 'total', q.client_total));
end
$$;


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
    'currency', q.currency,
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


create or replace function app_private.payments_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() not in ('accountant', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_status not in ('submitted', 'received', 'rejected') then raise exception 'invalid_status' using errcode = '22023'; end if;
  return coalesce((
    select jsonb_agg(item order by (item ->> 'submitted_at') desc) from (
      select jsonb_build_object(
        'id', p.id, 'order_id', o.id, 'code', o.code, 'amount', p.amount, 'currency', o.currency, 'advance_pct', o.advance_pct,
        'tid', p.tid, 'proof_path', p.proof_path, 'submitted_at', p.submitted_at, 'checked_at', p.checked_at, 'note', p.note, 'from_abroad', p.from_abroad,
        'net_country', p.signals ->> 'country', 'net_hidden', coalesce((p.signals ->> 'datacenter')::boolean, false),
        'method', m.provider, 'method_kind', m.kind, 'method_number', m.account_number,
        'client', l.contact_name, 'project', coalesce(nullif(b.project_name, ''), o.code)) as item
      from public.order_payments p
      join public.orders o on o.id = p.order_id
      join public.leads l on l.id = o.lead_id
      left join public.lead_briefs b on b.lead_id = o.lead_id
      left join public.payment_methods m on m.id = p.method_id
      where p.status = p_status
      order by p.submitted_at desc
      limit 200
    ) list
  ), '[]'::jsonb);
end
$$;


drop function app_private.submit_advance(uuid, uuid, text, text);
create function app_private.submit_advance(p_order uuid, p_method uuid, p_tid text, p_path text, p_signals jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  o record;
  m record;
  v_tid text := upper(regexp_replace(btrim(coalesce(p_tid, '')), '\s', '', 'g'));
  new_id uuid;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or app_private.lead_side(o.lead_id) is distinct from 'client' then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'started' then raise exception 'order_started' using errcode = '55000'; end if;
  select * into m from public.payment_methods where id = p_method and enabled;
  -- Only methods in the order's currency: a PKR price is paid with Pakistani methods.
  if not found or m.currency <> o.currency then raise exception 'invalid_method' using errcode = '22023'; end if;
  if v_tid !~ '^[A-Z0-9-]{3,60}$' then raise exception 'invalid_tid' using errcode = '22023'; end if;
  if p_path is not null and p_path !~ ('^' || p_order::text || '/[A-Za-z0-9._-]{1,200}$') then
    raise exception 'invalid_file' using errcode = '22023';
  end if;
  -- The same TID cannot pay two orders.
  if exists (select 1 from public.order_payments p where p.tid = v_tid and p.order_id <> p_order and p.status <> 'rejected') then
    raise exception 'tid_used' using errcode = '23505';
  end if;

  delete from public.order_payments where order_id = p_order and status = 'submitted';
  insert into public.order_payments (order_id, amount, method_id, tid, proof_path, submitted_by, signals)
  values (p_order, o.advance_amount, p_method, v_tid, p_path, me, app_private.clean_signals(p_signals)) returning id into new_id;
  update public.orders set status = 'checking' where id = p_order;
  if o.status <> 'checking' then
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, me, 'advance_sent', o.code);
  end if;
  return new_id;
end
$$;


---------------------------------------------------------------------------------------------
-- New actions
---------------------------------------------------------------------------------------------

-- Client opens the brief form: which currency their prices are in, and which services have no price
-- in it yet (hidden from the form).
create function app_private.brief_setup(p_signals jsonb, p_phone text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare cur text;
begin
  if app_private.active_role() is distinct from 'client' then raise exception 'not_allowed' using errcode = '42501'; end if;
  cur := coalesce(app_private.client_currency((select auth.uid())), app_private.region_guess(p_signals, p_phone) ->> 'currency');
  return jsonb_build_object(
    'currency', cur,
    'missing', coalesce((select jsonb_agg(r.service_key order by r.service_key) from public.service_rates r
                         where cur = 'PKR' and r.price_low_pkr is null), '[]'::jsonb));
end
$$;

-- Moves a lead (and its client) to the other price list. Not after the advance order exists.
-- A sent quote in the old currency stops being valid; quotes still being made are removed.
create function app_private.apply_lead_currency(p_lead uuid, p_currency text, p_reason text, p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare l record; b record; est record;
begin
  select * into l from public.leads where id = p_lead for update;
  if not found then raise exception 'lead_not_found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.orders where lead_id = p_lead) then raise exception 'order_exists' using errcode = '55000'; end if;
  if l.currency <> p_currency then
    update public.quotes set status = 'superseded' where lead_id = p_lead and status = 'sent';
    delete from public.quotes where lead_id = p_lead and status in ('draft', 'needs_approval', 'rejected');
    update public.leads set currency = p_currency where id = p_lead;
    select * into b from public.lead_briefs where lead_id = p_lead;
    if found then
      select * into est from app_private.estimate_brief(b.services, b.length_seconds, b.scenes, b.characters, p_currency);
      -- The client's budget was in the old currency; it no longer means anything.
      update public.lead_briefs set estimate_low = est.low, estimate_high = est.high, budget_usd = null where lead_id = p_lead;
    end if;
  end if;
  update public.leads set region_check = false, region_request = null, region_request_note = null,
    region_requested_by = null, region_requested_at = null where id = p_lead;
  if l.client_id is not null then
    insert into public.client_regions (client_id, currency, reason, set_by) values (l.client_id, p_currency, p_reason, p_actor)
    on conflict (client_id) do update set currency = excluded.currency, reason = excluded.reason, set_by = excluded.set_by, set_at = now();
  end if;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (p_lead, 'region_changed', p_actor, jsonb_build_object('from', l.currency, 'to', p_currency, 'reason', p_reason));
end
$$;

-- Sale Lead or Owner moves a lead to the other list straight away.
create function app_private.set_lead_currency(p_lead uuid, p_currency text, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare why text := coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'set_by_' || app_private.active_role());
begin
  if app_private.active_role() not in ('sales_lead', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_currency not in ('PKR', 'USD') then raise exception 'invalid_currency' using errcode = '22023'; end if;
  if char_length(why) > 300 then raise exception 'invalid_reason' using errcode = '22023'; end if;
  perform app_private.apply_lead_currency(p_lead, p_currency, why, (select auth.uid()));
end
$$;

-- Salesperson (of this lead) asks for the other list, with a reason.
create function app_private.request_lead_currency(p_lead uuid, p_currency text, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid()); l record; why text := btrim(coalesce(p_note, ''));
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_currency not in ('PKR', 'USD') then raise exception 'invalid_currency' using errcode = '22023'; end if;
  if char_length(why) not between 3 and 300 then raise exception 'reason_needed' using errcode = '22023'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.currency = p_currency then raise exception 'same_currency' using errcode = '22023'; end if;
  if exists (select 1 from public.orders where lead_id = p_lead) then raise exception 'order_exists' using errcode = '55000'; end if;
  update public.leads set region_request = p_currency, region_request_note = why, region_requested_by = me,
    region_requested_at = now(), region_decision_note = null where id = p_lead;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (p_lead, 'region_requested', me, jsonb_build_object('to', p_currency, 'note', why));
end
$$;

-- Sale Lead or Owner answers. Declining needs a note; the Salesperson sees it.
create function app_private.decide_region_request(p_lead uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := (select auth.uid()); l record; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if app_private.active_role() not in ('sales_lead', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead for update;
  if not found or l.region_request is null then raise exception 'no_request' using errcode = '55000'; end if;
  if char_length(coalesce(note, '')) > 300 then raise exception 'invalid_reason' using errcode = '22023'; end if;
  if p_approve then
    perform app_private.apply_lead_currency(p_lead, l.region_request, coalesce(note, l.region_request_note), me);
  else
    if note is null then raise exception 'note_needed' using errcode = '22023'; end if;
    update public.leads set region_request = null, region_request_note = null, region_requested_by = null,
      region_requested_at = null, region_decision_note = note where id = p_lead;
    insert into public.lead_events (lead_id, kind, actor_id, details)
    values (p_lead, 'region_declined', me, jsonb_build_object('note', note));
  end if;
end
$$;

-- Accountant (or Owner): this PKR payment came from abroad (Wise, remittance). The client's next
-- quotes are in USD. The payment itself is still checked as usual.
create function app_private.mark_paid_abroad(p_payment uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  pay record;
  o record;
  l record;
begin
  if app_private.active_role() not in ('accountant', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into pay from public.order_payments where id = p_payment for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  select * into o from public.orders where id = pay.order_id;
  if o.currency <> 'PKR' then raise exception 'not_pkr' using errcode = '22023'; end if;
  select * into l from public.leads where id = o.lead_id;
  update public.order_payments set from_abroad = true where id = p_payment;
  if l.client_id is not null then
    insert into public.client_regions (client_id, currency, reason, set_by) values (l.client_id, 'USD', 'paid_from_abroad', me)
    on conflict (client_id) do update set currency = 'USD', reason = 'paid_from_abroad', set_by = me, set_at = now();
  end if;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (o.lead_id, 'paid_from_abroad', me, jsonb_build_object('payment', p_payment, 'order', o.id));
end
$$;

---------------------------------------------------------------------------------------------
-- API entry points and permissions
---------------------------------------------------------------------------------------------

drop function public.estimate_brief(text[], integer, integer, integer);
create function public.estimate_brief(p_services text[], p_length integer, p_scenes integer, p_characters integer, p_currency text default 'USD')
returns table (low numeric, high numeric)
language sql stable set search_path = ''
as $$ select * from app_private.estimate_brief(p_services, p_length, p_scenes, p_characters, p_currency) $$;

create function public.create_brief(
  p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_output_formats text[], p_wanted_by date,
  p_links text[], p_budget_usd numeric, p_phone text, p_signals jsonb default null
) returns uuid
language sql set search_path = ''
as $$
  select app_private.create_brief(
    p_project_name, p_overview, p_services, p_length_seconds, p_scenes, p_characters,
    p_output_formats, p_wanted_by, p_links, p_budget_usd, p_phone, p_signals)
$$;
create function public.brief_setup(p_signals jsonb, p_phone text) returns jsonb
language sql stable set search_path = '' as $$ select app_private.brief_setup(p_signals, p_phone) $$;
create function public.set_lead_currency(p_lead uuid, p_currency text, p_reason text) returns void
language sql set search_path = '' as $$ select app_private.set_lead_currency(p_lead, p_currency, p_reason) $$;
drop function public.submit_advance(uuid, uuid, text, text);
create function public.submit_advance(p_order uuid, p_method uuid, p_tid text, p_path text, p_signals jsonb default null) returns uuid
language sql set search_path = '' as $$ select app_private.submit_advance(p_order, p_method, p_tid, p_path, p_signals) $$;
create function public.request_lead_currency(p_lead uuid, p_currency text, p_note text) returns void
language sql set search_path = '' as $$ select app_private.request_lead_currency(p_lead, p_currency, p_note) $$;
create function public.decide_region_request(p_lead uuid, p_approve boolean, p_note text) returns void
language sql set search_path = '' as $$ select app_private.decide_region_request(p_lead, p_approve, p_note) $$;
create function public.mark_paid_abroad(p_payment uuid) returns void
language sql set search_path = '' as $$ select app_private.mark_paid_abroad(p_payment) $$;

revoke all on function
  app_private.estimate_brief(text[], integer, integer, integer, text),
  app_private.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text, jsonb),
  app_private.brief_setup(jsonb, text), app_private.set_lead_currency(uuid, text, text), app_private.mark_paid_abroad(uuid),
  app_private.request_lead_currency(uuid, text, text), app_private.decide_region_request(uuid, boolean, text),
  app_private.submit_advance(uuid, uuid, text, text, jsonb), app_private.apply_lead_currency(uuid, text, text, uuid),
  app_private.client_currency(uuid), app_private.clean_signals(jsonb), app_private.region_guess(jsonb, text),
  app_private.order_currency()
from public, anon, authenticated;
grant execute on function
  app_private.estimate_brief(text[], integer, integer, integer, text),
  app_private.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text, jsonb),
  app_private.brief_setup(jsonb, text), app_private.set_lead_currency(uuid, text, text), app_private.mark_paid_abroad(uuid),
  app_private.request_lead_currency(uuid, text, text), app_private.decide_region_request(uuid, boolean, text),
  app_private.submit_advance(uuid, uuid, text, text, jsonb)
to authenticated;
revoke all on function
  public.estimate_brief(text[], integer, integer, integer, text),
  public.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text, jsonb),
  public.brief_setup(jsonb, text), public.set_lead_currency(uuid, text, text), public.mark_paid_abroad(uuid),
  public.request_lead_currency(uuid, text, text), public.decide_region_request(uuid, boolean, text),
  public.submit_advance(uuid, uuid, text, text, jsonb)
from public, anon;
grant execute on function
  public.estimate_brief(text[], integer, integer, integer, text),
  public.create_brief(text, text, text[], integer, integer, integer, text[], date, text[], numeric, text, jsonb),
  public.brief_setup(jsonb, text), public.set_lead_currency(uuid, text, text), public.mark_paid_abroad(uuid),
  public.request_lead_currency(uuid, text, text), public.decide_region_request(uuid, boolean, text),
  public.submit_advance(uuid, uuid, text, text, jsonb)
to authenticated;
