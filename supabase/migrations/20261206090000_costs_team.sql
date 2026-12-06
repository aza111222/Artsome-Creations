-- Kharcha (Owner only for now; later the Accountant/HR): monthly costs + team -> cost of one studio work hour.
-- Rule (Owner, 6 Dec): every rupee paid counts (break included), spread over the artists' real work hours
-- (shift - break), because order hours never include the break. Freelancers are paid per job: their fixed
-- price goes to that order, and the order also carries the studio part (office costs + non-artist salaries)
-- for the service's estimated hours.

-- Break is set once for the whole studio, next to the working hours.
alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'work_start_hour', 'work_end_hour', 'work_days', 'work_break_hours'));
insert into public.studio_numbers (key, value) values ('work_break_hours', 1) on conflict (key) do nothing;

create table public.studio_expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('rent', 'bills', 'software', 'equipment', 'other')),
  amount numeric(12, 2) not null check (amount > 0 and amount <= 100000000),
  currency text not null default 'PKR' check (currency in ('PKR', 'USD')),
  every text not null default 'month' check (every in ('month', 'year')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index studio_expenses_updated_by_idx on public.studio_expenses (updated_by);

create table public.team_costs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  job text check (job is null or char_length(btrim(job)) between 1 and 40),
  -- fixed = permanent, contract = monthly until a date, freelancer = fixed price per job (no salary here).
  pay_type text not null check (pay_type in ('fixed', 'contract', 'freelancer')),
  salary_pkr numeric(12, 2) check (salary_pkr is null or (salary_pkr > 0 and salary_pkr <= 10000000)),
  is_artist boolean not null default false,
  -- null = the studio's shift (working hours) and work days.
  shift_hours numeric(4, 2) check (shift_hours is null or (shift_hours > 0 and shift_hours <= 24)),
  days_per_week numeric(3, 1) check (days_per_week is null or (days_per_week > 0 and days_per_week <= 7)),
  contract_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  check ((pay_type = 'freelancer') = (salary_pkr is null)),
  check ((pay_type = 'contract') = (contract_until is not null))
);
create index team_costs_profile_idx on public.team_costs (profile_id);
create index team_costs_updated_by_idx on public.team_costs (updated_by);

revoke all on public.studio_expenses, public.team_costs from anon, authenticated;
grant select on public.studio_expenses, public.team_costs to authenticated;
alter table public.studio_expenses enable row level security;
alter table public.team_costs enable row level security;
create policy studio_expenses_read on public.studio_expenses for select to authenticated
using ((select app_private.active_role()) = 'owner');
create policy team_costs_read on public.team_costs for select to authenticated
using ((select app_private.active_role()) = 'owner');

---------------------------------------------------------------------------------------------
-- Save / remove (Owner)
---------------------------------------------------------------------------------------------
-- p: {"id": null|uuid, "name": "Moho Pro", "kind": "software", "amount": 120, "currency": "USD", "every": "year"}
create function app_private.save_expense(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_amount numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_amount := (p ->> 'amount')::numeric;
  exception when others then
    raise exception 'invalid_expense' using errcode = '22023';
  end;
  if v_amount is null or round(v_amount, 2) <> v_amount or v_amount <= 0 or v_amount > 100000000
     or char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 80
     or coalesce(p ->> 'kind', '') not in ('rent', 'bills', 'software', 'equipment', 'other')
     or coalesce(p ->> 'currency', '') not in ('PKR', 'USD')
     or coalesce(p ->> 'every', '') not in ('month', 'year') then
    raise exception 'invalid_expense' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.studio_expenses (name, kind, amount, currency, every, updated_by)
    values (btrim(p ->> 'name'), p ->> 'kind', v_amount, p ->> 'currency', p ->> 'every', (select auth.uid()))
    returning id into v_id;
  else
    update public.studio_expenses
    set name = btrim(p ->> 'name'), kind = p ->> 'kind', amount = v_amount, currency = p ->> 'currency',
        every = p ->> 'every', updated_at = now(), updated_by = (select auth.uid())
    where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end
$$;

create function app_private.delete_expense(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.studio_expenses where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end
$$;

-- p: {"id", "profile_id", "name", "job", "pay_type", "salary": 55000, "artist": true,
--     "shift_hours": null|6, "days": null|5, "until": "2027-06-30"}
create function app_private.save_team_member(p jsonb) returns uuid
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
  return v_id;
end
$$;

create function app_private.delete_team_member(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.team_costs where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end
$$;

create function app_private.save_break_hours(p_hours numeric) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_hours is null or p_hours < 0 or p_hours > 8 or round(p_hours * 4) <> p_hours * 4 then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by)
  values ('work_break_hours', p_hours, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end
$$;

---------------------------------------------------------------------------------------------
-- The answer: cost of one studio work hour, worked out live (a contract that ended drops out by itself).
---------------------------------------------------------------------------------------------
create function app_private.studio_hour_cost() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_start numeric := coalesce(app_private.studio_number('work_start_hour'), 10);
  v_end numeric := coalesce(app_private.studio_number('work_end_hour'), 19);
  v_mask integer := coalesce(app_private.studio_number('work_days'), 63)::integer;
  v_break numeric := coalesce(app_private.studio_number('work_break_hours'), 1);
  v_rate numeric := (select value from public.studio_costs where key = 'usd_rate');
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
  v_shift := case when v_end > v_start then v_end - v_start else v_end + 24 - v_start end;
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
    'missing_rate', coalesce(v_missing_rate, false),
    'per_hour', case when v_hours > 0 then round((v_costs + v_artist_pay + v_other_pay) / v_hours) end,
    'artist_part', case when v_hours > 0 then round(v_artist_pay / v_hours) end,
    'studio_part', case when v_hours > 0 then round((v_costs + v_other_pay) / v_hours) end);
end
$$;

-- Public wrappers (the API only sees public).
create function public.save_expense(p jsonb) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.save_expense(p) $$;
create function public.delete_expense(p_id uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.delete_expense(p_id) $$;
create function public.save_team_member(p jsonb) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.save_team_member(p) $$;
create function public.delete_team_member(p_id uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.delete_team_member(p_id) $$;
create function public.save_break_hours(p_hours numeric) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_break_hours(p_hours) $$;
create function public.studio_hour_cost() returns jsonb
language sql stable security invoker set search_path = '' as $$ select app_private.studio_hour_cost() $$;

revoke all on function app_private.save_expense(jsonb), app_private.delete_expense(uuid),
  app_private.save_team_member(jsonb), app_private.delete_team_member(uuid),
  app_private.save_break_hours(numeric), app_private.studio_hour_cost() from public, anon, authenticated;
grant execute on function app_private.save_expense(jsonb), app_private.delete_expense(uuid),
  app_private.save_team_member(jsonb), app_private.delete_team_member(uuid),
  app_private.save_break_hours(numeric), app_private.studio_hour_cost() to authenticated;
revoke all on function public.save_expense(jsonb), public.delete_expense(uuid),
  public.save_team_member(jsonb), public.delete_team_member(uuid),
  public.save_break_hours(numeric), public.studio_hour_cost() from public, anon;
grant execute on function public.save_expense(jsonb), public.delete_expense(uuid),
  public.save_team_member(jsonb), public.delete_team_member(uuid),
  public.save_break_hours(numeric), public.studio_hour_cost() to authenticated;
