-- Orders: accept, advance proof, Accountant check, project start, who sees which chat lines.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(38);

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
  ('00000000-0000-0000-0000-0000000000c1', 'client@test.local', '{"full_name":"Test Client"}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('00000000-0000-0000-0000-0000000000b1', 'pm');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1'),
  ('10000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'accountant'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'pm'),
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

-- A lead with a sent quote at normal prices (USD 124).
select pg_temp.sign_in('c1');
insert into t values ('lead', create_brief('Dragon starting soon', 'Dragon wakes in a temple and flies out', array['rigged_character', 'animated_emotes', 'stream_overlay'],
  12, 1, 1, '{}', null, '{}', 150, null)::text);
insert into t values ('lines', '[{"service":"rigged_character","qty":12},{"service":"animated_emotes","qty":3},{"service":"stream_overlay","qty":1}]');
select pg_temp.sign_in('d1');
insert into t values ('q', save_quote((select v::uuid from t where k = 'lead'), (select v::jsonb from t where k = 'lines'),
  null, false, current_date + 90, 2, null, null)::text);
select is(submit_quote((select v::uuid from t where k = 'q')), 'sent', 'quote at normal prices goes straight to the client');
select lives_ok($$ select send_lead_message((select v::uuid from t where k = 'lead'), 'Sales line before the start') $$, 'Salesperson writes in the sales chat');

-- Accept
select throws_ok($$ select accept_quote((select v::uuid from t where k = 'q')) $$, 'P0002', 'quote_not_found', 'Salesperson cannot accept for the client');
select pg_temp.sign_in('c1');
insert into t values ('order', accept_quote((select v::uuid from t where k = 'q'))::text);
select is((order_status((select v::uuid from t where k = 'lead')) ->> 'advance_amount')::numeric, 62::numeric, 'advance is 50% of USD 124');
select is(order_status((select v::uuid from t where k = 'lead')) ->> 'status', 'awaiting_advance', 'order waits for the advance');
select is(client_quote((select v::uuid from t where k = 'lead')) ->> 'status', 'accepted', 'client still sees the accepted quote');
select throws_ok($$ select accept_quote((select v::uuid from t where k = 'q')) $$, '55000', 'quote_not_open', 'a quote is accepted once');

-- Advance proof
select throws_ok($$ select submit_advance((select v::uuid from t where k = 'order'), '20000000-0000-0000-0000-000000000001', 'TID-1001', 'someone-else/proof.png') $$,
  '22023', 'invalid_file', 'the file must sit in the order''s folder');
insert into t values ('pay1', submit_advance((select v::uuid from t where k = 'order'), '20000000-0000-0000-0000-000000000001', 'TID-1001', (select v from t where k = 'order') || '/proof.png')::text);
select is(order_status((select v::uuid from t where k = 'lead')) ->> 'status', 'checking', 'order is being checked');
select throws_ok($$ select decide_advance((select v::uuid from t where k = 'pay1'), true, null) $$, '42501', 'not_allowed', 'client cannot confirm their own payment');

-- Accountant: not received, then received
select pg_temp.sign_in('f1');
select is(jsonb_array_length(payments_list('submitted')), 1, 'Accountant sees one payment to check');
select throws_ok($$ select decide_advance((select v::uuid from t where k = 'pay1'), false, null) $$, '22023', 'note_needed', 'not received needs a note');
select lives_ok($$ select decide_advance((select v::uuid from t where k = 'pay1'), false, 'Only USD 30 arrived') $$, 'Accountant says not received');
select is_empty($$ select * from leads $$, 'Accountant does not read leads');

select pg_temp.sign_in('c1');
select is(order_status((select v::uuid from t where k = 'lead')) #>> '{payment,note}', 'Only USD 30 arrived', 'client sees the Accountant''s note');
insert into t values ('pay2', submit_advance((select v::uuid from t where k = 'order'), '20000000-0000-0000-0000-000000000001', 'TID-1002', null)::text);

select pg_temp.sign_in('d1');
select throws_ok($$ select decide_advance((select v::uuid from t where k = 'pay2'), true, null) $$, '42501', 'not_allowed', 'Salesperson cannot confirm a payment');

select pg_temp.sign_in('f1');
select lives_ok($$ select decide_advance((select v::uuid from t where k = 'pay2'), true, null) $$, 'Accountant confirms the advance');

-- The project started by itself; the only PM joined.
select pg_temp.sign_in('a1');
select is((select stage from leads where id = (select v::uuid from t where k = 'lead')), 'won', 'lead is won');
select is((select status from orders where id = (select v::uuid from t where k = 'order')), 'started', 'project started');
select is((select pm_id from orders where id = (select v::uuid from t where k = 'order')), '00000000-0000-0000-0000-0000000000b1'::uuid, 'the only PM got it');
select isnt_empty($$ select * from lead_messages where kind = 'pm_joined' and body = 'Usman' $$, 'chat says the PM joined');

-- Chat after the start
select pg_temp.sign_in('b1');
select lives_ok($$ select send_lead_message((select v::uuid from t where k = 'lead'), 'Hi, I am your PM') $$, 'PM writes in the project chat');
select is_empty($$ select * from lead_messages where phase = 'sales' $$, 'PM sees no sales messages');
select isnt_empty($$ select * from lead_messages where body = 'Hi, I am your PM' $$, 'PM sees project messages');
select is_empty($$ select * from orders $$, 'PM cannot read orders (money)');
select is_empty($$ select * from quotes $$, 'PM cannot read quotes');
select ok(position('price' in project_scope((select v::uuid from t where k = 'lead'))::text) = 0
  and position('total' in project_scope((select v::uuid from t where k = 'lead'))::text) = 0,
  'project scope has no prices');
select is(project_scope((select v::uuid from t where k = 'lead')) ->> 'overview', 'Dragon wakes in a temple and flies out', 'PM reads the confirmed brief');

select pg_temp.sign_in('d1');
select is_empty($$ select * from lead_messages where lead_id = (select v::uuid from t where k = 'lead') $$, 'Salesperson has left the chat');
select throws_ok($$ select send_lead_message((select v::uuid from t where k = 'lead'), 'still here?') $$, 'P0002', 'lead_not_found', 'Salesperson cannot write any more');

select pg_temp.sign_in('c1');
select is((select count(*)::int from lead_messages where body in ('Sales line before the start', 'Hi, I am your PM')), 2, 'client sees the whole chat');

-- With two PMs the Owner picks
reset role;
insert into public.user_roles (user_id, role_key) values ('00000000-0000-0000-0000-0000000000b2', 'pm');
update public.orders set pm_id = null where id = (select v::uuid from t where k = 'order');
set local role authenticated;
select pg_temp.sign_in('a1');
select throws_ok($$ select assign_pm((select v::uuid from t where k = 'order'), '00000000-0000-0000-0000-0000000000f1') $$, '22023', 'not_a_pm', 'only a PM can get a project');
select lives_ok($$ select assign_pm((select v::uuid from t where k = 'order'), '00000000-0000-0000-0000-0000000000b2') $$, 'Owner gives it to the second PM');
select lives_ok($$ select assign_pm((select v::uuid from t where k = 'order'), '00000000-0000-0000-0000-0000000000b1') $$, 'Owner changes the PM');
select throws_ok($$ select assign_pm((select v::uuid from t where k = 'order'), '00000000-0000-0000-0000-0000000000b1') $$, '55000', 'pm_already_set', 'same PM again is refused');
select lives_ok($$ select assign_pm((select v::uuid from t where k = 'order'), (select auth.uid())) $$, 'Owner takes the project himself');
select is((select pm_id from public.orders where id = (select v::uuid from t where k = 'order')), (select auth.uid()), 'Owner leads it');
select pg_temp.sign_in('d1');
select throws_ok($$ select assign_pm((select v::uuid from t where k = 'order'), '00000000-0000-0000-0000-0000000000b1') $$, '42501', 'not_allowed', 'Salesperson cannot change the PM');

select * from finish();
rollback;
