-- Two price lists: PKR for Pakistan, USD for the rest; region guess, lock, changes.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(36);

delete from public.user_roles where role_key in ('salesperson', 'pm');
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
delete from public.payment_methods;
insert into public.payment_methods (id, kind, provider, account_title, account_number, currency)
values ('20000000-0000-0000-0000-000000000001', 'payoneer', 'Payoneer', 'Artsome Creations', 'pay@artsome.test', 'USD');

-- Owner, Salesperson, Accountant, two PMs (the second gets the role later), client.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000f1', 'accounts@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'pm1@test.local', '{"full_name":"Usman"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'pm2@test.local', '{"full_name":"Areeba"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client@test.local', '{"full_name":"Test Client"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'client2@test.local', '{"full_name":"Second Client"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'lead@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('00000000-0000-0000-0000-0000000000b1', 'pm'),
  ('00000000-0000-0000-0000-0000000000b2', 'pm'),
  ('00000000-0000-0000-0000-0000000000e1', 'sales_lead');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'pm'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'client'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'client'),
  ('10000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'sales_lead');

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



-- Region guess (internal function: checked as the database owner)
reset role;
select is(app_private.region_guess('{"country":"PK","tz":"Asia/Karachi"}', null), '{"check": false, "currency": "PKR"}'::jsonb, 'all signals Pakistan: PKR');
select is(app_private.region_guess('{"country":"PK","tz":"America/New_York"}', null), '{"check": true, "currency": "USD"}'::jsonb, 'mixed signals: USD and check');
select is(app_private.region_guess('{"country":"PK","tz":"Asia/Karachi","datacenter":true}', null), '{"check": true, "currency": "USD"}'::jsonb, 'data-center network: USD and check');
select is(app_private.region_guess('{"country":"US","tz":"America/Chicago"}', '+1 555 0100'), '{"check": false, "currency": "USD"}'::jsonb, 'abroad: USD');
select is(app_private.region_guess('{"tz":"Asia/Karachi"}', '0300 1234567'), '{"check": true, "currency": "PKR"}'::jsonb, 'no network country: PKR with check');
select is(app_private.region_guess('{"country":"GB","tz":"Europe/London"}', '+92 300 1234567'), '{"check": true, "currency": "USD"}'::jsonb, 'Pakistani phone abroad: USD and check');

set local role authenticated;

-- Owner sets the PKR list
select pg_temp.sign_in('a1');
select throws_ok($$ select save_service_rates('[{"key":"stream_overlay","low":40,"high":90,"min":32,"low_pkr":6000}]') $$, '22023', 'invalid_rate', 'PKR prices are all three or none');
select lives_ok($$ select save_service_rates('[{"key":"stream_overlay","low":40,"high":90,"min":32,"low_pkr":6000,"high_pkr":12000,"min_pkr":5000},{"key":"gif","low":15,"high":30,"min":12}]') $$, 'Owner saves a PKR price');
select is((select price_low_pkr from service_rates where service_key = 'stream_overlay'), 6000::numeric(12,2), 'PKR price stored');

-- Client in Pakistan
select pg_temp.sign_in('c1');
select is(brief_setup('{"country":"PK","tz":"Asia/Karachi"}', null) ->> 'currency', 'PKR', 'brief form opens in PKR');
select ok(brief_setup('{"country":"PK","tz":"Asia/Karachi"}', null) -> 'missing' ? 'gif', 'a service without a PKR price is hidden');
select throws_ok($$ select create_brief('X', 'Y', array['gif'], null, 1, 1, '{}', null, '{}', null, null, '{"country":"PK","tz":"Asia/Karachi"}') $$,
  '22023', 'invalid_services', 'PKR brief cannot pick a service without a PKR price');
insert into t values ('lead', create_brief('Overlay', 'Wolf overlay', array['stream_overlay'], null, 1, 1, '{}', null, '{}', 15000, null,
  '{"country":"PK","tz":"Asia/Karachi","network":"PTCL"}')::text);
select is((select currency from leads where id = (select v::uuid from t where k = 'lead')), 'PKR', 'lead is PKR');
select is((select estimate_low from lead_briefs where lead_id = (select v::uuid from t where k = 'lead')), 6000::numeric, 'estimate in rupees');

-- Salesperson quotes in PKR
select pg_temp.sign_in('d1');
insert into t values ('q', save_quote((select v::uuid from t where k = 'lead'), '[{"service":"stream_overlay","qty":1}]', null, false, current_date + 90, 2, null, null)::text);
select is((select currency || ' ' || final_total from quotes where id = (select v::uuid from t where k = 'q')), 'PKR 6000.00', 'quote uses the PKR price');
select lives_ok($$ select save_quote((select v::uuid from t where k = 'lead'), '[{"service":"stream_overlay","qty":1,"price":4000}]', null, false, current_date + 90, 2, null, 'client_budget') $$, 'draft below the PKR minimum saves');
select throws_ok($$ select submit_quote((select v::uuid from t where k = 'q')) $$, '22023', 'below_minimum', 'PKR minimum is checked on send');
select save_quote((select v::uuid from t where k = 'lead'), '[{"service":"stream_overlay","qty":1}]', null, false, current_date + 90, 2, null, null);
select is(submit_quote((select v::uuid from t where k = 'q')), 'sent', 'quote sent');
select throws_ok($$ select set_lead_currency((select v::uuid from t where k = 'lead'), 'USD', 'Client is in Dubai') $$, '42501', 'not_allowed', 'Salesperson cannot change the region');

select pg_temp.sign_in('c1');
select is(client_quote((select v::uuid from t where k = 'lead')) ->> 'currency', 'PKR', 'client sees a PKR quote');
-- The first quote locked the region: a VPN later does not change it.
select is(brief_setup('{"country":"US","tz":"America/New_York"}', null) ->> 'currency', 'PKR', 'locked region wins over new signals');

-- The Salesperson asks for USD (client lives abroad); the Sale Lead first declines, then approves a new ask
select pg_temp.sign_in('d1');
select throws_ok($$ select request_lead_currency((select v::uuid from t where k = 'lead'), 'USD', '') $$, '22023', 'reason_needed', 'asking needs a reason');
select lives_ok($$ select request_lead_currency((select v::uuid from t where k = 'lead'), 'USD', 'Client lives in Dubai') $$, 'Salesperson asks');
select pg_temp.sign_in('e1');
select throws_ok($$ select decide_region_request((select v::uuid from t where k = 'lead'), false, null) $$, '22023', 'note_needed', 'declining needs a note');
select lives_ok($$ select decide_region_request((select v::uuid from t where k = 'lead'), false, 'Check again with the client') $$, 'Sale Lead declines');
select pg_temp.sign_in('d1');
select is((select region_decision_note from leads where id = (select v::uuid from t where k = 'lead')), 'Check again with the client', 'Salesperson sees why');
select request_lead_currency((select v::uuid from t where k = 'lead'), 'USD', 'Client confirmed: lives in Dubai');
select pg_temp.sign_in('e1');
select lives_ok($$ select decide_region_request((select v::uuid from t where k = 'lead'), true, null) $$, 'Sale Lead approves');
select is((select currency || coalesce(region_request, '-') from leads where id = (select v::uuid from t where k = 'lead')), 'USD-', 'lead moved to USD, request cleared');
select is((select status from quotes where id = (select v::uuid from t where k = 'q')), 'superseded', 'the PKR quote is no longer open');
select is((select estimate_low from lead_briefs where lead_id = (select v::uuid from t where k = 'lead')), 40::numeric, 'estimate now in USD');

-- Second client: PKR order, then the Accountant marks it as paid from abroad
select pg_temp.sign_in('c2');
insert into t values ('lead2', create_brief('Second', 'Overlay', array['stream_overlay'], null, 1, 1, '{}', null, '{}', null, null,
  '{"country":"PK","tz":"Asia/Karachi"}')::text);
select pg_temp.sign_in('d1');
insert into t values ('q2', save_quote((select v::uuid from t where k = 'lead2'), '[{"service":"stream_overlay","qty":1}]', null, false, current_date + 90, 2, null, null)::text);
select submit_quote((select v::uuid from t where k = 'q2'));
select pg_temp.sign_in('c2');
insert into t values ('o2', accept_quote((select v::uuid from t where k = 'q2'))::text);
select is(order_status((select v::uuid from t where k = 'lead2')) ->> 'currency', 'PKR', 'order is PKR');
reset role;
insert into public.payment_methods (id, kind, provider, account_title, account_number, currency)
values ('20000000-0000-0000-0000-000000000002', 'wallet', 'JazzCash', 'Artsome', '03001234567', 'PKR');
set local role authenticated;
insert into t values ('p2', submit_advance((select v::uuid from t where k = 'o2'), '20000000-0000-0000-0000-000000000002', 'JC-1', null, '{"country":"AE","network":"du"}')::text);
select pg_temp.sign_in('d1');
select throws_ok($$ select mark_paid_abroad((select v::uuid from t where k = 'p2')) $$, '42501', 'not_allowed', 'Salesperson cannot mark a payment');
select pg_temp.sign_in('f1');
select lives_ok($$ select mark_paid_abroad((select v::uuid from t where k = 'p2')) $$, 'Accountant marks it as paid from abroad');
select ok((payments_list('submitted') -> 0 ->> 'from_abroad')::boolean, 'list shows the mark');
select is(payments_list('submitted') -> 0 ->> 'net_country', 'AE', 'list shows the network the payment came from');
reset role;
select is((select currency from client_regions where client_id = '00000000-0000-0000-0000-0000000000c2'), 'USD', 'the client moves to USD');

select * from finish();
rollback;
