-- Rates page: only the Owner changes rates; minimums stay hidden. Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

-- Start from the default switches, whatever this computer has saved.
update public.studio_settings set enabled = (key = 'sales_lead_sees_min');

-- Test people: owner, admin, Sale Lead, Salesperson, client.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'lead@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin'),
  ('00000000-0000-0000-0000-0000000000e1', 'sales_lead'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'admin'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'sales_lead'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'client');

create function pg_temp.sign_in(who text) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || who,
    'role', 'authenticated',
    'session_id', '10000000-0000-0000-0000-0000000000' || who
  )::text, true)
$$;

set local role authenticated;

-- Who can read the minimums
select pg_temp.sign_in('c1');
select is_empty($$ select * from service_rate_floors $$, 'client cannot read minimums');
select pg_temp.sign_in('d1');
select is_empty($$ select * from service_rate_floors $$, 'Salesperson cannot read minimums');
select pg_temp.sign_in('e1');
select isnt_empty($$ select * from service_rate_floors $$, 'Sale Lead can read minimums');

-- Who can change rates
select throws_ok($$ select save_service_rates('[{"key":"gif","low":10,"high":20,"min":5}]') $$,
  '42501', 'not_allowed', 'Sale Lead cannot change rates');
select pg_temp.sign_in('a2');
select throws_ok($$ select save_service_rates('[{"key":"gif","low":10,"high":20,"min":5}]') $$,
  '42501', 'not_allowed', 'admin cannot change rates');

select pg_temp.sign_in('a1');
select lives_ok($$ select save_service_rates('[{"key":"gif","low":10,"high":20,"min":8.5},{"key":"static_emotes","low":5,"high":9,"min":4}]') $$,
  'owner saves rates');
select results_eq(
  $$ select r.price_low::text || '-' || r.price_high::text || '-' || f.price_min::text
     from service_rates r join service_rate_floors f using (service_key) where service_key = 'gif' $$,
  $$ values ('10.00-20.00-8.50') $$, 'rate and minimum saved');

-- Bad numbers are refused, and nothing is half saved
select throws_ok($$ select save_service_rates('[{"key":"gif","low":10,"high":20,"min":11}]') $$,
  '22023', 'invalid_rate', 'minimum cannot be above the low rate');
select throws_ok($$ select save_service_rates('[{"key":"gif","low":30,"high":20,"min":1}]') $$,
  '22023', 'invalid_rate', 'low cannot be above high');
select throws_ok($$ select save_service_rates('[{"key":"gif","low":1,"high":2,"min":1},{"key":"nope","low":1,"high":2,"min":1}]') $$,
  'P0002', 'service_not_found', 'unknown service is refused');
select results_eq($$ select price_low from service_rates where service_key = 'gif' $$,
  $$ values (10.00::numeric(10, 2)) $$, 'a refused save changes nothing');
select throws_ok($$ select save_service_rates('{"key":"gif"}') $$,
  '22023', 'invalid_rate', 'a list is required');

-- Who else sees the minimums is the Owner's choice
select pg_temp.sign_in('a2');
select is_empty($$ select * from service_rate_floors $$, 'admin cannot read minimums by default');
select is_empty($$ select * from studio_settings $$, 'admin cannot read studio settings');
select throws_ok($$ select save_studio_setting('admin_sees_min', true) $$, '42501', 'not_allowed', 'admin cannot change settings');
select pg_temp.sign_in('a1');
select lives_ok($$ select save_studio_setting('sales_lead_sees_min', false) $$, 'owner switches Sale Lead off');
select lives_ok($$ select save_studio_setting('admin_sees_min', true) $$, 'owner switches admin on');
select throws_ok($$ select save_studio_setting('nope', true) $$, 'P0002', 'setting_not_found', 'unknown setting is refused');
select pg_temp.sign_in('e1');
select is_empty($$ select * from service_rate_floors $$, 'Sale Lead loses access when switched off');
select pg_temp.sign_in('a2');
select isnt_empty($$ select * from service_rate_floors $$, 'admin gets access when switched on');

reset role;
select * from finish();
rollback;
