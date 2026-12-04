-- Fix 1: studio cost save failed online ("UPDATE requires a WHERE clause") -> add a WHERE.
create or replace function app_private.save_studio_costs(p_cost numeric, p_rate numeric) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (p_cost is not null and (p_cost <= 0 or p_cost > 10000000 or round(p_cost, 2) <> p_cost))
     or (p_rate is not null and (p_rate <= 0 or p_rate > 100000 or round(p_rate, 2) <> p_rate)) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update public.studio_costs set value = case key when 'cost_per_hour_pkr' then p_cost else p_rate end,
         updated_at = now(), updated_by = (select auth.uid())
  where key in ('cost_per_hour_pkr', 'usd_rate');
end
$$;

-- Fix 2: office hours may run past midnight (21:00 -> 06:00). End 0..24, end must differ from start.
create or replace function app_private.save_work_hours(p_start integer, p_end integer, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_start not between 0 and 23 or p_end not between 0 and 24 or p_end = p_start or p_days not between 1 and 127 then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('work_start_hour', p_start, now(), (select auth.uid())),
    ('work_end_hour', p_end, now(), (select auth.uid())),
    ('work_days', p_days, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end
$$;
