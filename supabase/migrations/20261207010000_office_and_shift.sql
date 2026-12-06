-- Office time vs shift (Owner, 7 Dec): the office opening/closing (clients see it) is not the same as one
-- person's shift. Shifts can be staggered, so the office may be open longer than any one shift, never shorter:
-- a longer shift moves the closing time later by itself. Break stays per person (paid, not work hours).

alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'work_start_hour', 'work_end_hour', 'work_days', 'work_break_hours', 'shift_hours'));

-- Start with the shift = today's office length (nothing changes for anyone).
insert into public.studio_numbers (key, value)
select 'shift_hours', case when e.value > s.value then e.value - s.value else e.value + 24 - s.value end
from public.studio_numbers s, public.studio_numbers e
where s.key = 'work_start_hour' and e.key = 'work_end_hour'
on conflict (key) do nothing;

create function app_private.office_length() returns numeric
language sql stable security definer set search_path = ''
as $$
  select case when e > s then e - s else e + 24 - s end
  from (select coalesce(app_private.studio_number('work_start_hour'), 10) s,
               coalesce(app_private.studio_number('work_end_hour'), 19) e) x
$$;

-- Longest shift anyone works: the usual shift or a person's own (ended contracts and freelancers left out).
create function app_private.longest_shift() returns numeric
language sql stable security definer set search_path = ''
as $$
  select greatest(coalesce(app_private.studio_number('shift_hours'), app_private.office_length()),
                  coalesce((select max(shift_hours) from public.team_costs
                            where pay_type <> 'freelancer' and (contract_until is null or contract_until >= current_date)), 0))
$$;

-- Keep the office open at least p_len hours: move the closing time later if needed.
create function app_private.fit_office(p_len numeric) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_start numeric := coalesce(app_private.studio_number('work_start_hour'), 10);
  v_end numeric;
begin
  if p_len is null or p_len >= 24 or p_len <= app_private.office_length() then return; end if;
  v_end := v_start + ceil(p_len);
  if v_end > 24 then v_end := v_end - 24; end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by)
  values ('work_end_hour', v_end, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end
$$;

-- The usual shift (break included) and the break, set once in Working hours.
create function app_private.save_shift(p_shift numeric, p_break numeric) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_shift is null or p_shift < 1 or p_shift > 23 or round(p_shift * 2) <> p_shift * 2
     or p_break is null or p_break < 0 or p_break > 8 or round(p_break * 4) <> p_break * 4 or p_break >= p_shift then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('shift_hours', p_shift, now(), (select auth.uid())),
    ('work_break_hours', p_break, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  perform app_private.fit_office(p_shift);
end
$$;

-- Office hours may not be shorter than the longest shift.
create or replace function app_private.save_work_hours(p_start integer, p_end integer, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_start not between 0 and 23 or p_end not between 0 and 24 or p_end = p_start or p_days not between 1 and 127 then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  if (case when p_end > p_start then p_end - p_start else p_end + 24 - p_start end) < app_private.longest_shift() then
    raise exception 'office_too_short' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('work_start_hour', p_start, now(), (select auth.uid())),
    ('work_end_hour', p_end, now(), (select auth.uid())),
    ('work_days', p_days, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end
$$;

create or replace function app_private.save_team_member(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_profile uuid := nullif(p ->> 'profile_id', '')::uuid;
  v_type text := p ->> 'pay_type';
  v_salary numeric;
  v_shift numeric;
  v_days numeric;
  v_until date;
  v_job text := nullif(btrim(coalesce(p ->> 'job', '')), '');
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_salary := nullif(p ->> 'salary', '')::numeric;
    v_shift := nullif(p ->> 'shift_hours', '')::numeric;
    v_days := nullif(p ->> 'days', '')::numeric;
    v_until := nullif(p ->> 'until', '')::date;
  exception when others then
    raise exception 'invalid_member' using errcode = '22023';
  end;
  if v_type = 'freelancer' then
    v_salary := null; v_until := null; v_shift := null; v_days := null;
  end if;
  if v_type = 'fixed' then v_until := null; end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 80
     or coalesce(v_type, '') not in ('fixed', 'contract', 'freelancer')
     or (v_job is not null and char_length(v_job) > 40)
     or (v_type <> 'freelancer' and (v_salary is null or v_salary <= 0 or v_salary > 10000000 or round(v_salary, 2) <> v_salary))
     or (v_type = 'contract' and v_until is null)
     or (v_shift is not null and (v_shift <= 0 or v_shift > 24 or round(v_shift, 2) <> v_shift))
     or (v_days is not null and (v_days <= 0 or v_days > 7 or round(v_days, 1) <> v_days)) then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if v_profile is not null and not exists (select 1 from public.profiles where id = v_profile) then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.team_costs (profile_id, name, job, pay_type, salary_pkr, is_artist, shift_hours,
                                   days_per_week, contract_until, updated_by)
    values (v_profile, btrim(p ->> 'name'), v_job, v_type, v_salary, coalesce((p ->> 'artist')::boolean, false),
            v_shift, v_days, v_until, (select auth.uid()))
    returning id into v_id;
  else
    update public.team_costs
    set profile_id = v_profile, name = btrim(p ->> 'name'), job = v_job, pay_type = v_type, salary_pkr = v_salary,
        is_artist = coalesce((p ->> 'artist')::boolean, false), shift_hours = v_shift, days_per_week = v_days,
        contract_until = v_until, updated_at = now(), updated_by = (select auth.uid())
    where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  -- A longer shift than the office is open: the office closes later by itself.
  if v_shift is not null then perform app_private.fit_office(v_shift); end if;
  return v_id;
end
$$;


create or replace function app_private.studio_hour_cost() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_start numeric := coalesce(app_private.studio_number('work_start_hour'), 10);
  v_end numeric := coalesce(app_private.studio_number('work_end_hour'), 19);
  v_mask integer := coalesce(app_private.studio_number('work_days'), 63)::integer;
  v_break numeric := coalesce(app_private.studio_number('work_break_hours'), 1);
  v_rate numeric := (select value from public.studio_costs where key = 'usd_rate');
  v_office numeric;
  v_shift numeric;
  v_days numeric;
  v_costs numeric;
  v_missing_rate boolean;
  v_artist_pay numeric;
  v_other_pay numeric;
  v_hours numeric;
  v_artists integer;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  -- Shift may run past midnight (21:00 -> 06:00 = 9 h).
  v_office := case when v_end > v_start then v_end - v_start else v_end + 24 - v_start end;
  -- The usual shift (break included) is its own number; the office may stay open longer (staggered shifts).
  v_shift := coalesce(app_private.studio_number('shift_hours'), v_office);
  v_days := (select count(*) from generate_series(0, 6) d where v_mask & (1 << d) <> 0);

  -- A dollar cost needs the dollar rate; without it that cost is left out and flagged.
  select coalesce(sum(case when e.currency = 'USD' then e.amount * v_rate else e.amount end
                      / case e.every when 'year' then 12 else 1 end)
                  filter (where e.currency = 'PKR' or v_rate is not null), 0),
         coalesce(bool_or(e.currency = 'USD' and v_rate is null), false)
  into v_costs, v_missing_rate
  from public.studio_expenses e;

  select coalesce(sum(m.salary_pkr) filter (where m.is_artist), 0),
         coalesce(sum(m.salary_pkr) filter (where not m.is_artist), 0),
         -- Real work hours a month: (shift - break) x days a week x 52 / 12.
         coalesce(sum(greatest(coalesce(m.shift_hours, v_shift) - v_break, 0)
                      * coalesce(m.days_per_week, v_days) * 52 / 12) filter (where m.is_artist), 0),
         count(*) filter (where m.is_artist)
  into v_artist_pay, v_other_pay, v_hours, v_artists
  from public.team_costs m
  where m.pay_type <> 'freelancer' and (m.contract_until is null or m.contract_until >= current_date);

  v_hours := round(v_hours, 1);
  return jsonb_build_object(
    'costs', round(v_costs), 'artist_pay', v_artist_pay, 'other_pay', v_other_pay,
    'total', round(v_costs + v_artist_pay + v_other_pay), 'hours', v_hours, 'artists', v_artists,
    'shift', v_shift, 'break', v_break, 'days', v_days, 'usd_rate', v_rate,
    'office', v_office, 'longest', app_private.longest_shift(),
    -- With no artists there is no work hour to price; this is what every open office hour costs.
    'office_hours', round(v_office * v_days * 52 / 12, 1),
    'per_office_hour', case when v_office * v_days > 0
      then round((v_costs + v_artist_pay + v_other_pay) / (v_office * v_days * 52 / 12)) end,
    'missing_rate', coalesce(v_missing_rate, false),
    'per_hour', case when v_hours > 0 then round((v_costs + v_artist_pay + v_other_pay) / v_hours) end,
    'artist_part', case when v_hours > 0 then round(v_artist_pay / v_hours) end,
    'studio_part', case when v_hours > 0 then round((v_costs + v_other_pay) / v_hours) end);
end
$$;


create function public.save_shift(p_shift numeric, p_break numeric) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_shift(p_shift, p_break) $$;

revoke all on function app_private.office_length(), app_private.longest_shift(), app_private.fit_office(numeric)
  from public, anon, authenticated;
revoke all on function app_private.save_shift(numeric, numeric) from public, anon, authenticated;
grant execute on function app_private.save_shift(numeric, numeric) to authenticated;
revoke all on function public.save_shift(numeric, numeric) from public, anon;
grant execute on function public.save_shift(numeric, numeric) to authenticated;
