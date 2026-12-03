-- Lead chat and brief: send, add to brief, send to client, confirm. Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

-- A real Salesperson may already exist on this computer; ignore them inside this transaction.
delete from public.user_roles where role_key = 'salesperson';

-- Test people: one client, two Salespeople, an artist.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'client@test.local', '{"full_name":"Test Client"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'sales1@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000d2', 'sales2@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'artist@test.local', '{}');
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000d2', 'salesperson'),
  ('00000000-0000-0000-0000-0000000000b1', 'artist');
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1');
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'client'),
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d1', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d2', 'salesperson'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'artist');

create function pg_temp.sign_in(who text) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || who,
    'role', 'authenticated',
    'session_id', '10000000-0000-0000-0000-0000000000' || who
  )::text, true)
$$;


insert into leads (id, client_id, contact_name, source, assigned_to)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'Test Client', 'chat', '00000000-0000-0000-0000-0000000000d1');
create temp table m (id bigint);
grant all on m to authenticated;

set local role authenticated;
select pg_temp.sign_in('c1');
insert into m select send_lead_message('20000000-0000-0000-0000-000000000001', 'Wolf overlay, 3 emotes');
reset role;
select isnt((select respond_by from leads), null, 'a client message starts the reply clock');

set local role authenticated;
select pg_temp.sign_in('d2');
select throws_ok($$ select send_lead_message('20000000-0000-0000-0000-000000000001', 'hi') $$, 'P0002', 'lead_not_found', 'another Salesperson cannot write');
select results_eq($$ select count(*)::int from lead_messages $$, $$ values (0) $$, 'another Salesperson cannot read the chat');
reset role;

set local role authenticated;
select pg_temp.sign_in('d1');
select lives_ok($$ select send_lead_message('20000000-0000-0000-0000-000000000001', 'Hello') $$, 'Salesperson replies');
select lives_ok($$ select add_to_brief((select id from m)) $$, 'Salesperson adds a line to the brief');
select throws_ok($$ select send_brief_to_client('20000000-0000-0000-0000-000000000001') $$, '22023', 'brief_incomplete', 'an empty brief cannot be sent');
select lives_ok($$ select save_brief('20000000-0000-0000-0000-000000000001', 'Wolf pack', 'Overlay', array['stream_overlay'], null, 3, null, null, 150) $$, 'Salesperson fills the brief');
select lives_ok($$ select send_brief_to_client('20000000-0000-0000-0000-000000000001') $$, 'Salesperson sends it');
select throws_ok($$ select add_to_brief((select id from m)) $$, '55000', 'brief_locked', 'a sent brief is locked');
reset role;
select results_eq($$ select stage from leads $$, $$ values ('contacted') $$, 'first staff reply moves the lead to contacted');

set local role authenticated;
select pg_temp.sign_in('c1');
select results_eq($$ select count(*)::int from lead_brief_items $$, $$ values (1) $$, 'client sees the brief once sent');
select throws_ok($$ select respond_to_brief('20000000-0000-0000-0000-000000000001', false, '') $$, '22023', 'invalid_note', 'asking for changes needs a note');
select lives_ok($$ select respond_to_brief('20000000-0000-0000-0000-000000000001', true, null) $$, 'client confirms');
reset role;
select results_eq($$ select stage from leads $$, $$ values ('interested') $$, 'confirming moves the lead to interested');

select * from finish();
rollback;
