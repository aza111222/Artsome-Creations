-- Services the Owner can add, edit, hide and delete; package steps (bigger order = lower rate);
-- studio cost per hour for checking minimums. Old built-in services keep their keys.

---------------------------------------------------------------------------------------------
-- Services
---------------------------------------------------------------------------------------------
alter table public.service_types
  add column name_ur text check (name_ur is null or char_length(btrim(name_ur)) between 1 and 60),
  add column hint_en text check (hint_en is null or char_length(hint_en) <= 120),
  add column hint_ur text check (hint_ur is null or char_length(hint_ur) <= 120),
  add column outputs text[] not null default '{}',
  -- Deleted services stay for old orders but are never shown or sold again.
  add column deleted_at timestamptz,
  add column created_at timestamptz not null default now();
alter table public.service_types drop constraint service_types_unit_check;
alter table public.service_types add constraint service_types_unit_check check (unit in ('second', 'each', 'minute'));
alter table public.service_types add constraint service_types_label_check check (char_length(btrim(label)) between 1 and 60);
create unique index service_types_label_live on public.service_types (lower(btrim(label))) where deleted_at is null;

update public.service_types s set name_ur = v.ur, hint_en = v.en, hint_ur = v.hur, outputs = v.outs
from (values
  ('frame_by_frame', 'Frame by frame animation', 'Hand drawn, every frame', 'Haath se bani, har frame', array['MP4 video', 'GIF', 'PNG sequence', 'WebM with transparency']),
  ('rigged_character', 'Rigged character animation', 'Puppet style, reusable rig', 'Puppet style, dobara kaam aane wali rig', array['MP4 video', 'GIF', 'WebM with transparency']),
  ('gif', 'GIF', 'Short loops for chat and web', 'Chat aur web ke chhote loops', array['GIF', 'WebM', 'MP4 video']),
  ('stream_overlay', 'Stream overlay', 'Scenes, alerts, panels, webcam frames', 'Scenes, alerts, panels, webcam frames', array['WebM with transparency', 'PNG pack', 'MP4 video']),
  ('static_emotes', 'Static emotes', 'Still emotes and badges', 'Saade emotes aur badges', array['PNG at 112, 56 and 28 px']),
  ('animated_emotes', 'Animated emotes', 'Looping emotes and badges', 'Loop wale emotes aur badges', array['GIF at 112, 56 and 28 px', 'APNG', 'WebP']),
  ('video_editing', 'Video editing', 'Cuts, captions, polish', 'Cuts, captions, polish', array['MP4 video']),
  ('other', 'Kuch aur', 'Tell us in the next step', 'Agle step mein bata dein', array[]::text[])
) as v(key, ur, en, hur, outs)
where s.key = v.key;

-- A brief may now pick from more services.
alter table public.lead_briefs drop constraint lead_briefs_services_check;
alter table public.lead_briefs add constraint lead_briefs_services_check check (cardinality(services) <= 100);

---------------------------------------------------------------------------------------------
-- Package steps: from this quantity, this % off. Sales staff may read them.
---------------------------------------------------------------------------------------------
create table public.service_package_steps (
  service_key text not null references public.service_types (key),
  min_qty integer not null check (min_qty between 2 and 100000),
  pct numeric(5, 2) not null check (pct > 0 and pct < 100),
  primary key (service_key, min_qty)
);
revoke all on public.service_package_steps from anon, authenticated;
grant select on public.service_package_steps to authenticated;
alter table public.service_package_steps enable row level security;
create policy service_package_steps_read on public.service_package_steps for select to authenticated
using ((select app_private.active_role()) in ('salesperson', 'sales_lead', 'admin', 'owner'));

create function app_private.package_pct(p_service text, p_qty numeric) returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce((select pct from public.service_package_steps
                   where service_key = p_service and min_qty <= coalesce(p_qty, 0)
                   order by min_qty desc limit 1), 0)
$$;

---------------------------------------------------------------------------------------------
-- Studio cost (Owner only): cost of one work hour in rupees, and the rupee value of a dollar.
---------------------------------------------------------------------------------------------
create table public.studio_costs (
  key text primary key check (key in ('cost_per_hour_pkr', 'usd_rate')),
  value numeric(12, 2) check (value is null or value > 0),
  updated_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null
);
insert into public.studio_costs (key) values ('cost_per_hour_pkr'), ('usd_rate');
create index studio_costs_updated_by_idx on public.studio_costs (updated_by);
revoke all on public.studio_costs from anon, authenticated;
grant select on public.studio_costs to authenticated;
alter table public.studio_costs enable row level security;
create policy studio_costs_read on public.studio_costs for select to authenticated
using ((select app_private.active_role()) = 'owner');

create function app_private.save_studio_costs(p_cost numeric, p_rate numeric) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (p_cost is not null and (p_cost <= 0 or p_cost > 10000000 or round(p_cost, 2) <> p_cost))
     or (p_rate is not null and (p_rate <= 0 or p_rate > 100000 or round(p_rate, 2) <> p_rate)) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update public.studio_costs set value = case key when 'cost_per_hour_pkr' then p_cost else p_rate end,
         updated_at = now(), updated_by = (select auth.uid());
end
$$;

---------------------------------------------------------------------------------------------
-- Add or edit a service in one go (Owner).
-- p: {"key": null|"gif", "name": "...", "name_ur": "...", "hint": "...", "hint_ur": "...",
--     "unit": "second"|"each"|"minute", "hours": 2, "active": true,
--     "usd": {"price": 15, "min": 12}, "pkr": {"price": 1500, "min": 1200} | null,
--     "steps": [{"qty": 5, "pct": 10}, ...]}
---------------------------------------------------------------------------------------------
create function app_private.save_service(p jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  k text := nullif(btrim(coalesce(p ->> 'key', '')), '');
  nm text := btrim(coalesce(p ->> 'name', ''));
  nm_ur text := nullif(btrim(coalesce(p ->> 'name_ur', '')), '');
  v_unit text := p ->> 'unit';
  hrs numeric;
  u_price numeric; u_min numeric; r_price numeric; r_min numeric;
  st jsonb;
  sq integer; sp numeric;
  seen integer[] := '{}';
  base text;
  n integer := 1;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid_service' using errcode = '22023'; end if;
  begin
    hrs := coalesce((p ->> 'hours')::numeric, 0);
    u_price := (p -> 'usd' ->> 'price')::numeric;
    u_min := (p -> 'usd' ->> 'min')::numeric;
    r_price := (p -> 'pkr' ->> 'price')::numeric;
    r_min := (p -> 'pkr' ->> 'min')::numeric;
  exception when others then raise exception 'invalid_service' using errcode = '22023';
  end;
  if char_length(nm) not between 1 and 60 or char_length(coalesce(nm_ur, '')) > 60
     or char_length(coalesce(p ->> 'hint', '')) > 120 or char_length(coalesce(p ->> 'hint_ur', '')) > 120
     or v_unit is null or v_unit not in ('second', 'each', 'minute')
     or hrs < 0 or hrs > 1000 or round(hrs, 2) <> hrs then
    raise exception 'invalid_service' using errcode = '22023';
  end if;
  -- USD is needed; PKR may be empty (both boxes) until the Owner sets it.
  if u_price is null or u_min is null or u_min < 0 or u_min > u_price or u_price > 100000
     or round(u_price, 2) <> u_price or round(u_min, 2) <> u_min
     or ((r_price is null) <> (r_min is null))
     or (r_price is not null and (r_min < 0 or r_min > r_price or r_price > 10000000
                                  or round(r_price, 2) <> r_price or round(r_min, 2) <> r_min)) then
    raise exception 'invalid_rate' using errcode = '22023';
  end if;
  if exists (select 1 from public.service_types where deleted_at is null and lower(label) = lower(nm) and key is distinct from k) then
    raise exception 'service_name_taken' using errcode = '23505';
  end if;

  -- Package steps: whole quantities from 2, under 100%, and never below a minimum.
  if p ? 'steps' and jsonb_typeof(p -> 'steps') is distinct from 'array' then raise exception 'invalid_step' using errcode = '22023'; end if;
  for st in select value from jsonb_array_elements(coalesce(p -> 'steps', '[]')) loop
    begin sq := (st ->> 'qty')::integer; sp := (st ->> 'pct')::numeric;
    exception when others then raise exception 'invalid_step' using errcode = '22023'; end;
    if sq is null or sp is null or sq < 2 or sq > 100000 or sp <= 0 or sp >= 100 or round(sp, 2) <> sp or sq = any (seen) then
      raise exception 'invalid_step' using errcode = '22023';
    end if;
    if round(u_price * (100 - sp) / 100, 2) < u_min or (r_price is not null and round(r_price * (100 - sp) / 100, 2) < r_min) then
      raise exception 'step_below_min' using errcode = '22023', detail = sq::text;
    end if;
    seen := seen || sq;
  end loop;
  if cardinality(seen) > 10 then raise exception 'invalid_step' using errcode = '22023'; end if;
  -- File types clients can pick for this service.
  if p ? 'outputs' and (jsonb_typeof(p -> 'outputs') is distinct from 'array' or jsonb_array_length(p -> 'outputs') > 20
     or exists (select 1 from jsonb_array_elements(p -> 'outputs') o
                where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 40)) then
    raise exception 'invalid_service' using errcode = '22023';
  end if;

  if k is null then
    base := left(trim(both '_' from regexp_replace(lower(nm), '[^a-z0-9]+', '_', 'g')), 40);
    if base = '' then base := 'service'; end if;
    k := base;
    while exists (select 1 from public.service_types where key = k) loop
      n := n + 1; k := base || '_' || n;
    end loop;
    insert into public.service_types (key, label, sort, unit, is_active, name_ur, hint_en, hint_ur, outputs)
    values (k, nm, coalesce((select max(sort) from public.service_types), 0) + 1, v_unit,
            coalesce((p ->> 'active')::boolean, true), nm_ur, nullif(btrim(coalesce(p ->> 'hint', '')), ''),
            nullif(btrim(coalesce(p ->> 'hint_ur', '')), ''),
            array(select distinct btrim(o) from jsonb_array_elements_text(coalesce(p -> 'outputs', '[]')) o));
  else
    update public.service_types set label = nm, unit = v_unit, name_ur = nm_ur,
           hint_en = nullif(btrim(coalesce(p ->> 'hint', '')), ''), hint_ur = nullif(btrim(coalesce(p ->> 'hint_ur', '')), ''),
           is_active = coalesce((p ->> 'active')::boolean, is_active),
           outputs = case when p ? 'outputs' then array(select distinct btrim(o) from jsonb_array_elements_text(p -> 'outputs') o) else outputs end
    where key = k and deleted_at is null;
    if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
  end if;

  insert into public.service_rates (service_key, price_low, price_high, price_low_pkr, price_high_pkr)
  values (k, u_price, u_price, r_price, r_price)
  on conflict (service_key) do update set price_low = excluded.price_low, price_high = excluded.price_high,
    price_low_pkr = excluded.price_low_pkr, price_high_pkr = excluded.price_high_pkr;
  insert into public.service_rate_floors (service_key, price_min, price_min_pkr)
  values (k, u_min, r_min)
  on conflict (service_key) do update set price_min = excluded.price_min, price_min_pkr = excluded.price_min_pkr;
  insert into public.service_production_hours (service_key, hours_per_unit, updated_at, updated_by)
  values (k, hrs, now(), (select auth.uid()))
  on conflict (service_key) do update set hours_per_unit = excluded.hours_per_unit, updated_at = now(), updated_by = excluded.updated_by;

  delete from public.service_package_steps where service_key = k;
  insert into public.service_package_steps (service_key, min_qty, pct)
  select k, (s ->> 'qty')::integer, (s ->> 'pct')::numeric from jsonb_array_elements(coalesce(p -> 'steps', '[]')) s;
  return k;
end
$$;

-- Open work that uses a service: leads still in sales (brief or quote), and orders/projects.
create function app_private.service_usage(p_key text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'leads', (select count(*) from public.leads l
              where l.stage not in ('won', 'lost')
                and (exists (select 1 from public.lead_briefs b where b.lead_id = l.id and p_key = any (b.services))
                     or exists (select 1 from public.quotes q join public.quote_lines ql on ql.quote_id = q.id
                                where q.lead_id = l.id and ql.service_key = p_key))),
    -- No "finished" state for projects yet, so every order counts as open.
    'projects', (select count(distinct o.id) from public.orders o join public.quote_lines ql on ql.quote_id = o.quote_id
                 where ql.service_key = p_key)
  )
$$;

create function app_private.service_usage_owner(p_key text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return app_private.service_usage(p_key);
end
$$;

create function app_private.set_service_active(p_key text, p_active boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_active is null then raise exception 'invalid_service' using errcode = '22023'; end if;
  update public.service_types set is_active = p_active where key = p_key and deleted_at is null;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
end
$$;

-- Delete only when nothing open uses it; otherwise the Owner can hide it.
create function app_private.delete_service(p_key text) returns void
language plpgsql security definer set search_path = ''
as $$
declare u jsonb;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform 1 from public.service_types where key = p_key and deleted_at is null for update;
  if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
  u := app_private.service_usage(p_key);
  if (u ->> 'leads')::int > 0 or (u ->> 'projects')::int > 0 then
    raise exception 'service_in_use' using errcode = '55000', detail = u::text;
  end if;
  update public.service_types set deleted_at = now(), is_active = false where key = p_key;
  delete from public.service_package_steps where service_key = p_key;
end
$$;

---------------------------------------------------------------------------------------------
-- Quotes: remember the list price and the package step of each line.
---------------------------------------------------------------------------------------------
alter table public.quote_lines
  add column list_price numeric(10, 2) check (list_price is null or list_price >= 0),
  add column package_pct numeric(5, 2) not null default 0 check (package_pct >= 0 and package_pct < 100);

create or replace function app_private.price_quote(p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date, p_currency text)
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
  list numeric;
  pkg numeric;
  list_total numeric := 0;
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
    -- Package step for this quantity (set by the Owner, no approval). Never below the minimum.
    list := dflt;
    pkg := app_private.package_pct(svc, q);
    if pkg > 0 then dflt := greatest(round(list * (100 - pkg) / 100, 2), mn); end if;
    pr := coalesce(pr, dflt);
    if q is null or q <= 0 or q > 100000 or round(q, 2) <> q
       or pr < 0 or pr > 10000000 or round(pr, 2) <> pr then
      raise exception 'invalid_lines' using errcode = '22023';
    end if;
    n := n + 1;
    lines := lines || jsonb_build_object('sort', n, 'service', svc, 'qty', q, 'price', pr, 'default', dflt, 'min', mn,
                                         'list', list, 'package_pct', pkg);
    list_total := list_total + round(q * list, 2);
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
    'list_total', list_total,
    'package_saving', greatest(list_total - default_total, 0),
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

create or replace function app_private.estimate_brief(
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
      when 'minute' then r.lo * greatest(ceil(coalesce(p_length, 60) / 60.0), 1)
      else r.lo * greatest(coalesce(p_scenes, 1), 1)
             * (100 - app_private.package_pct(r.key, greatest(coalesce(p_scenes, 1), 1))) / 100 end), 0)),
    round(coalesce(sum(case r.unit
      when 'second' then r.hi * greatest(coalesce(p_length, 5), 1) * greatest(coalesce(p_characters, 1), 1)
      when 'minute' then r.hi * greatest(ceil(coalesce(p_length, 60) / 60.0), 1)
      else r.hi * greatest(coalesce(p_scenes, 1), 1) end), 0))
  from r where r.lo is not null;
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
    insert into public.quote_lines (quote_id, sort, service_key, qty, unit_price, default_price, final_price, list_price, package_pct)
    values (qid, (ln ->> 'sort')::int, ln ->> 'service', (ln ->> 'qty')::numeric, (ln ->> 'price')::numeric,
            (ln ->> 'default')::numeric, (ln ->> 'final')::numeric, (ln ->> 'list')::numeric, (ln ->> 'package_pct')::numeric);
  end loop;
  return qid;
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
                'service', t.label, 'unit', t.unit, 'qty', ql.qty, 'package_pct', ql.package_pct,
                'amount', round(ql.qty * greatest(coalesce(ql.list_price, ql.default_price), ql.unit_price), 2)) order by ql.sort)
              from public.quote_lines ql join public.service_types t on t.key = ql.service_key
              where ql.quote_id = q.id),
    'regular_total', (select sum(round(ql.qty * greatest(coalesce(ql.list_price, ql.default_price), ql.unit_price), 2))
                      from public.quote_lines ql where ql.quote_id = q.id),
    'package_saving', (select coalesce(sum(round(ql.qty * greatest(coalesce(ql.list_price, ql.default_price) - ql.default_price, 0), 2)), 0)
                       from public.quote_lines ql where ql.quote_id = q.id and ql.unit_price < coalesce(ql.list_price, ql.default_price)),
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


---------------------------------------------------------------------------------------------
-- Briefs: no small limit on services; file types may be typed (the Salesperson may add them).
---------------------------------------------------------------------------------------------
alter table public.lead_briefs drop constraint lead_briefs_output_formats_check;
alter table public.lead_briefs add constraint lead_briefs_output_formats_check check (cardinality(output_formats) <= 20);

create or replace function app_private.create_brief(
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
  if coalesce(cardinality(p_services), 0) not between 1 and 100
     or array_position(p_services, null) is not null
     or exists (
       select 1 from unnest(p_services) as s
       where not exists (select 1 from public.service_types t where t.key = s and t.is_active)
     ) then
    raise exception 'invalid_services' using errcode = '22023';
  end if;
  -- File types: from the lists or typed by the client (short text).
  if coalesce(cardinality(p_output_formats), 0) > 20
     or exists (select 1 from unnest(coalesce(p_output_formats, '{}')) f where f is null or char_length(btrim(f)) not between 1 and 40) then
    raise exception 'invalid_brief' using errcode = '22023';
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

drop function public.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric);
drop function app_private.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric);
create function app_private.save_brief(
  p_lead uuid, p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_wanted_by date, p_budget_usd numeric, p_output_formats text[]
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
     or coalesce(cardinality(p_services), 0) > 100 or array_position(coalesce(p_services, '{}'), null) is not null
     or coalesce(cardinality(p_output_formats), 0) > 20
     or exists (select 1 from unnest(coalesce(p_output_formats, '{}')) f where f is null or char_length(btrim(f)) not between 1 and 40)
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
      estimate_low = est.low, estimate_high = est.high,
      -- Null keeps the file types as they are.
      output_formats = coalesce((select array_agg(distinct btrim(f)) from unnest(p_output_formats) f), case when p_output_formats is null then output_formats else '{}' end)
  where lead_id = p_lead;
end
$$;

create function public.save_brief(
  p_lead uuid, p_project_name text, p_overview text, p_services text[], p_length_seconds integer,
  p_scenes integer, p_characters integer, p_wanted_by date, p_budget_usd numeric, p_output_formats text[] default null
) returns void
language sql set search_path = ''
as $$ select app_private.save_brief(p_lead, p_project_name, p_overview, p_services, p_length_seconds, p_scenes, p_characters, p_wanted_by, p_budget_usd, p_output_formats) $$;

-- A Sale Lead or the Owner puts a typed file type on a service's list (spelling fixed first).
create function app_private.add_service_output(p_key text, p_text text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v text := btrim(coalesce(p_text, ''));
begin
  if app_private.active_role() not in ('sales_lead', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if char_length(v) not between 1 and 40 then raise exception 'invalid_output' using errcode = '22023'; end if;
  update public.service_types set outputs = outputs || v
  where key = p_key and deleted_at is null and not (lower(v) = any (select lower(o) from unnest(outputs) o));
  if not found and not exists (select 1 from public.service_types where key = p_key and deleted_at is null) then
    raise exception 'service_not_found' using errcode = 'P0002';
  end if;
  if cardinality((select outputs from public.service_types where key = p_key)) > 20 then
    raise exception 'invalid_output' using errcode = '22023';
  end if;
end
$$;
create function public.add_service_output(p_key text, p_text text) returns void
language sql set search_path = '' as $$ select app_private.add_service_output(p_key, p_text) $$;

revoke all on function
  app_private.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric, text[]),
  app_private.add_service_output(text, text)
from public, anon, authenticated;
grant execute on function
  app_private.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric, text[]),
  app_private.add_service_output(text, text)
to authenticated;
revoke all on function
  public.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric, text[]),
  public.add_service_output(text, text)
from public, anon;
grant execute on function
  public.save_brief(uuid, text, text, text[], integer, integer, integer, date, numeric, text[]),
  public.add_service_output(text, text)
to authenticated;

---------------------------------------------------------------------------------------------
-- Public wrappers and grants
---------------------------------------------------------------------------------------------
create function public.save_service(p jsonb) returns text
language sql security invoker set search_path = '' as $$ select app_private.save_service(p) $$;
create function public.service_usage(p_key text) returns jsonb
language sql security invoker set search_path = '' as $$ select app_private.service_usage_owner(p_key) $$;
create function public.set_service_active(p_key text, p_active boolean) returns void
language sql security invoker set search_path = '' as $$ select app_private.set_service_active(p_key, p_active) $$;
create function public.delete_service(p_key text) returns void
language sql security invoker set search_path = '' as $$ select app_private.delete_service(p_key) $$;
create function public.save_studio_costs(p_cost numeric, p_rate numeric) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_studio_costs(p_cost, p_rate) $$;

revoke all on function
  app_private.package_pct(text, numeric), app_private.save_studio_costs(numeric, numeric), app_private.save_service(jsonb),
  app_private.service_usage(text), app_private.service_usage_owner(text), app_private.set_service_active(text, boolean),
  app_private.delete_service(text)
from public, anon, authenticated;
grant execute on function
  app_private.save_studio_costs(numeric, numeric), app_private.save_service(jsonb), app_private.service_usage_owner(text),
  app_private.set_service_active(text, boolean), app_private.delete_service(text)
to authenticated;
revoke all on function
  public.save_service(jsonb), public.service_usage(text), public.set_service_active(text, boolean),
  public.delete_service(text), public.save_studio_costs(numeric, numeric)
from public, anon;
grant execute on function
  public.save_service(jsonb), public.service_usage(text), public.set_service_active(text, boolean),
  public.delete_service(text), public.save_studio_costs(numeric, numeric)
to authenticated;
