-- Shifts: the studio's open time is the shifts added together; a person's hours come from their shift.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(17);

delete from public.studio_expenses;
delete from public.team_costs;
delete from public.studio_shifts;
update public.studio_costs set value = 280 where key = 'usd_rate';

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson');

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
select throws_ok($$ select save_shift_rule('{"name":"Din","start":9,"hours":9,"break":1,"days":63}') $$,
  '42501', 'not_allowed', 'Salesperson cannot add a shift');

select pg_temp.sign_in('a1');

-- Two shifts: Din Mon-Sat 9-18 (54 h), Raat Mon-Fri 21-06 (45 h) = 99 h a week.
insert into t select 'din', save_shift_rule('{"name":"Din","start":9,"hours":9,"break":1,"days":63}')::text;
insert into t select 'raat', save_shift_rule('{"name":"Raat","start":21,"hours":9,"break":1,"days":31}')::text;
select is((select count(*)::int from public.studio_shifts), 2, 'Two shifts saved');
select is(app_private.office_days_week(), 6, 'Union of the shifts: 6 open days');
select is(app_private.office_minutes_week(), 5940, '99 open hours a week (54 + 45)');
select is((studio_hour_cost() ->> 'office_hours')::numeric, 429::numeric, '429 open hours a month');
select is(jsonb_array_length(studio_hour_cost() -> 'windows'), 2, 'Clients see both windows');

-- An overlapping shift does not count twice.
insert into t select 'copy', save_shift_rule('{"name":"Din 2","start":9,"hours":9,"break":1,"days":63}')::text;
select is(app_private.office_minutes_week(), 5940, 'Overlapping shift counts once');
select lives_ok(format($$ select delete_shift_rule('%s') $$, (select v from t where k = 'copy')), 'Free shift removed');

-- Team: Ali on Raat (9 h - 1 h break x 5 days), Sara Flexible 8 h x 5 days, Usman PM on Din.
insert into t select 'ali', save_team_member(format('{"name":"Ali","pay_type":"fixed","salary":60000,"artist":true,"shift_id":"%s"}', (select v from t where k = 'raat')))::text;
insert into t select 'sara', save_team_member('{"name":"Sara","pay_type":"fixed","salary":55000,"artist":true,"work_hours":8,"days":5}')::text;
insert into t select 'pm', save_team_member(format('{"name":"Usman","pay_type":"fixed","salary":70000,"artist":false,"shift_id":"%s"}', (select v from t where k = 'din')))::text;
select is((studio_hour_cost() ->> 'hours')::numeric, 346.7::numeric, 'Artist hours a month: (40 + 40) x 52 / 12');
select is((studio_hour_cost() ->> 'artist_pay')::numeric, 115000::numeric, 'Artists pay');
select is((studio_hour_cost() ->> 'total')::numeric, 185000::numeric, 'Total: pay only (no costs yet)');

-- Own deal: 7 h with no break on Raat.
select lives_ok(format($ select save_team_member('{"name":"Sara","pay_type":"fixed","salary":55000,"artist":true,"shift_id":"%s","work_hours":7,"work_break":0}') $,
  (select v from t where k = 'raat')), 'Own hours with no break');
select is((studio_hour_cost() ->> 'hours')::numeric, 325.0::numeric, '7 x 5 + 8 x 5 = 75 h a week');

-- Rules that protect the numbers
select throws_ok($$ select save_team_member('{"name":"X","pay_type":"fixed","salary":50000,"artist":true}') $$,
  '22023', 'invalid_member', 'Flexible needs hours a day');
select throws_ok(format($$ select save_team_member('{"name":"Y","pay_type":"fixed","salary":50000,"artist":true,"shift_id":"%s","work_hours":5,"work_break":5}') $$,
  (select v from t where k = 'din')), '22023', 'invalid_member', 'Break cannot eat the whole day');
select throws_ok(format($$ select delete_shift_rule('%s') $$, (select v from t where k = 'raat')),
  '22023', 'shift_in_use', 'A shift with people on it stays');
select throws_ok($$ select save_shift_rule('{"name":"W","start":9.3,"hours":8,"break":1,"days":63}') $$,
  '22023', 'invalid_shift', 'Start must be a whole or half hour');

select * from finish();
rollback;
