-- Office time vs shift: office may be open longer than a shift, never shorter.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

delete from public.studio_expenses;
delete from public.team_costs;
-- 9 h night shift (21:00 -> 06:00), Mon-Sat, 1 h break; 1 USD = Rs 280.
update public.studio_numbers set value = v.val
from (values ('work_start_hour', 21), ('work_end_hour', 6), ('work_days', 63), ('work_break_hours', 1)) as v(k, val)
where key = v.k;
update public.studio_costs set value = 280 where key = 'usd_rate';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000f1', 'accounts@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000f1', 'accountant');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'accountant');

create function pg_temp.sign_in(who text) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || who,
    'role', 'authenticated',
    'session_id', '10000000-0000-0000-0000-0000000000' || who
  )::text, true)
$$;

delete from public.team_costs;
create temp table t (k text primary key, v text);
grant all on t to authenticated;
set local role authenticated;
select pg_temp.sign_in('a1');

select is((studio_hour_cost() ->> 'shift')::numeric, 9::numeric, 'Usual shift starts as the old office length (9 h)');
select is((studio_hour_cost() ->> 'office')::numeric, 9::numeric, 'Office 21:00-06:00 = 9 h');

-- Office open 11 h (staggered shifts); shift stays 9.
select lives_ok($$ select save_work_hours(21, 8, 63) $$, 'Office can be open longer than the shift');
select is((studio_hour_cost() ->> 'shift')::numeric, 9::numeric, 'Shift did not change with the office');

-- Office shorter than the shift is refused.
select throws_ok($$ select save_work_hours(21, 5, 63) $$, '22023', 'office_too_short', 'Office shorter than the shift refused');

-- A 10 h person on an office of 11 h: nothing moves. A 12 h person: office closes later.
select lives_ok($$ select save_team_member('{"name":"Ten","pay_type":"fixed","salary":50000,"artist":true,"shift_hours":10}') $$, '10 h shift');
select is((studio_hour_cost() ->> 'office')::numeric, 11::numeric, 'Office 11 h already covers 10 h');
insert into t select 'twelve', save_team_member('{"name":"Twelve","pay_type":"fixed","salary":50000,"artist":true,"shift_hours":12}')::text;
select is((studio_hour_cost() ->> 'office')::numeric, 12::numeric, 'A 12 h shift moves closing to 09:00');
select throws_ok($$ select save_work_hours(21, 8, 63) $$, '22023', 'office_too_short', 'Cannot shrink the office below the 12 h shift');

-- Usual shift longer than the office moves closing too.
select lives_ok(format($$ select delete_team_member('%s') $$, (select v from t where k = 'twelve')), 'remove 12 h');
select lives_ok($$ select save_shift(13, 1) $$, 'Usual shift 13 h');
select is((studio_hour_cost() ->> 'office')::numeric, 13::numeric, 'Office closes at 10:00 for a 13 h shift');
select throws_ok($$ select save_shift(8, 8) $$, '22023', 'invalid_hours', 'Break cannot eat the whole shift');

-- Office-hour cost: (costs + pay) ÷ office hours a month.
select ok((studio_hour_cost() ->> 'per_office_hour') is not null, 'Office-hour cost is there even with few artists');

select * from finish();
rollback;
