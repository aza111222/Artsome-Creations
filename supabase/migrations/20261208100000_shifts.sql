-- Shifts (Owner, 8 Dec): the studio's working time is a LIST of shifts, not one office window plus one shift.
-- Clients see when the studio is open (the shifts added together). A person picks a shift (Din / Raat / ...) or
-- is Flexible; their work hours come from that shift, or from "Apne ghante" when they have their own deal.
-- Nothing is typed twice: the office time, the office days and the month's open hours all follow from the shifts.

---------------------------------------------------------------------------------------------
-- The shifts
---------------------------------------------------------------------------------------------
create table public.studio_shifts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 24),
  -- Whole or half hours only, like the rest of the app.
  start_hour numeric(4, 2) not null check (start_hour >= 0 and start_hour < 24 and round(start_hour * 4) = start_hour * 4),
  hours numeric(4, 2) not null check (hours >= 1 and hours <= 23 and round(hours * 2) = hours * 2),
  break_hours numeric(3, 2) not null default 1 check (break_hours >= 0 and round(break_hours * 4) = break_hours * 4),
  -- Same weekday mask as before: bit 0 = Sunday ... bit 6 = Saturday.
  days integer not null default 63 check (days between 1 and 127),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  check (break_hours < hours)
);
create index studio_shifts_updated_by_idx on public.studio_shifts (updated_by);

-- Start with one shift built from today's settings: nothing changes for anyone.
insert into public.studio_shifts (name, start_hour, hours, break_hours, days, sort)
select case when coalesce((select value from public.studio_numbers where key = 'work_start_hour'), 10) >= 12 then 'Raat' else 'Din' end,
       coalesce((select value from public.studio_numbers where key = 'work_start_hour'), 10),
       least(23, greatest(1, coalesce(
         (select value from public.studio_numbers where key = 'shift_hours'),
         greatest(1, case
           when coalesce((select value from public.studio_numbers where key = 'work_end_hour'), 19)
              > coalesce((select value from public.studio_numbers where key = 'work_start_hour'), 10)
           then coalesce((select value from public.studio_numbers where key = 'work_end_hour'), 19)
              - coalesce((select value from public.studio_numbers where key = 'work_start_hour'), 10)
           else coalesce((select value from public.studio_numbers where key = 'work_end_hour'), 19) + 24
              - coalesce((select value from public.studio_numbers where key = 'work_start_hour'), 10)
         end)))),
       least(7, coalesce((select value from public.studio_numbers where key = 'work_break_hours'), 1)),
       coalesce((select value from public.studio_numbers where key = 'work_days'), 63)::integer,
       0;

revoke all on public.studio_shifts from anon, authenticated;
grant select on public.studio_shifts to authenticated;
alter table public.studio_shifts enable row level security;
create policy studio_shifts_read on public.studio_shifts for select to authenticated
using ((select app_private.active_role()) = 'owner');

---------------------------------------------------------------------------------------------
-- A person's time: their shift, or Flexible, plus an optional own deal
---------------------------------------------------------------------------------------------
alter table public.team_costs
  add column shift_id uuid references public.studio_shifts (id) on delete set null,
  -- Their own hours a day (null = the shift's hours). Flexible needs this.
  add column work_hours numeric(4, 2)
    check (work_hours is null or (work_hours > 0 and work_hours <= 23 and round(work_hours * 2) = work_hours * 2)),
  -- Their own break (null = the shift's break).
  add column work_break numeric(3, 2)
    check (work_break is null or (work_break >= 0 and round(work_break * 4) = work_break * 4));

-- Old "Alag shift" hours become their own hours; everyone else goes on the first shift.
update public.team_costs set shift_id = (select id from public.studio_shifts order by sort, created_at limit 1);
alter table public.team_costs rename column shift_hours to legacy_shift_hours;
update public.team_costs set work_hours = nullif(round(least(23, legacy_shift_hours) * 2) / 2::numeric, 0) where legacy_shift_hours is not null;
alter table public.team_costs drop column legacy_shift_hours;

-- Everyone has a shift, or their own hours (Flexible); a break is always shorter than the day.
alter table public.team_costs
  add constraint team_costs_time_check check (pay_type = 'freelancer' or shift_id is not null or work_hours is not null),
  add constraint team_costs_break_check check (work_break is null or work_hours is null or work_break < work_hours);

-- The office is no longer typed by hand.
alter table public.studio_numbers drop constraint studio_numbers_key_check;
delete from public.studio_numbers where key in ('work_start_hour', 'work_end_hour', 'work_days', 'work_break_hours', 'shift_hours');
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day'));

---------------------------------------------------------------------------------------------
-- Expenses may be daily or weekly too (chai, food, fuel: things paid on working days)
---------------------------------------------------------------------------------------------
alter table public.studio_expenses drop constraint studio_expenses_every_check;
alter table public.studio_expenses add constraint studio_expenses_every_check check (every in ('day', 'week', 'month', 'year'));
alter table public.studio_expenses alter column every set default 'month';

-- Save a cost: day / week / month / year.
create or replace function app_private.save_expense(p jsonb) returns uuid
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
     or coalesce(p ->> 'every', '') not in ('day', 'week', 'month', 'year') then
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

---------------------------------------------------------------------------------------------
-- The office time, worked out from the shifts (nothing typed)
---------------------------------------------------------------------------------------------
-- Minutes of a week that any shift covers (overlapping shifts count once).
create function app_private.office_minutes_week() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer
  from generate_series(0, 6) d
  cross join generate_series(0, 1439) m
  where exists (
          select 1 from public.studio_shifts s
          where (s.days >> d) & 1 = 1
            and m >= round(s.start_hour * 60)
            and m < least(round(s.start_hour * 60 + s.hours * 60), 1440))
     or exists (
          select 1 from public.studio_shifts s
          where (s.days >> ((d + 6) % 7)) & 1 = 1
            and round(s.start_hour * 60 + s.hours * 60) > 1440
            and m < round(s.start_hour * 60 + s.hours * 60) - 1440)
$$;

-- How many days a week the studio opens.
create function app_private.office_days_week() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from generate_series(0, 6) d
  where exists (select 1 from public.studio_shifts s where (s.days >> d) & 1 = 1)
$$;

-- When the studio is open, for clients: one row per shift (start -> end; end past 24 means the next morning).
create function app_private.office_windows() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', s.name, 'start', s.start_hour, 'end', s.start_hour + s.hours, 'hours', s.hours) order by s.start_hour), '[]'::jsonb)
  from public.studio_shifts s
$$;

---------------------------------------------------------------------------------------------
-- Cost of one studio work hour, live from the shifts and the team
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
  v_hours numeric;
  v_artists integer;
  v_shifts integer := (select count(*) from public.studio_shifts);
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
  into v_artist_pay, v_other_pay, v_hours, v_artists
  from public.team_costs m
  left join public.studio_shifts s on s.id = m.shift_id
  where m.pay_type <> 'freelancer' and (m.contract_until is null or m.contract_until >= current_date);

  v_hours := round(v_hours, 1);
  return jsonb_build_object(
    'costs', round(v_costs), 'artist_pay', v_artist_pay, 'other_pay', v_other_pay,
    'total', round(v_costs + v_artist_pay + v_other_pay), 'hours', v_hours, 'artists', v_artists,
    'days', v_days, 'office_hours', v_office_hours, 'shifts', v_shifts,
    'windows', app_private.office_windows(), 'usd_rate', v_rate,
    'missing_rate', coalesce(v_missing_rate, false),
    'per_hour', case when v_hours > 0 then round((v_costs + v_artist_pay + v_other_pay) / v_hours) end,
    'artist_part', case when v_hours > 0 then round(v_artist_pay / v_hours) end,
    'studio_part', case when v_hours > 0 then round((v_costs + v_other_pay) / v_hours) end,
    'per_office_hour', case when v_office_hours > 0 then round((v_costs + v_artist_pay + v_other_pay) / v_office_hours) end);
end
$$;

---------------------------------------------------------------------------------------------
-- Save / remove a shift (Owner)
---------------------------------------------------------------------------------------------
-- p: {"id": null|uuid, "name": "Raat", "start": 21, "hours": 9, "break": 1, "days": 63}
create function app_private.save_shift_rule(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_start numeric;
  v_hours numeric;
  v_break numeric;
  v_days integer;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_start := (p ->> 'start')::numeric;
    v_hours := (p ->> 'hours')::numeric;
    v_break := coalesce((p ->> 'break')::numeric, 1);
    v_days := (p ->> 'days')::integer;
  exception when others then
    raise exception 'invalid_shift' using errcode = '22023';
  end;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 24
     or v_start is null or v_start < 0 or v_start >= 24 or round(v_start * 4) <> v_start * 4
     or v_hours is null or v_hours < 1 or v_hours > 23 or round(v_hours * 2) <> v_hours * 2
     or v_break is null or v_break < 0 or round(v_break * 4) <> v_break * 4 or v_break >= v_hours
     or v_days is null or v_days < 1 or v_days > 127 then
    raise exception 'invalid_shift' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.studio_shifts (name, start_hour, hours, break_hours, days, sort, updated_by)
    values (btrim(p ->> 'name'), v_start, v_hours, v_break, v_days,
            coalesce((select max(sort) + 1 from public.studio_shifts), 0), (select auth.uid()))
    returning id into v_id;
  else
    update public.studio_shifts
    set name = btrim(p ->> 'name'), start_hour = v_start, hours = v_hours, break_hours = v_break, days = v_days,
        updated_at = now(), updated_by = (select auth.uid())
    where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end
$$;

-- A shift with people on it is not removed (move them first), so hours never vanish by accident.
create function app_private.delete_shift_rule(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.team_costs where shift_id = p_id) then
    raise exception 'shift_in_use' using errcode = '22023';
  end if;
  delete from public.studio_shifts where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end
$$;

---------------------------------------------------------------------------------------------
-- Team member: shift (or Flexible), own hours, own break
---------------------------------------------------------------------------------------------
-- p: {"id", "profile_id", "name", "job", "pay_type", "salary": 55000, "artist": true,
--     "shift_id": null|uuid, "work_hours": null|7, "work_break": null|0, "days": null|5, "until": "2027-06-30"}
create or replace function app_private.save_team_member(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_profile uuid := nullif(p ->> 'profile_id', '')::uuid;
  v_type text := p ->> 'pay_type';
  v_salary numeric;
  v_shift_id uuid := nullif(p ->> 'shift_id', '')::uuid;
  v_hours numeric;
  v_break numeric;
  v_days numeric;
  v_until date;
  v_job text := nullif(btrim(coalesce(p ->> 'job', '')), '');
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_salary := nullif(p ->> 'salary', '')::numeric;
    v_hours := nullif(p ->> 'work_hours', '')::numeric;
    v_break := nullif(p ->> 'work_break', '')::numeric;
    v_days := nullif(p ->> 'days', '')::numeric;
    v_until := nullif(p ->> 'until', '')::date;
  exception when others then
    raise exception 'invalid_member' using errcode = '22023';
  end;
  if v_type = 'freelancer' then
    v_salary := null; v_until := null; v_shift_id := null; v_hours := null; v_break := null; v_days := null;
  end if;
  if v_type = 'fixed' then v_until := null; end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 80
     or coalesce(v_type, '') not in ('fixed', 'contract', 'freelancer')
     or (v_job is not null and char_length(v_job) > 40)
     or (v_type <> 'freelancer' and (v_salary is null or v_salary <= 0 or v_salary > 10000000 or round(v_salary, 2) <> v_salary))
     or (v_type = 'contract' and v_until is null)
     or (v_shift_id is not null and not exists (select 1 from public.studio_shifts where id = v_shift_id))
     or (v_hours is not null and (v_hours <= 0 or v_hours > 23 or round(v_hours * 2) <> v_hours * 2))
     or (v_break is not null and (v_break < 0 or round(v_break * 4) <> v_break * 4 or (v_hours is not null and v_break >= v_hours)))
     or (v_days is not null and (v_days <= 0 or v_days > 7 or round(v_days, 1) <> v_days)) then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  -- Flexible: no shift, so their own hours a day are the only thing that says how long they work.
  if v_type <> 'freelancer' and v_shift_id is null and v_hours is null then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if v_profile is not null and not exists (select 1 from public.profiles where id = v_profile) then
    raise exception 'invalid_member' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.team_costs (profile_id, name, job, pay_type, salary_pkr, is_artist, shift_id, work_hours,
                                   work_break, days_per_week, contract_until, updated_by)
    values (v_profile, btrim(p ->> 'name'), v_job, v_type, v_salary, coalesce((p ->> 'artist')::boolean, false),
            v_shift_id, v_hours, v_break, v_days, v_until, (select auth.uid()))
    returning id into v_id;
  else
    update public.team_costs
    set profile_id = v_profile, name = btrim(p ->> 'name'), job = v_job, pay_type = v_type, salary_pkr = v_salary,
        is_artist = coalesce((p ->> 'artist')::boolean, false), shift_id = v_shift_id, work_hours = v_hours,
        work_break = v_break, days_per_week = v_days, contract_until = v_until,
        updated_at = now(), updated_by = (select auth.uid())
    where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end
$$;

---------------------------------------------------------------------------------------------
-- Studio settings: the owner's access switches (unchanged) + the shifts public API
---------------------------------------------------------------------------------------------
create function public.save_shift_rule(p jsonb) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.save_shift_rule(p) $$;
create function public.delete_shift_rule(p_id uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.delete_shift_rule(p_id) $$;

revoke all on function app_private.save_shift_rule(jsonb), app_private.delete_shift_rule(uuid)
  from public, anon, authenticated;
revoke all on function app_private.office_minutes_week(), app_private.office_days_week(), app_private.office_windows()
  from public, anon, authenticated;
revoke all on function public.save_shift_rule(jsonb), public.delete_shift_rule(uuid) from public, anon;
grant execute on function public.save_shift_rule(jsonb), public.delete_shift_rule(uuid) to authenticated;

-- The old hand-typed office/shift settings are gone.
drop function if exists public.save_work_hours(integer, integer, integer);
drop function if exists public.save_shift(numeric, numeric);
drop function if exists public.save_break_hours(numeric);
drop function if exists app_private.save_work_hours(integer, integer, integer);
drop function if exists app_private.save_shift(numeric, numeric);
drop function if exists app_private.save_break_hours(numeric);
drop function if exists app_private.fit_office(numeric);
drop function if exists app_private.longest_shift();
drop function if exists app_private.office_length();



-- The client's order screen now lists the shifts instead of one opening and closing time.
create or replace function app_private.order_status(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  o record; pay record; q record; m record; pm_name text;
  side text := app_private.lead_side(p_lead);
  avg_minutes numeric;
begin
  if side is null or side = 'pm' then
    if not (app_private.active_role() = 'salesperson'
            and exists (select 1 from public.leads where id = p_lead and assigned_to = (select auth.uid()))) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  select * into o from public.orders where lead_id = p_lead;
  if not found then return null; end if;
  select * into pay from public.order_payments where order_id = o.id order by submitted_at desc limit 1;
  select * into m from public.payment_methods where id = pay.method_id;
  select * into q from public.quotes where id = o.quote_id;
  select display_name into pm_name from public.profiles where id = o.pm_id;
  -- Real average check time over the last 30 days (hand-checked payments only).
  select round(avg(extract(epoch from (checked_at - submitted_at)) / 60)) into avg_minutes
  from public.order_payments where checked_at > now() - interval '30 days';

  return jsonb_build_object(
    'id', o.id, 'code', o.code, 'status', o.status, 'currency', o.currency, 'total', o.total,
    'advance_pct', o.advance_pct, 'advance_amount', o.advance_amount,
    'started_at', o.started_at, 'pm_name', pm_name, 'invoice_no', o.invoice_no,
    'methods', case when o.status <> 'started' then coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'provider', x.provider, 'title', x.account_title,
        'number', x.account_number, 'auto', x.auto_confirm, 'qr_path', x.qr_path) order by x.auto_confirm desc, x.sort)
      from public.payment_methods x where x.enabled and x.currency = o.currency), '[]'::jsonb) end,
    'hours', jsonb_build_object('windows', app_private.office_windows(), 'avg_minutes', avg_minutes),
    'payment', case when pay.id is not null then jsonb_build_object(
      'id', pay.id, 'status', pay.status, 'note', pay.note, 'proof_path', pay.proof_path, 'tid', pay.tid,
      'method', m.provider, 'auto', coalesce(m.auto_confirm, false),
      'submitted_at', pay.submitted_at, 'checked_at', pay.checked_at) end,
    -- The invoice, once the advance is in: lines at their normal price, discount, rush, payments, balance.
    'invoice', case when o.invoice_no is not null then jsonb_build_object(
      'no', o.invoice_no, 'date', o.started_at,
      'lines', (select jsonb_agg(jsonb_build_object('service', t.label, 'unit', t.unit, 'qty', ql.qty,
                  'amount', round(ql.qty * greatest(ql.default_price, ql.unit_price), 2)) order by ql.sort)
                from public.quote_lines ql join public.service_types t on t.key = ql.service_key where ql.quote_id = q.id),
      'discount', greatest((select sum(round(ql.qty * greatest(ql.default_price, ql.unit_price), 2))
                            from public.quote_lines ql where ql.quote_id = q.id) - q.final_total, 0),
      'rush', q.rush_amount,
      'paid', (select coalesce(jsonb_agg(jsonb_build_object('amount', p.amount, 'date', p.checked_at, 'method', pm.provider, 'tid', p.tid)
                 order by p.checked_at), '[]'::jsonb)
               from public.order_payments p left join public.payment_methods pm on pm.id = p.method_id
               where p.order_id = o.id and p.status = 'received'),
      'balance', o.total - (select coalesce(sum(p.amount), 0) from public.order_payments p where p.order_id = o.id and p.status = 'received')
    ) end
  );
end
$$;
