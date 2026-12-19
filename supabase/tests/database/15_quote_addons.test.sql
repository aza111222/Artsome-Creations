-- Quote add-ons: the service's own add-on price (not an hours formula), minimum and discount checks, who may read add-ons.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

-- Known starting numbers, whatever this computer has saved.
delete from public.user_roles where role_key = 'salesperson';
update public.service_rates set price_low = v.lo
from (values ('rigged_character', 4), ('animated_emotes', 12), ('stream_overlay', 40)) as v(k, lo)
where service_key = v.k;
update public.service_rate_floors set price_min = v.mn
from (values ('rigged_character', 3.2), ('animated_emotes', 9.6), ('stream_overlay', 32)) as v(k, mn)
where service_key = v.k;
update public.studio_numbers set value = v.val
from (values ('rush_fee_pct', 30), ('quote_valid_days', 3), ('advance_pct', 50), ('max_discount_pct', 15),
             ('team_hours_per_day', 16)) as v(k, val)
where key = v.k;
update public.studio_capacity set busy_until = null;

-- Test people: owner, Sale Lead, two Salespersons, client.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000e1', 'lead@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d2', 'sales2@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client@test.local', '{"full_name":"Test Client"}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000e1', 'sales_lead'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000d2', 'salesperson');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'sales_lead'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'client');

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

insert into public.service_tasks (id, name, part, basis, hours, sort) values
  ('20000000-0000-0000-0000-0000000000a1', 'Rough', 'character', 'item', 1, 900),
  ('20000000-0000-0000-0000-0000000000a2', 'Inking', 'character', 'item', 1, 901);
insert into public.studio_addons (id, name, steps, price, min_price, price_pkr, min_price_pkr, sort) values
  ('20000000-0000-0000-0000-000000000001', 'Extra emote', array['20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a2']::uuid[], 10, 8, 2800, 2200, 1),
  ('20000000-0000-0000-0000-000000000002', 'USD only add-on', '{}', 5, 4, null, null, 2);
set local role authenticated;

-- The client sends a brief; it goes to sales1 (the only Salesperson).
select pg_temp.sign_in('c1');
insert into t values ('lead', create_brief('Wolf Stream Package', 'Overlay and emotes', array['rigged_character', 'animated_emotes', 'stream_overlay'],
  12, 1, 1, '{}', null, '{}', 110, null)::text);

-- Lines used below: 12 s rigged, 3 emotes, 1 overlay = USD 124 at default prices.
insert into t values ('lines', '[{"service":"rigged_character","qty":12},{"service":"animated_emotes","qty":4},{"service":"stream_overlay","qty":1}]');
insert into t values ('far', (current_date + 90)::text);


insert into t values ('plain', '[{"service":"animated_emotes","qty":4}]');
insert into t values ('with', '[{"service":"animated_emotes","qty":4,"extras":[{"addon_id":"20000000-0000-0000-0000-000000000001","qty":2}]}]');

select pg_temp.sign_in('d1');
-- default price is unchanged without add-ons: 4 x 12 = 48
select is((preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'plain'), null, false, null) ->> 'default_total')::numeric,
  48::numeric, 'no add-on: price unchanged');
-- 2 x USD 10 added on top: 68
select is((preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'with'), null, false, null) ->> 'default_total')::numeric,
  68::numeric, 'add-on adds its own price x qty');
select is(preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'with'), null, false, null) -> 'lines' -> 0 -> 'extras' -> 0 ->> 'name',
  'Extra emote', 'preview names the add-on');
select ok(position('min' in (preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'with'), null, false, null) -> 'lines' -> 0 -> 'extras')::text) = 0,
  'preview shows no minimum for the add-on');
-- Minimum: 4 x 9.6 + 2 x 8 = 54.4, so a total of 50 is below the minimum
select is(preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'with'), 50, false, null) -> 'below_min',
  '["animated_emotes"]'::jsonb, 'minimum counts the add-on minimum');
select is(preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'with'), 60, false, null) -> 'below_min',
  '[]'::jsonb, 'above the minimum is fine');
-- A bad quantity is refused
select throws_ok($$ select preview_quote((select v::uuid from t where k = 'lead'),
  '[{"service":"animated_emotes","qty":4,"extras":[{"addon_id":"20000000-0000-0000-0000-000000000001","qty":0}]}]', null, false, null) $$,
  '22023', 'invalid_lines', 'add-on quantity must be 1 or more');
-- Salesperson lists add-ons with name, price and the step names only
select is(jsonb_array_length(quote_addons()), 2, 'Salesperson lists the add-ons');
select is(quote_addons() -> 0 ->> 'name', 'Extra emote', 'add-on name');
select is(quote_addons() -> 0 -> 'steps' -> 0 ->> 'name', 'Rough', 'add-on shows the steps it covers');
select ok(position('min' in quote_addons()::text) = 0, 'add-on list has no minimum');
select is((select count(*) from public.studio_addons), 0::bigint, 'Salesperson cannot read add-ons directly');
select throws_ok($$ select save_studio_addon('{"name":"X","price":1,"min":1}') $$, '42501', 'not_allowed', 'Salesperson cannot save an add-on');

select * from finish();
rollback;
