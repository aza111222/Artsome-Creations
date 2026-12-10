-- Work steps inside a service: ordered tasks (name, hours, what it scales with).
-- When a service defines work steps, per-unit production hours are computed from unit and every_n steps;
-- fixed/multiplier steps (order, character, background, drawing) are stored for order/project breakdowns.

---------------------------------------------------------------------------------------------
-- Work steps table
---------------------------------------------------------------------------------------------
create table public.service_work_steps (
  id uuid primary key default gen_random_uuid(),
  service_key text not null references public.service_types (key) on delete cascade,
  sort integer not null check (sort between 1 and 50),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  name_ur text check (name_ur is null or char_length(btrim(name_ur)) between 1 and 60),
  hours numeric(6, 2) not null check (hours > 0 and hours <= 1000),
  per text not null check (per in ('order', 'unit', 'character', 'background', 'drawing', 'every_n')),
  every_n integer check ((per = 'every_n' and every_n between 1 and 10000) or (per <> 'every_n' and every_n is null)),
  unique (service_key, sort)
);

create index service_work_steps_service_idx on public.service_work_steps (service_key, sort);

revoke all on public.service_work_steps from anon, authenticated;
grant select on public.service_work_steps to authenticated;

alter table public.service_work_steps enable row level security;
create policy service_work_steps_read on public.service_work_steps for select to authenticated
using ((select app_private.active_role()) in ('owner', 'admin', 'sales_lead', 'salesperson', 'pm'));

---------------------------------------------------------------------------------------------
-- Update save_service to validate and save optional work_steps
---------------------------------------------------------------------------------------------
create or replace function app_private.save_service(p jsonb) returns text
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
  ws jsonb;
  ws_name text;
  ws_name_ur text;
  ws_hours numeric;
  ws_per text;
  ws_every integer;
  ws_unit_hrs numeric := 0;
  has_work_steps boolean := (p ? 'work_steps');
  ws_count integer := 0;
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

  -- Work steps: optional ordered list of tasks inside this service.
  if has_work_steps then
    if jsonb_typeof(p -> 'work_steps') is distinct from 'array' or jsonb_array_length(p -> 'work_steps') > 30 then
      raise exception 'invalid_work_step' using errcode = '22023';
    end if;
    for ws in select value from jsonb_array_elements(p -> 'work_steps') loop
      ws_count := ws_count + 1;
      begin
        ws_name := btrim(coalesce(ws ->> 'name', ''));
        ws_name_ur := nullif(btrim(coalesce(ws ->> 'name_ur', '')), '');
        ws_hours := (ws ->> 'hours')::numeric;
        ws_per := ws ->> 'per';
        ws_every := case when ws_per = 'every_n' then (ws ->> 'every_n')::integer else null end;
      exception when others then
        raise exception 'invalid_work_step' using errcode = '22023';
      end;
      if char_length(ws_name) not between 1 and 60
         or char_length(coalesce(ws_name_ur, '')) > 60
         or ws_hours is null or ws_hours <= 0 or ws_hours > 1000 or round(ws_hours, 2) <> ws_hours
         or ws_per is null or ws_per not in ('order', 'unit', 'character', 'background', 'drawing', 'every_n')
         or (ws_per = 'every_n' and (ws_every is null or ws_every < 1 or ws_every > 10000)) then
        raise exception 'invalid_work_step' using errcode = '22023';
      end if;
      if ws_per = 'unit' then
        ws_unit_hrs := ws_unit_hrs + ws_hours;
      elsif ws_per = 'every_n' then
        ws_unit_hrs := ws_unit_hrs + round(ws_hours / ws_every, 2);
      end if;
    end loop;
    if ws_count > 0 then
      hrs := least(round(ws_unit_hrs, 2), 1000);
    end if;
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

  if has_work_steps then
    delete from public.service_work_steps where service_key = k;
    insert into public.service_work_steps (service_key, sort, name, name_ur, hours, per, every_n)
    select k, ord::integer, btrim(st.step ->> 'name'), nullif(btrim(coalesce(st.step ->> 'name_ur', '')), ''),
           (st.step ->> 'hours')::numeric, st.step ->> 'per',
           case when st.step ->> 'per' = 'every_n' then (st.step ->> 'every_n')::integer else null end
    from jsonb_array_elements(p -> 'work_steps') with ordinality as st(step, ord);
  end if;

  return k;
end
$$;
