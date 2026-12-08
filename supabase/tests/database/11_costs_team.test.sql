-- Kharcha: monthly costs, team and the cost of one studio work hour (Owner only).
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(31);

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

create temp table t (k text primary key, v text);
grant all on t to authenticated;
set local role authenticated;

-- Only the Owner
select pg_temp.sign_in('d1');
select throws_ok($$ select save_expense('{"name":"Rent","kind":"rent","amount":60000,"currency":"PKR","every":"month"}') $$,
  '42501', 'not_allowed', 'Salesperson cannot add a cost');
select pg_temp.sign_in('f1');
select throws_ok($$ select studio_hour_cost() $$, '42501', 'not_allowed', 'Accountant cannot see the hour cost yet');
select throws_ok($$ select save_team_member('{"name":"Ali","pay_type":"fixed","salary":60000,"artist":true}') $$,
  '42501', 'not_allowed', 'Accountant cannot add a team member yet');

select pg_temp.sign_in('a1');
select is((studio_hour_cost() ->> 'per_hour'), null, 'No artists yet: no hour cost');

-- Costs
insert into t select 'rent', save_expense('{"name":"Office rent","kind":"rent","amount":60000,"currency":"PKR","every":"month"}')::text;
select ok((select v from t where k = 'rent') is not null, 'Owner adds a cost');
select lives_ok($$ select save_expense('{"name":"Electricity","kind":"bills","amount":25000,"currency":"PKR","every":"month"}') $$, 'bill');
select lives_ok($$ select save_expense('{"name":"Internet","kind":"bills","amount":5000,"currency":"PKR","every":"month"}') $$, 'internet');
select lives_ok($$ select save_expense('{"name":"After Effects","kind":"software","amount":23,"currency":"USD","every":"month"}') $$, 'dollar cost');
insert into t select 'moho', save_expense('{"name":"Moho","kind":"software","amount":100,"currency":"USD","every":"year"}')::text;
select lives_ok(format($$ select save_expense('{"id":"%s","name":"Moho Pro","kind":"software","amount":120,"currency":"USD","every":"year"}') $$,
  (select v from t where k = 'moho')), 'Owner edits a cost');
select is((select name from studio_expenses where id = (select v from t where k = 'moho')::uuid), 'Moho Pro', 'edit saved');
select throws_ok($$ select save_expense('{"name":"Rent","kind":"rent","amount":-5,"currency":"PKR","every":"month"}') $$,
  '22023', 'invalid_expense', 'Negative amount refused');
select throws_ok($$ select save_expense('{"name":"","kind":"rent","amount":5,"currency":"PKR","every":"month"}') $$,
  '22023', 'invalid_expense', 'Empty name refused');
select throws_ok($$ select save_expense('{"name":"X","kind":"food","amount":5,"currency":"PKR","every":"month"}') $$,
  '22023', 'invalid_expense', 'Unknown type refused');
-- 60,000 + 25,000 + 5,000 + 23 x 280 + 120 x 280 / 12 = 99,240
select is((studio_hour_cost() ->> 'costs')::numeric, 99240::numeric, 'Monthly costs: dollars and yearly turned into rupees a month');

-- Team
select lives_ok(format($$ select save_team_member('{"shift_id":"%s","name":"Ali Raza","job":"Artist","pay_type":"fixed","salary":60000,"artist":true}') $$, pg_temp.shift_id()), 'permanent artist');
select lives_ok(format($$ select save_team_member('{"shift_id":"%s","name":"Sara Khan","job":"Artist","pay_type":"contract","salary":55000,"artist":true,"until":"2099-06-30"}') $$, pg_temp.shift_id()), 'contract artist');
select lives_ok(format($$ select save_team_member('{"shift_id":"%s","name":"Usman","job":"PM","pay_type":"fixed","salary":70000,"artist":false}') $$, pg_temp.shift_id()), 'PM');
select lives_ok(format($$ select save_team_member('{"shift_id":"%s","name":"Hina","job":"Salesperson","pay_type":"fixed","salary":40000}') $$, pg_temp.shift_id()), 'Salesperson');
insert into t select 'bilal', save_team_member('{"name":"Bilal","job":"Artist","pay_type":"freelancer","salary":9999,"artist":true}')::text;
select is((select salary_pkr from team_costs where id = (select v from t where k = 'bilal')::uuid), null, 'Freelancer keeps no salary');
select lives_ok(format($$ select save_team_member('{"name":"Old","pay_type":"contract","salary":50000,"artist":true,"until":"2020-01-31","shift_id":"%s"}') $$, pg_temp.shift_id()), 'ended contract');
select throws_ok($$ select save_team_member('{"name":"X","pay_type":"contract","salary":50000}') $$,
  '22023', 'invalid_member', 'Contract needs an end date');
select throws_ok($$ select save_team_member('{"name":"X","pay_type":"fixed"}') $$,
  '22023', 'invalid_member', 'Permanent needs a salary');

-- 2 artists x (9 - 1) x 6 days x 52 / 12 = 416 h. (99,240 + 225,000) / 416 = 779.
select is((studio_hour_cost() ->> 'hours')::numeric, 416::numeric, 'Artist work hours: shift minus break; ended contract and freelancer left out');
select is((studio_hour_cost() ->> 'per_hour')::numeric, 779::numeric, 'One studio hour = Rs 779');
select is((studio_hour_cost() ->> 'artist_part')::numeric, 276::numeric, 'Artist part Rs 276');
select is((studio_hour_cost() ->> 'studio_part')::numeric, 503::numeric, 'Studio part Rs 503 (office + non-artist pay)');

-- Part-timer: own shift 5 h (4 h work) x 5 days = 86.7 h more.
select lives_ok($$ select save_team_member('{"name":"Part","pay_type":"fixed","salary":20000,"artist":true,"shift_hours":5,"days":5}') $$, 'part-timer');
select is((studio_hour_cost() ->> 'hours')::numeric, 502.7::numeric, 'Part-timer adds own hours');

-- Remove
select lives_ok(format($$ select delete_expense('%s') $$, (select v from t where k = 'rent')), 'Owner removes a cost');

-- Others cannot read
select pg_temp.sign_in('d1');
select is((select count(*)::int from team_costs) + (select count(*)::int from studio_expenses), 0, 'Salesperson cannot read costs or salaries');

select * from finish();
rollback;
