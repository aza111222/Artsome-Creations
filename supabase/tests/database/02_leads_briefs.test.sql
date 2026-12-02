-- Run with: npm run db:test. Everything happens in one transaction and is rolled back.
-- These checks were also run once on the online project inside a rolled back block (2 Dec 2026).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(19);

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

-- Visitors who are not signed in
set local role anon;
select throws_ok($$ select * from leads $$, '42501', null, 'anon cannot read leads');
select throws_ok($$ select create_brief('A', 'B', array['gif'], null, null, null, '{}', null, '{}', null, null) $$,
  '42501', null, 'anon cannot send a brief');
reset role;

-- Client sends two briefs
set local role authenticated;
select pg_temp.sign_in('c1');
create temp table made (n int, id uuid);
grant all on made to authenticated;
insert into made select 1, create_brief('Wolf pack', 'Overlay and emotes', array['stream_overlay', 'animated_emotes'],
  12, 3, 1, array['webm'], null, array['https://youtu.be/x'], 150, '+92 300 0000000');
insert into made select 2, create_brief('Second job', 'A GIF', array['gif'], null, 2, null, '{}', null, '{}', null, null);

select results_eq($$ select count(*)::int from leads $$, $$ values (2) $$, 'client sees their two leads');
select results_eq($$ select count(*)::int from service_rates $$, $$ values (0) $$, 'client cannot read prices');
select results_eq($$ select count(*)::int from lead_events $$, $$ values (0) $$, 'client cannot read lead history');
select results_eq(
  $$ select estimate_low::int, estimate_high::int from lead_briefs b join made m on m.id = b.lead_id where m.n = 1 $$,
  $$ values (156, 345) $$, 'estimate follows the sample rates');
select results_eq(
  $$ select status from lead_briefs b join made m on m.id = b.lead_id where m.n = 1 $$,
  $$ values ('confirmed') $$, 'a brief the client wrote is already confirmed');
select throws_ok($$ select create_brief('Second job', 'A GIF', array['gif'], null, 2, null, '{}', null, '{}', null, null) $$,
  '23505', 'duplicate_brief', 'the same brief twice in a row is refused');
select throws_ok($$ select create_brief('Bad', 'x', array['nope'], null, null, null, '{}', null, '{}', null, null) $$,
  '22023', 'invalid_services', 'an unknown service is refused');
select throws_ok($$ select create_brief('Bad', 'x', array['gif'], null, null, null, '{}', null, array['javascript:alert(1)'], null, null) $$,
  '22023', 'invalid_link', 'only web links are accepted');
select throws_ok($$ select create_brief('  ', 'x', array['gif'], null, null, null, '{}', null, '{}', null, null) $$,
  '22023', 'invalid_brief', 'a project name is required');
select throws_ok($$ update leads set stage = 'won' $$, '42501', null, 'client cannot change a lead directly');
reset role;

select results_eq(
  $$ select count(distinct assigned_to)::int from leads where assigned_to is not null $$,
  $$ values (2) $$, 'two leads go to two different Salespeople (fewest open leads first)');

-- Salesperson sees only their own lead
set local role authenticated;
select pg_temp.sign_in('d1');
select results_eq($$ select count(*)::int from leads $$, $$ values (1) $$, 'Salesperson sees only their lead');
select results_eq($$ select count(*)::int from lead_briefs $$, $$ values (1) $$, 'Salesperson sees only their brief');
select results_eq($$ select count(*)::int from service_rates $$, $$ values (8) $$, 'Salesperson can read prices');
select throws_ok($$ select create_brief('Nope', 'x', array['gif'], null, null, null, '{}', null, '{}', null, null) $$,
  '42501', 'not_allowed', 'only a client can send a brief');
select throws_ok($$ update leads set stage = 'won' $$, '42501', null, 'Salesperson cannot change a lead directly');
reset role;

-- Artist sees no leads at all
set local role authenticated;
select pg_temp.sign_in('b1');
select results_eq($$ select count(*)::int from leads $$, $$ values (0) $$, 'Artist sees no leads');
reset role;

select * from finish();
rollback;
