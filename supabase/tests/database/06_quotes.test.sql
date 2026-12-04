-- Quotes: minimum, discount approval, max discount, early deadline, what the client sees.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(24);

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

set local role authenticated;

-- The client sends a brief; it goes to sales1 (the only Salesperson).
select pg_temp.sign_in('c1');
insert into t values ('lead', create_brief('Wolf Stream Package', 'Overlay and emotes', array['rigged_character', 'animated_emotes', 'stream_overlay'],
  12, 1, 1, '{}', null, '{}', 110, null)::text);

-- Lines used below: 12 s rigged, 3 emotes, 1 overlay = USD 124 at default prices.
insert into t values ('lines', '[{"service":"rigged_character","qty":12},{"service":"animated_emotes","qty":3},{"service":"stream_overlay","qty":1}]');
insert into t values ('far', (current_date + 90)::text);

-- Who may quote
select pg_temp.sign_in('d2');
select throws_ok($$ select save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  null, false, (select v::date from t where k = 'far'), 2, null, null) $$,
  '42501', 'not_allowed', 'another Salesperson cannot quote this lead');

select pg_temp.sign_in('d1');
select is((preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'), null, false, null) ->> 'default_total')::numeric,
  124::numeric, 'default total is worked out from the rates');
select ok(position('"min"' in preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'), null, false, null)::text) = 0,
  'preview never shows minimum prices');
select is(preview_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'), null, false, current_date) ->> 'early',
  'true', 'a deadline today is earlier than the earliest date');

-- Discount needs a reason; below the minimum cannot be sent
select throws_ok($$ select save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  110, false, (select v::date from t where k = 'far'), 2, null, null) $$,
  '22023', 'discount_reason_needed', 'a discount needs a reason');
insert into t values ('q1', save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  90, false, (select v::date from t where k = 'far'), 2, null, 'client_budget')::text);
select throws_ok($$ select submit_quote((select v::uuid from t where k = 'q1')) $$,
  '22023', 'below_minimum', 'a total below the minimum is refused');

-- A normal discount goes to the Sale Lead
select lives_ok($$ select save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  110, false, (select v::date from t where k = 'far'), 2, 'Includes 2 free revisions.', 'client_budget') $$,
  'Salesperson saves the quote at USD 110');
select is(submit_quote((select v::uuid from t where k = 'q1')), 'needs_approval', 'discount waits for the Sale Lead');
select throws_ok($$ select save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  110, false, (select v::date from t where k = 'far'), 2, null, 'client_budget') $$,
  '55000', 'quote_locked', 'a waiting quote cannot be edited');
select throws_ok($$ select decide_quote((select v::uuid from t where k = 'q1'), true, null, null, null) $$,
  '42501', 'not_allowed', 'Salesperson cannot approve');

select pg_temp.sign_in('c1');
select is_empty($$ select * from quotes $$, 'client cannot read the quote table');
select is(client_quote((select v::uuid from t where k = 'lead')), null::jsonb, 'client sees nothing before it is sent');

select pg_temp.sign_in('e1');
select throws_ok($$ select decide_quote((select v::uuid from t where k = 'q1'), false, null, null, null) $$,
  '22023', 'note_needed', 'saying no needs a note');
select lives_ok($$ select decide_quote((select v::uuid from t where k = 'q1'), true, null, null, null) $$, 'Sale Lead approves');
select is((select status from quotes where id = (select v::uuid from t where k = 'q1')), 'sent', 'approved quote is sent');
select isnt_empty($$ select * from lead_messages where kind = 'quote_sent' $$, 'a quote card is in the chat');

select pg_temp.sign_in('c1');
select is((client_quote((select v::uuid from t where k = 'lead')) ->> 'total')::numeric, 110::numeric, 'client sees the total');
select is((client_quote((select v::uuid from t where k = 'lead')) ->> 'discount')::numeric, 14::numeric, 'client sees the discount');
select ok(position('client_budget' in client_quote((select v::uuid from t where k = 'lead'))::text) = 0,
  'client does not see the discount reason');

-- Above the max discount only the Owner can approve
select pg_temp.sign_in('d1');
insert into t values ('q2', save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  100, false, (select v::date from t where k = 'far'), 2, null, 'big_order')::text);
select is(submit_quote((select v::uuid from t where k = 'q2')), 'needs_approval', 'USD 100 (19% off) waits for approval');
select pg_temp.sign_in('e1');
select throws_ok($$ select decide_quote((select v::uuid from t where k = 'q2'), true, null, null, null) $$,
  '42501', 'owner_must_approve', 'Sale Lead cannot approve above the max discount');
select pg_temp.sign_in('a1');
select lives_ok($$ select decide_quote((select v::uuid from t where k = 'q2'), true, null, null, null) $$, 'Owner approves it');
select is((select status from quotes where id = (select v::uuid from t where k = 'q1')), 'superseded', 'the older quote is replaced');

-- Settings
select pg_temp.sign_in('d1');
select throws_ok($$ select set_busy_until(current_date + 5) $$, '42501', 'not_allowed', 'Salesperson cannot set busy until');

select * from finish();
rollback;
