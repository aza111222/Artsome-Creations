-- Service work steps: ordered tasks per service, RLS visibility, and per-unit hour calculation.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'pm1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client1@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'pm'),
  ('00000000-0000-0000-0000-0000000000c1', 'client');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'pm'),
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

-- Owner saves a service with work steps: 4h per order, 2h per character, 1h every 5 seconds (= 0.2h/unit), 0.5h per unit
select pg_temp.sign_in('a1');
select is(
  save_service('{
    "key": "rigged_character",
    "name": "Rigged character animation",
    "unit": "second",
    "hours": 99,
    "usd": {"price": 25, "min": 18},
    "work_steps": [
      {"name": "Rigging", "hours": 4, "per": "order"},
      {"name": "Character design", "hours": 2, "per": "character"},
      {"name": "Animation", "hours": 1, "per": "every_n", "every_n": 5},
      {"name": "Polish", "hours": 0.5, "per": "unit"}
    ]
  }'::jsonb),
  'rigged_character',
  'Owner saves work steps on a service'
);

select is(
  (select count(*)::int from public.service_work_steps where service_key = 'rigged_character'),
  4,
  'All 4 work steps are stored'
);

select is(
  (select hours_per_unit from public.service_production_hours where service_key = 'rigged_character'),
  0.70::numeric,
  'Per-unit hours computed from unit (0.5) + every_n (1/5 = 0.2), excluding order/character steps'
);

-- Validation checks
select throws_ok(
  $$ select save_service('{"key":"rigged_character","name":"Rigged character animation","unit":"second","hours":1,"usd":{"price":25,"min":18},"work_steps":[{"name":" ","hours":1,"per":"order"}]}'::jsonb) $$,
  '22023', 'invalid_work_step', 'Blank step name is rejected'
);

select throws_ok(
  $$ select save_service('{"key":"rigged_character","name":"Rigged character animation","unit":"second","hours":1,"usd":{"price":25,"min":18},"work_steps":[{"name":"Anim","hours":1,"per":"every_n"}]}'::jsonb) $$,
  '22023', 'invalid_work_step', 'every_n step without every_n integer is rejected'
);

select throws_ok(
  $$ select save_service('{"key":"rigged_character","name":"Rigged character animation","unit":"second","hours":1,"usd":{"price":25,"min":18},"work_steps":[{"name":"Anim","hours":0,"per":"unit"}]}'::jsonb) $$,
  '22023', 'invalid_work_step', 'Zero hours step is rejected'
);

-- Visibility: PM can read, client cannot
select pg_temp.sign_in('d1');
select is(
  (select count(*)::int from public.service_work_steps where service_key = 'rigged_character'),
  4,
  'PM can read service work steps'
);

select pg_temp.sign_in('c1');
select is(
  (select count(*)::int from public.service_work_steps where service_key = 'rigged_character'),
  0,
  'Client cannot read service work steps'
);

-- Clearing work_steps falls back to manual hours
select pg_temp.sign_in('a1');
select is(
  (select hours_per_unit from (
    select save_service('{"key":"rigged_character","name":"Rigged character animation","unit":"second","hours":3.5,"usd":{"price":25,"min":18},"work_steps":[]}'::jsonb) as k
  ) s join public.service_production_hours h on h.service_key = s.k),
  3.50::numeric,
  'Clearing work_steps uses manual hours_per_unit'
);

select * from finish();
rollback;
