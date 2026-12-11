-- Prices for the whole order, revision buffer, add-ons, and a rate from artists' PRODUCTIVE hours.
--
-- * A service can have a per-unit price (per second / per item) AND a price for the whole order (rigging,
--   storyboard). The per-order part is added once to a quote line.
-- * Add-ons (extra character, extra scene, background) add hours, a price and a minimum, and can raise the
--   animation work: M = 1 + sum(qty × anim_pct), applied to the per-unit hours, price and minimum.
-- * Revision buffer % (per service, default 10) adds hours on top of the work hours.
-- * The studio hour rate now divides by the artists' productive hours (scheduled − non-productive). The four
--   non-productive numbers are typed by the Owner for now.

---------------------------------------------------------------------------------------------
-- 1. Per-order prices (USD list and PKR list)
---------------------------------------------------------------------------------------------
alter table public.service_rates
  add column price_order numeric(10, 2) check (price_order is null or price_order >= 0),
  add column price_order_pkr numeric(12, 2) check (price_order_pkr is null or price_order_pkr >= 0);
alter table public.service_rate_floors
  add column price_min_order numeric(10, 2) check (price_min_order is null or price_min_order >= 0),
  add column price_min_order_pkr numeric(12, 2) check (price_min_order_pkr is null or price_min_order_pkr >= 0);

-- 2. Revision buffer on the hours of a service
alter table public.service_production_hours
  add column revision_buffer_pct numeric(5, 2) not null default 10
  check (revision_buffer_pct >= 0 and revision_buffer_pct <= 100);

---------------------------------------------------------------------------------------------
-- 3. Add-ons of a service
---------------------------------------------------------------------------------------------
create table public.service_addons (
  id uuid primary key default gen_random_uuid(),
  service_key text not null references public.service_types (key) on delete cascade,
  sort integer not null check (sort between 1 and 20),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  hours numeric(6, 2) not null check (hours > 0 and hours <= 1000),
  -- How much this add-on lengthens the animation work: 70 means +70% of the per-unit hours/price/minimum.
  anim_pct numeric(5, 2) not null default 0 check (anim_pct >= 0 and anim_pct <= 500),
  price numeric(10, 2) not null check (price >= 0 and price <= 100000),
  min_price numeric(10, 2) not null default 0 check (min_price >= 0),
  price_pkr numeric(12, 2) check (price_pkr is null or price_pkr >= 0),
  min_price_pkr numeric(12, 2) check (min_price_pkr is null or min_price_pkr >= 0),
  unique (service_key, sort),
  constraint service_addons_min_check check (min_price <= price),
  constraint service_addons_pkr_check check (
    (price_pkr is null and min_price_pkr is null)
    or (price_pkr is not null and min_price_pkr is not null and min_price_pkr <= price_pkr))
);

create index service_addons_service_idx on public.service_addons (service_key, sort);

revoke all on public.service_addons from anon, authenticated;
grant select on public.service_addons to authenticated;

alter table public.service_addons enable row level security;
create policy service_addons_read on public.service_addons for select to authenticated
using ((select app_private.active_role()) in ('owner', 'admin', 'sales_lead', 'salesperson', 'pm'));

---------------------------------------------------------------------------------------------
-- 4. Non-productive hours (manual for now), kept with the studio numbers
---------------------------------------------------------------------------------------------
alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'nonprod_leave_hours', 'nonprod_equipment_hours', 'nonprod_idle_hours', 'nonprod_meeting_hours'));

insert into public.studio_numbers (key, value) values
  ('nonprod_leave_hours', 70), ('nonprod_equipment_hours', 20), ('nonprod_idle_hours', 26.8), ('nonprod_meeting_hours', 0)
on conflict (key) do nothing;

-- Owner types the four numbers (hours a month).
create or replace function app_private.save_productivity(p jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_leave numeric;
  v_equipment numeric;
  v_idle numeric;
  v_meeting numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_leave := (p ->> 'leave')::numeric;
    v_equipment := (p ->> 'equipment')::numeric;
    v_idle := (p ->> 'idle')::numeric;
    v_meeting := (p ->> 'meeting')::numeric;
  exception when others then raise exception 'invalid_productivity' using errcode = '22023';
  end;
  if v_leave is null or v_equipment is null or v_idle is null or v_meeting is null
     or least(v_leave, v_equipment, v_idle, v_meeting) < 0
     or greatest(v_leave, v_equipment, v_idle, v_meeting) > 2000 then
    raise exception 'invalid_productivity' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('nonprod_leave_hours', v_leave, now(), (select auth.uid())),
    ('nonprod_equipment_hours', v_equipment, now(), (select auth.uid())),
    ('nonprod_idle_hours', v_idle, now(), (select auth.uid())),
    ('nonprod_meeting_hours', v_meeting, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
end
$$;

create or replace function public.save_productivity(p jsonb) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_productivity(p) $$;

revoke all on function app_private.save_productivity(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_productivity(jsonb) to authenticated;
revoke all on function public.save_productivity(jsonb) from public, anon;
grant execute on function public.save_productivity(jsonb) to authenticated;

---------------------------------------------------------------------------------------------
-- 5. save_service: order prices, revision buffer, add-ons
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
  buffer_pct numeric := 10;
  u_price numeric; u_min numeric; r_price numeric; r_min numeric;
  u_order numeric; u_order_min numeric; r_order numeric; r_order_min numeric;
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
  add_in jsonb;
  add_name text;
  add_hours numeric;
  add_pct numeric;
  add_price numeric;
  add_min numeric;
  add_price_pkr numeric;
  add_min_pkr numeric;
  add_count integer := 0;
  base text;
  n integer := 1;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid_service' using errcode = '22023'; end if;
  begin
    hrs := coalesce((p ->> 'hours')::numeric, 0);
    buffer_pct := coalesce((p ->> 'buffer_pct')::numeric, 10);
    u_price := (p -> 'usd' ->> 'price')::numeric;
    u_min := (p -> 'usd' ->> 'min')::numeric;
    u_order := (p -> 'usd' ->> 'order')::numeric;
    u_order_min := (p -> 'usd' ->> 'order_min')::numeric;
    r_price := (p -> 'pkr' ->> 'price')::numeric;
    r_min := (p -> 'pkr' ->> 'min')::numeric;
    r_order := (p -> 'pkr' ->> 'order')::numeric;
    r_order_min := (p -> 'pkr' ->> 'order_min')::numeric;
  exception when others then raise exception 'invalid_service' using errcode = '22023';
  end;
  if char_length(nm) not between 1 and 60 or char_length(coalesce(nm_ur, '')) > 60
     or char_length(coalesce(p ->> 'hint', '')) > 120 or char_length(coalesce(p ->> 'hint_ur', '')) > 120
     or v_unit is null or v_unit not in ('second', 'each', 'minute')
     or buffer_pct < 0 or buffer_pct > 100 or round(buffer_pct, 2) <> buffer_pct then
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

  -- USD per unit is needed; PKR per unit may be empty (both boxes) until the Owner sets it.
  if u_price is null or u_min is null or u_min < 0 or u_min > u_price or u_price > 100000
     or round(u_price, 2) <> u_price or round(u_min, 2) <> u_min
     or ((r_price is null) <> (r_min is null))
     or (r_price is not null and (r_min < 0 or r_min > r_price or r_price > 10000000
                                  or round(r_price, 2) <> r_price or round(r_min, 2) <> r_min)) then
    raise exception 'invalid_rate' using errcode = '22023';
  end if;
  -- Per-order price: both boxes or none, minimum not above price.
  if ((u_order is null) <> (u_order_min is null))
     or (u_order is not null and (u_order < 0 or u_order > 100000 or u_order_min < 0 or u_order_min > u_order
                                  or round(u_order, 2) <> u_order or round(u_order_min, 2) <> u_order_min)) then
    raise exception 'invalid_rate' using errcode = '22023';
  end if;
  if ((r_order is null) <> (r_order_min is null))
     or (r_order is not null and (r_order < 0 or r_order > 10000000 or r_order_min < 0 or r_order_min > r_order
                                  or round(r_order, 2) <> r_order or round(r_order_min, 2) <> r_order_min)) then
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

  -- Add-ons: name, hours, animation %, price and minimum.
  if p ? 'addons' then
    if jsonb_typeof(p -> 'addons') is distinct from 'array' or jsonb_array_length(p -> 'addons') > 20 then
      raise exception 'invalid_addon' using errcode = '22023';
    end if;
    for add_in in select value from jsonb_array_elements(p -> 'addons') loop
      add_count := add_count + 1;
      begin
        add_name := btrim(coalesce(add_in ->> 'name', ''));
        add_hours := (add_in ->> 'hours')::numeric;
        add_pct := coalesce((add_in ->> 'anim_pct')::numeric, 0);
        add_price := (add_in -> 'usd' ->> 'price')::numeric;
        add_min := (add_in -> 'usd' ->> 'min')::numeric;
        add_price_pkr := (add_in -> 'pkr' ->> 'price')::numeric;
        add_min_pkr := (add_in -> 'pkr' ->> 'min')::numeric;
      exception when others then
        raise exception 'invalid_addon' using errcode = '22023';
      end;
      if char_length(add_name) not between 1 and 40
         or add_hours is null or add_hours <= 0 or add_hours > 1000 or round(add_hours, 2) <> add_hours
         or add_pct is null or add_pct < 0 or add_pct > 500 or round(add_pct, 2) <> add_pct
         or add_price is null or add_price < 0 or add_price > 100000
         or add_min is null or add_min < 0 or add_min > add_price
         or round(add_price, 2) <> add_price or round(add_min, 2) <> add_min
         or ((add_price_pkr is null) <> (add_min_pkr is null))
         or (add_price_pkr is not null and (add_price_pkr < 0 or add_price_pkr > 10000000
              or add_min_pkr < 0 or add_min_pkr > add_price_pkr
              or round(add_price_pkr, 2) <> add_price_pkr or round(add_min_pkr, 2) <> add_min_pkr)) then
        raise exception 'invalid_addon' using errcode = '22023';
      end if;
    end loop;
  end if;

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

  insert into public.service_rates (service_key, price_low, price_high, price_low_pkr, price_high_pkr, price_order, price_order_pkr)
  values (k, u_price, u_price, r_price, r_price, u_order, r_order)
  on conflict (service_key) do update set price_low = excluded.price_low, price_high = excluded.price_high,
    price_low_pkr = excluded.price_low_pkr, price_high_pkr = excluded.price_high_pkr,
    price_order = excluded.price_order, price_order_pkr = excluded.price_order_pkr;
  insert into public.service_rate_floors (service_key, price_min, price_min_pkr, price_min_order, price_min_order_pkr)
  values (k, u_min, r_min, u_order_min, r_order_min)
  on conflict (service_key) do update set price_min = excluded.price_min, price_min_pkr = excluded.price_min_pkr,
    price_min_order = excluded.price_min_order, price_min_order_pkr = excluded.price_min_order_pkr;
  insert into public.service_production_hours (service_key, hours_per_unit, fixed_order_hours, revision_buffer_pct, updated_at, updated_by)
  values (k, hrs, fixed_hrs, buffer_pct, now(), (select auth.uid()))
  on conflict (service_key) do update set hours_per_unit = excluded.hours_per_unit,
    fixed_order_hours = excluded.fixed_order_hours, revision_buffer_pct = excluded.revision_buffer_pct,
    updated_at = now(), updated_by = excluded.updated_by;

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

  if p ? 'addons' then
    delete from public.service_addons where service_key = k;
    insert into public.service_addons (service_key, sort, name, hours, anim_pct, price, min_price, price_pkr, min_price_pkr)
    select k, adds.ord::integer, btrim(adds.item ->> 'name'),
           (adds.item ->> 'hours')::numeric, coalesce((adds.item ->> 'anim_pct')::numeric, 0),
           (adds.item -> 'usd' ->> 'price')::numeric, (adds.item -> 'usd' ->> 'min')::numeric,
           (adds.item -> 'pkr' ->> 'price')::numeric, (adds.item -> 'pkr' ->> 'min')::numeric
    from jsonb_array_elements(p -> 'addons') with ordinality as adds(item, ord);
  end if;

  return k;
end
$$;

---------------------------------------------------------------------------------------------
-- 6. Cost of one studio hour from the artists' productive hours
---------------------------------------------------------------------------------------------
create or replace function app_private.studio_hour_cost() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_rate numeric := (select value from public.studio_costs where key = 'usd_rate');
  v_minutes integer := app_private.office_minutes_week();
  v_days integer := app_private.office_days_week();
  v_office_hours numeric := round(v_minutes / 60.0 * 52 / 12, 1);
  v_costs numeric;
  v_missing_rate boolean;
  v_artist_pay numeric;
  v_other_pay numeric;
  v_scheduled numeric;
  v_artists integer;
  v_shifts integer := (select count(*) from public.studio_shifts);
  v_leave numeric := coalesce(app_private.studio_number('nonprod_leave_hours'), 0);
  v_equipment numeric := coalesce(app_private.studio_number('nonprod_equipment_hours'), 0);
  v_idle numeric := coalesce(app_private.studio_number('nonprod_idle_hours'), 0);
  v_meeting numeric := coalesce(app_private.studio_number('nonprod_meeting_hours'), 0);
  v_nonprod numeric;
  v_productive numeric;
  v_salaries numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;

  -- A dollar cost needs the dollar rate; without it that cost is left out and flagged.
  select coalesce(sum((case when e.currency = 'USD' then e.amount * v_rate else e.amount end) * case e.every
                        when 'day' then v_days * 52 / 12.0
                        when 'week' then 52 / 12.0
                        when 'year' then 1 / 12.0
                        else 1 end)
                  filter (where e.currency = 'PKR' or v_rate is not null), 0),
         coalesce(bool_or(e.currency = 'USD' and v_rate is null), false)
  into v_costs, v_missing_rate
  from public.studio_expenses e;

  -- (their hours a day - their break) x days a week x 52 / 12. A shift's own days win; Flexible uses days_per_week.
  select coalesce(sum(m.salary_pkr) filter (where m.is_artist), 0),
         coalesce(sum(m.salary_pkr) filter (where not m.is_artist), 0),
         coalesce(sum(greatest(coalesce(m.work_hours, s.hours, 8) - coalesce(m.work_break, s.break_hours, 0), 0)
                      * coalesce(
                          m.days_per_week,
                          case when s.id is not null then
                            (select count(*) from generate_series(0, 6) d where (s.days >> d) & 1 = 1)
                          end,
                          v_days) * 52 / 12) filter (where m.is_artist), 0),
         count(*) filter (where m.is_artist)
  into v_artist_pay, v_other_pay, v_scheduled, v_artists
  from public.team_costs m
  left join public.studio_shifts s on s.id = m.shift_id
  where m.pay_type <> 'freelancer' and (m.contract_until is null or m.contract_until >= current_date);

  -- Scheduled hours are the artists' real work hours (breaks already left out).
  -- Productive hours are what is left after leave, equipment/power/net, idle and meetings.
  v_scheduled := round(v_scheduled, 1);
  v_nonprod := round(v_leave + v_equipment + v_idle + v_meeting, 1);
  v_productive := greatest(round(v_scheduled - v_nonprod, 1), 0);
  v_salaries := v_artist_pay + v_other_pay;

  return jsonb_build_object(
    'costs', round(v_costs), 'artist_pay', v_artist_pay, 'other_pay', v_other_pay,
    'salaries', v_salaries,
    'total', round(v_costs + v_salaries),
    'hours', v_productive, 'hours_scheduled', v_scheduled,
    'nonproductive_hours', v_nonprod,
    'nonproductive', jsonb_build_object('leave', v_leave, 'equipment', v_equipment, 'idle', v_idle, 'meeting', v_meeting),
    'utilization_pct', case when v_scheduled > 0 then round(v_productive * 100 / v_scheduled, 1) else null end,
    'artists', v_artists, 'days', v_days, 'office_hours', v_office_hours, 'shifts', v_shifts,
    'windows', app_private.office_windows(), 'usd_rate', v_rate,
    'missing_rate', coalesce(v_missing_rate, false),
    'per_hour', case when v_productive > 0 then round((v_costs + v_salaries) / v_productive) end,
    'artist_part', case when v_productive > 0 then round(v_artist_pay / v_productive) end,
    'studio_part', case when v_productive > 0 then round((v_costs + v_other_pay) / v_productive) end,
    'per_office_hour', case when v_office_hours > 0 then round((v_costs + v_salaries) / v_office_hours) end);
end
$$;
