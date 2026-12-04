-- Payments v2: methods, TID, PM by load, invoice, Accountant tabs, working hours.
-- (setup copied from 07) Orders: accept, advance proof, Accountant check, project start, who sees which chat lines.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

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
  ('00000000-0000-0000-0000-0000000000c2', 'client2@test.local', '{"full_name":"Second Client"}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('00000000-0000-0000-0000-0000000000b1', 'pm'),
  ('00000000-0000-0000-0000-0000000000b2', 'pm');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'pm'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'client'),
  ('10000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'client');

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


-- Owner manages methods
select pg_temp.sign_in('a1');
select throws_ok($$ select save_payment_method(null, 'bank', 'Meezan Bank', 'Artsome', 'PK36 bad!', 'PKR', true, null, true) $$, '22023', 'invalid_iban', 'a bank needs an IBAN');
select lives_ok($$ select save_payment_method(null, 'bank', 'Meezan Bank', 'Artsome Creations', 'pk36 mezn 0000 0011 2345 6702', 'PKR', true, null, true) $$, 'Owner adds a PKR bank');
select is((select account_number from payment_methods where provider = 'Meezan Bank'), 'PK36MEZN0000001123456702', 'IBAN is stored without spaces');
select lives_ok($$ select save_work_hours(10, 19, 63) $$, 'Owner sets working hours');
select pg_temp.sign_in('d1');
select throws_ok($$ select save_payment_method(null, 'wallet', 'JazzCash', 'x', '03001234567', 'PKR', false, null, true) $$, '42501', 'not_allowed', 'only the Owner adds methods');

-- Two orders, two clients
create function pg_temp.order_for(who text, name text) returns uuid language plpgsql as $f$
declare l uuid; q uuid;
begin
  perform pg_temp.sign_in(who);
  l := create_brief(name, 'Overview', array['stream_overlay'], null, null, 1, '{}', null, '{}', 100, null);
  perform pg_temp.sign_in('d1');
  q := save_quote(l, '[{"service":"stream_overlay","qty":1}]', null, false, current_date + 90, 2, null, null);
  perform submit_quote(q);
  perform pg_temp.sign_in(who);
  return accept_quote(q);
end $f$;
insert into t values ('o1', pg_temp.order_for('c1', 'First')::text);
insert into t values ('o2', pg_temp.order_for('c2', 'Second')::text);

select pg_temp.sign_in('c1');
select is(jsonb_array_length(order_status((select lead_id from orders where id = (select v::uuid from t where k = 'o1'))) -> 'methods'), 1,
  'a USD order offers only the USD method');
select throws_ok($$ select submit_advance((select v::uuid from t where k = 'o1'), (select id from payment_methods where provider = 'Meezan Bank'), 'T1', null) $$,
  '22023', 'invalid_method', 'a PKR method cannot pay a USD order');
select throws_ok($$ select submit_advance((select v::uuid from t where k = 'o1'), '20000000-0000-0000-0000-000000000001', '  ', null) $$,
  '22023', 'invalid_tid', 'a TID is needed');
insert into t values ('p1', submit_advance((select v::uuid from t where k = 'o1'), '20000000-0000-0000-0000-000000000001', 'abc 123', null)::text);
select is((select tid from order_payments where id = (select v::uuid from t where k = 'p1')), 'ABC123', 'TID is cleaned');
select lives_ok($$ select attach_proof((select v::uuid from t where k = 'p1'), (select v from t where k = 'o1') || '/later.png') $$, 'screenshot can be added later');

select pg_temp.sign_in('c2');
select throws_ok($$ select submit_advance((select v::uuid from t where k = 'o2'), '20000000-0000-0000-0000-000000000001', 'ABC123', null) $$,
  '23505', 'tid_used', 'the same TID cannot pay another order');
insert into t values ('p2', submit_advance((select v::uuid from t where k = 'o2'), '20000000-0000-0000-0000-000000000001', 'XYZ789', null)::text);

-- Accountant tabs, then both received: each PM gets one (fewest running first)
select pg_temp.sign_in('f1');
select is(jsonb_array_length(payments_list('submitted')), 2, 'two payments to check');
select is(payments_list('submitted') -> 0 ->> 'method', 'Payoneer', 'list shows the method');
select lives_ok($$ select decide_advance((select v::uuid from t where k = 'p1'), true, null) $$, 'first received');
select lives_ok($$ select decide_advance((select v::uuid from t where k = 'p2'), true, null) $$, 'second received');
select is(jsonb_array_length(payments_list('received')), 2, 'received tab has both');
select is((select count(distinct pm_id)::int from orders where id in ((select v::uuid from t where k = 'o1'), (select v::uuid from t where k = 'o2'))), 2,
  'the two projects went to two different PMs');

-- Invoice
select pg_temp.sign_in('c1');
select ok((order_status((select lead_id from orders where id = (select v::uuid from t where k = 'o1'))) #>> '{invoice,no}') like 'INV-%', 'invoice has a number');
select is((order_status((select lead_id from orders where id = (select v::uuid from t where k = 'o1'))) #>> '{invoice,balance}')::numeric, 20::numeric,
  'balance is the rest after the advance');

select * from finish();
rollback;
