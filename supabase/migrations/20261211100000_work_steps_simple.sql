-- Work steps, simpler: a step is either work for every sold unit (second / piece) or work once per order.
-- Quote hours now add the per-order part too, so the delivery date and the cost use every step.
--
-- Kinds removed:
--   character / background / drawing -> 'order' (their counts were never known, so they were never counted)
--   every_n                          -> 'unit' with hours = hours / n (same per-unit hours as before)
-- The manual "hours per unit" box is gone: every service has at least one step.

---------------------------------------------------------------------------------------------
-- 1. Fold old step kinds into the two that are count
---------------------------------------------------------------------------------------------
update public.service_work_steps
set per = 'unit',
    hours = least(greatest(round(hours / every_n, 2), 0.01), 1000)
where per = 'every_n' and every_n is not null and every_n > 0;

update public.service_work_steps set per = 'order' where per in ('character', 'background', 'drawing');

-- The build that is live right now still reads every_n, so the column stays (unused, always null now).
-- A later cleanup migration can drop it once the new build is on the server.
alter table public.service_work_steps drop constraint if exists service_work_steps_every_n_check;
alter table public.service_work_steps drop constraint if exists service_work_steps_per_check;
alter table public.service_work_steps add constraint service_work_steps_per_check check (per in ('unit', 'order'));

---------------------------------------------------------------------------------------------
-- 2. Per-order hours of a service, added once to each quote line
---------------------------------------------------------------------------------------------
alter table public.service_production_hours
  add column fixed_order_hours numeric(6, 2) not null default 0
  check (fixed_order_hours >= 0 and fixed_order_hours <= 1000);

---------------------------------------------------------------------------------------------
-- 3. Every service has at least one step: old manual hours become one step
---------------------------------------------------------------------------------------------
insert into public.service_work_steps (service_key, sort, name, name_ur, hours, per)
select h.service_key, 1, 'Kaam', 'Kaam', least(greatest(round(h.hours_per_unit, 2), 0.01), 1000), 'unit'
from public.service_production_hours h
where h.hours_per_unit > 0
  and not exists (select 1 from public.service_work_steps w where w.service_key = h.service_key);

---------------------------------------------------------------------------------------------
-- 4. save_service: steps are required, hours come from them, per-order hours are stored
---------------------------------------------------------------------------------------------
create or replace function app_private.save_service(p jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  k text := nullif(btrim(coalesce(p ->> 'key', '')), '');
  nm text := btrim(coalesce(p ->> 'name', ''));
  nm_ur text := nullif(btrim(coalesce(p ->> 'name_ur', '')), '');
  v_unit text := p ->> 'unit';
  hrs numeric := 0;
  fixed_hrs numeric := 0;
  u_price numeric; u_min numeric; r_price numeric; r_min numeric;
  st jsonb;
  sq integer; sp numeric;
  seen integer[] := '{}';
  ws jsonb;
  ws_name text;
  ws_name_ur text;
  ws_hours numeric;
  ws_per text;
  ws_count integer := 0;
  has_work_steps boolean := (p ? 'work_steps');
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
     or v_unit is null or v_unit not in ('second', 'each', 'minute') then
    raise exception 'invalid_service' using errcode = '22023';
  end if;

  -- Work steps: at least one. Per-unit steps give the hours of one unit; per-order steps are added once.
  if has_work_steps then
    if jsonb_typeof(p -> 'work_steps') is distinct from 'array' or jsonb_array_length(p -> 'work_steps') not between 1 and 30 then
      raise exception 'invalid_work_step' using errcode = '22023';
    end if;
    hrs := 0;
    for ws in select value from jsonb_array_elements(p -> 'work_steps') loop
      ws_count := ws_count + 1;
      begin
        ws_name := btrim(coalesce(ws ->> 'name', ''));
        ws_name_ur := nullif(btrim(coalesce(ws ->> 'name_ur', '')), '');
        ws_hours := (ws ->> 'hours')::numeric;
        ws_per := ws ->> 'per';
      exception when others then
        raise exception 'invalid_work_step' using errcode = '22023';
      end;
      if char_length(ws_name) not between 1 and 60
         or char_length(coalesce(ws_name_ur, '')) > 60
         or ws_hours is null or ws_hours <= 0 or ws_hours > 1000 or round(ws_hours, 2) <> ws_hours
         or ws_per is null or ws_per not in ('unit', 'order') then
        raise exception 'invalid_work_step' using errcode = '22023';
      end if;
      if ws_per = 'unit' then hrs := hrs + ws_hours; else fixed_hrs := fixed_hrs + ws_hours; end if;
    end loop;
    hrs := round(hrs, 2);
    fixed_hrs := round(fixed_hrs, 2);
  end if;
  if hrs < 0 or hrs > 1000 or round(hrs, 2) <> hrs or fixed_hrs < 0 or fixed_hrs > 1000 or round(fixed_hrs, 2) <> fixed_hrs then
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
  insert into public.service_production_hours (service_key, hours_per_unit, fixed_order_hours, updated_at, updated_by)
  values (k, hrs, fixed_hrs, now(), (select auth.uid()))
  on conflict (service_key) do update set hours_per_unit = excluded.hours_per_unit,
    fixed_order_hours = excluded.fixed_order_hours, updated_at = now(), updated_by = excluded.updated_by;

  delete from public.service_package_steps where service_key = k;
  insert into public.service_package_steps (service_key, min_qty, pct)
  select k, (s ->> 'qty')::integer, (s ->> 'pct')::numeric from jsonb_array_elements(coalesce(p -> 'steps', '[]')) s;

  if has_work_steps then
    delete from public.service_work_steps where service_key = k;
    insert into public.service_work_steps (service_key, sort, name, name_ur, hours, per)
    select k, steps_in.ord::integer, btrim(steps_in.step ->> 'name'),
           nullif(btrim(coalesce(steps_in.step ->> 'name_ur', '')), ''),
           (steps_in.step ->> 'hours')::numeric, steps_in.step ->> 'per'
    from jsonb_array_elements(p -> 'work_steps') with ordinality as steps_in(step, ord);
  end if;

  return k;
end
$$;

---------------------------------------------------------------------------------------------
-- 5. price_quote: per-order hours count towards the work hours (delivery date, project timing)
---------------------------------------------------------------------------------------------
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
  fixed_hrs numeric;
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
           coalesce(h.hours_per_unit, 0),
           coalesce(h.fixed_order_hours, 0) into dflt, mn, hrs, fixed_hrs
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
    -- Per-order work is added once for the line; per-unit work scales with the quantity.
    work_hours := work_hours + q * hrs + fixed_hrs;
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
