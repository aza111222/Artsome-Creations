-- Services the Owner adds, hides and deletes; package steps; studio cost.
-- Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(41);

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




-- Owner adds a service
select pg_temp.sign_in('d1');
select throws_ok($$ select save_service('{"name":"Reel editing","unit":"each","usd":{"price":25,"min":20}}') $$, '42501', 'not_allowed', 'Salesperson cannot add a service');
select pg_temp.sign_in('a1');
select is(save_service('{"name":"Reel editing","name_ur":"Reel editing","hint":"Short videos","unit":"each","hours":1.5,
  "usd":{"price":25,"min":20},"pkr":{"price":2500,"min":2000},"steps":[{"qty":10,"pct":10},{"qty":30,"pct":20}]}'), 'reel_editing', 'Owner adds a service');
select throws_ok($$ select save_service('{"name":"Stickers","unit":"each","usd":{"price":10,"min":8},"steps":[{"qty":5,"pct":30}]}') $$,
  '22023', 'step_below_min', 'a package step cannot go below the minimum');
select throws_ok($$ select save_service('{"name":"reel editing","unit":"each","usd":{"price":10,"min":8}}') $$, '23505', 'service_name_taken', 'names are unique');
select throws_ok($$ select save_service('{"name":"Stickers","unit":"each","usd":{"price":10,"min":8},"pkr":{"price":900}}') $$, '22023', 'invalid_rate', 'PKR is both boxes or none');
select throws_ok($$ select save_service('{"name":"Stickers","unit":"day","usd":{"price":10,"min":8}}') $$, '22023', 'invalid_service', 'unknown unit');
select is((select price_high from service_rates where service_key = 'reel_editing'), 25::numeric(10,2), 'To is saved equal to the price');
select is((select count(*)::int from service_package_steps where service_key = 'reel_editing'), 2, 'two package steps');
select is((select hours_per_unit from service_production_hours where service_key = 'reel_editing'), 1.5::numeric(8,2), 'work hours saved');
select lives_ok($$ select save_service('{"key":"reel_editing","name":"Reel editing","hint":"Short videos for social","unit":"each","hours":1.5,
  "usd":{"price":25,"min":20},"pkr":{"price":2500,"min":2000},"steps":[{"qty":10,"pct":10},{"qty":30,"pct":20}]}') $$, 'Owner edits it');
select is((select hint_en from service_types where key = 'reel_editing'), 'Short videos for social', 'edit keeps the key');

reset role;
select is(app_private.package_pct('reel_editing', 9), 0::numeric, 'no step below 10');
select is(app_private.package_pct('reel_editing', 10), 10::numeric, '10+ step');
select is(app_private.package_pct('reel_editing', 45), 20::numeric, '30+ step');
set local role authenticated;

-- Client orders 10 reels: the estimate already has the package
select pg_temp.sign_in('c1');
insert into t values ('lead', create_brief('Reels', 'Ten reels', array['reel_editing'], null, 10, 1, '{}', null, '{}', null, null,
  '{"country":"US","tz":"America/New_York"}')::text);
select is((select estimate_low from lead_briefs where lead_id = (select v::uuid from t where k = 'lead')), 225::numeric, 'estimate uses the package step');

-- Salesperson quotes 10: package applies without approval
select pg_temp.sign_in('d1');
select is(preview_quote((select v::uuid from t where k = 'lead'), '[{"service":"reel_editing","qty":10}]', null, false, null) ->> 'package_saving', '25.00', 'preview shows the package saving');
insert into t values ('q', save_quote((select v::uuid from t where k = 'lead'), '[{"service":"reel_editing","qty":10}]', null, false, current_date + 90, 2, null, null)::text);
select is((select final_total || ' ' || discount_amount from quotes where id = (select v::uuid from t where k = 'q')), '225.00 0.00', 'package is not a discount');
select is(submit_quote((select v::uuid from t where k = 'q')), 'sent', 'sent without approval');
select pg_temp.sign_in('c1');
select is((select (x ->> 'regular_total') || ' ' || (x ->> 'package_saving') || ' ' || (x ->> 'discount')
           from (select client_quote((select v::uuid from t where k = 'lead')) as x) s), '250.00 25.00 0.00', 'client sees the package saving');

-- Delete is refused while an open lead uses the service; hide works
select pg_temp.sign_in('a1');
select is(service_usage('reel_editing') ->> 'leads', '1', 'one open lead uses it');
select throws_ok($$ select delete_service('reel_editing') $$, '55000', 'service_in_use', 'cannot delete a service in use');
select lives_ok($$ select set_service_active('reel_editing', false) $$, 'Owner hides it');
select pg_temp.sign_in('c1');
select throws_ok($$ select create_brief('More', 'More reels', array['reel_editing'], null, 2, 1, '{}', null, '{}', null, null, '{"country":"US"}') $$,
  '22023', 'invalid_services', 'hidden service cannot be picked');

-- An unused service is deleted
select pg_temp.sign_in('a1');
select is(save_service('{"name":"Printed stickers","unit":"each","usd":{"price":4,"min":3}}'), 'printed_stickers', 'second service');
select lives_ok($$ select delete_service('printed_stickers') $$, 'unused service is deleted');
select ok((select deleted_at is not null and not is_active from service_types where key = 'printed_stickers'), 'kept for history, never sold');

-- Per minute: 150 seconds = 3 minutes
select pg_temp.sign_in('a1');
select is(save_service('{"name":"Long video edit","unit":"minute","usd":{"price":50,"min":40}}'), 'long_video_edit', 'per minute service');
reset role;
select is((select low from app_private.estimate_brief(array['long_video_edit'], 150, null, null, 'USD')), 150::numeric, 'per minute estimate rounds up');
set local role authenticated;

-- File types: the Owner sets a list; clients may type one; a Sale Lead adds it to the list
select pg_temp.sign_in('a1');
select lives_ok($$ select save_service('{"key":"long_video_edit","name":"Long video edit","unit":"minute","usd":{"price":50,"min":40},"outputs":["MP4 video"," MOV "]}') $$, 'Owner sets file types');
select is((select outputs from service_types where key = 'long_video_edit'), array['MOV', 'MP4 video'], 'file types saved, trimmed');
select pg_temp.sign_in('c2');
select lives_ok($$ select create_brief('Edit', 'Long edit', array['long_video_edit'], 300, null, null, array['MP4 video', 'ProRes 422'], null, '{}', null, null, '{"country":"US"}') $$, 'client types a file type');
select pg_temp.sign_in('d1');
select throws_ok($$ select add_service_output('long_video_edit', 'ProRes 422') $$, '42501', 'not_allowed', 'Salesperson cannot change the list');
select pg_temp.sign_in('e1');
select lives_ok($$ select add_service_output('long_video_edit', 'ProRes 422') $$, 'Sale Lead adds it to the list');
select lives_ok($$ select add_service_output('long_video_edit', 'prores 422') $$, 'adding again does nothing');
select is(cardinality((select outputs from service_types where key = 'long_video_edit')), 3, 'no repeat');

-- Studio cost: Owner only
select pg_temp.sign_in('a1');
select lives_ok($$ select save_studio_costs(500, 280) $$, 'Owner saves studio cost');
select pg_temp.sign_in('a1');
select lives_ok($$ select save_abroad_markup(20) $$, 'Owner saves the abroad %');
select is((select value from studio_costs where key = 'abroad_markup_pct'), 20::numeric(12,2), 'abroad % saved');
select throws_ok($$ select save_abroad_markup(0) $$, '22023', 'invalid_setting', 'abroad % must be above 0');
select pg_temp.sign_in('d1');
select throws_ok($$ select save_abroad_markup(10) $$, '42501', 'not_allowed', 'Salesperson cannot set the abroad %');
select is((select count(*)::int from studio_costs), 0, 'Salesperson cannot read studio cost');

select * from finish();
rollback;
