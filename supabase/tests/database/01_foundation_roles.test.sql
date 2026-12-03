-- Run with: npm run db:test. Everything happens in one transaction and is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(52);

-- A real owner may already exist on this computer; ignore it inside this transaction.
delete from public.user_roles where role_key = 'owner';

-- Test people: owner, admin, two clients and an artist.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner@test.local', '{"full_name":"Owner Test"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000c1', 'client1@test.local', '{"role":"owner","roles":["owner"]}'),
  ('00000000-0000-0000-0000-0000000000c2', 'client2@test.local', '{}'),
  ('00000000-0000-0000-0000-0000000000b1', 'artist@test.local', '{}');

insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1'),
  ('10000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1');

-- Signs in as a test person for the following statements.
create function pg_temp.sign_in(who text, session text default null) returns void
language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || who,
    'role', 'authenticated',
    'session_id', '10000000-0000-0000-0000-0000000000' || coalesce(session, who)
  )::text, true)
$$;

-- New accounts
select is((select display_name from profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Owner Test', 'profile takes the sign-up name');
select is((select display_name from profiles where id = '00000000-0000-0000-0000-0000000000a2'),
  'admin', 'profile falls back to the email name');
select results_eq(
  $$ select role_key from user_roles where user_id = '00000000-0000-0000-0000-0000000000c1' $$,
  $$ values ('client') $$,
  'sign-up data cannot choose a role');

-- First owner
select lives_ok($$ select app_private.bootstrap_owner('OWNER@test.local') $$, 'first owner can be created');
select throws_ok($$ select app_private.bootstrap_owner('admin@test.local') $$,
  'P0001', 'owner_already_exists', 'only one bootstrap');

-- Visitors who are not signed in
set local role anon;
select throws_ok($$ select * from profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select set_active_role('owner') $$, '42501', null, 'anon cannot pick a role');
select throws_ok($$ select * from admin_list_users() $$, '42501', null, 'anon cannot list users');
reset role;

-- Client
set local role authenticated;
select pg_temp.sign_in('c1');
select results_eq($$ select count(*)::int from profiles $$, $$ values (1) $$, 'client sees only their profile');
select results_eq($$ select count(*)::int from user_roles $$, $$ values (1) $$, 'client sees only their roles');
select is_empty($$ select * from audit_events $$, 'client sees no audit log');
select throws_ok($$ select set_active_role('owner') $$, '42501', 'role_not_assigned', 'forged role is refused');
select is(set_active_role('client'), 1, 'client can use the client role');
select throws_ok($$ insert into user_roles (user_id, role_key) values (auth.uid(), 'owner') $$,
  '42501', null, 'roles cannot be inserted directly');
select throws_ok($$ update session_roles set role_key = 'owner' $$,
  '42501', null, 'active role cannot be edited directly');
select throws_ok($$ update profiles set status = 'active' $$,
  '42501', null, 'status cannot be edited directly');
select lives_ok($$ update profiles set display_name = 'Client One' $$, 'own name can be changed');
select throws_ok($$ select admin_set_user_roles(auth.uid(), array['owner']) $$,
  '42501', 'not_allowed', 'client cannot manage roles');
select throws_ok($$ select * from admin_list_users() $$,
  '42501', 'not_allowed', 'client cannot list users');
select throws_ok($$ select app_private.bootstrap_owner('client1@test.local') $$,
  '42501', null, 'bootstrap is closed to the app');

-- Owner gives the second person the admin role and the artist two roles.
select pg_temp.sign_in('a1');
select is_empty($$ select * from audit_events $$, 'owner rights need the owner role to be active');
select is(set_active_role('owner'), 1, 'owner switches to owner');
select results_eq(
  $$ select email, roles from admin_list_users() where id = '00000000-0000-0000-0000-0000000000a1' $$,
  $$ values ('owner@test.local', array['client','owner']) $$,
  'owner sees emails and roles');
select results_eq($$ select count(*)::int from profiles where id::text like '00000000-0000-0000-0000-0000000000%' $$,
  $$ values (5) $$, 'owner sees all test profiles');
select lives_ok($$ select admin_set_user_roles('00000000-0000-0000-0000-0000000000a2', array['admin']) $$,
  'owner can make an admin');
select lives_ok($$ select admin_set_user_roles('00000000-0000-0000-0000-0000000000b1', array['artist','pm']) $$,
  'owner can give two roles');
select throws_ok($$ select admin_set_user_roles(auth.uid(), array['client']) $$,
  '23514', 'last_owner', 'last owner keeps the owner role');
select throws_ok($$ select admin_set_user_status(auth.uid(), 'disabled') $$,
  '23514', 'last_owner', 'last owner cannot be disabled');

-- Admin limits
select pg_temp.sign_in('a2');
select is(set_active_role('admin'), 1, 'admin switches to admin');
select isnt_empty($$ select * from admin_list_users() $$, 'admin can list users');
select throws_ok($$ select admin_set_user_roles(auth.uid(), array['admin','owner']) $$,
  '42501', 'owner_role_needs_owner', 'admin cannot take the owner role');
select throws_ok($$ select admin_set_user_roles('00000000-0000-0000-0000-0000000000a1', array['client']) $$,
  '42501', 'owner_role_needs_owner', 'admin cannot remove an owner');
select throws_ok($$ select admin_set_user_status('00000000-0000-0000-0000-0000000000a1', 'disabled') $$,
  '42501', 'owner_account_needs_owner', 'admin cannot disable an owner');

-- Role switch and removal
select pg_temp.sign_in('b1');
select is(set_active_role('pm'), 1, 'artist can use an assigned role');
select is(set_active_role('artist'), 2, 'switching raises the revision');
select pg_temp.sign_in('a2');
select lives_ok($$ select admin_set_user_roles('00000000-0000-0000-0000-0000000000b1', array['pm']) $$,
  'admin can change staff roles');
select pg_temp.sign_in('b1');
select is(app_private.active_role(), null, 'removed role stops working at once');

-- A session id that belongs to someone else, or was signed out, gives no access.
select pg_temp.sign_in('c1', 'a1');
select is(app_private.active_role(), null, 'another person''s session gives no role');
select pg_temp.sign_in('c2');
select throws_ok($$ select set_active_role('client') $$,
  '42501', 'account_unavailable', 'a signed-out session cannot act');

-- Profile details (phone and address are private)
select pg_temp.sign_in('c1');
select lives_ok($$ select save_profile_details('00000000-0000-0000-0000-0000000000c1', 'Client One', '+92 300 1234567', 'Gulshan', 'Karachi', 'Pakistan') $$,
  'person saves own details');
select is((select phone from profile_details), '+92 300 1234567', 'person reads own phone');
select throws_ok($$ select save_profile_details('00000000-0000-0000-0000-0000000000b1', 'Hacked', null, null, null, null) $$,
  '42501', 'not_allowed', 'client cannot change someone else');
select throws_ok($$ select save_profile_details('00000000-0000-0000-0000-0000000000c1', 'Client One', 'abc', null, null, null) $$,
  '23514', 'phone_invalid', 'bad phone is refused');
select pg_temp.sign_in('b1');
select is_empty($$ select * from profile_details $$, 'artist cannot read other phones');
select pg_temp.sign_in('a2');
select lives_ok($$ select admin_set_user_roles('00000000-0000-0000-0000-0000000000b1', array['artist','pm','hr']) $$,
  'admin gives HR role');
select lives_ok($$ select save_profile_details('00000000-0000-0000-0000-0000000000c1', 'Client Uno', null, 'Gulshan', 'Karachi', 'Pakistan') $$,
  'admin edits details');
select pg_temp.sign_in('b1');
select lives_ok($$ select set_active_role('hr') $$, 'artist switches to HR');
select is((select count(*)::int from profile_details where user_id = '00000000-0000-0000-0000-0000000000c1'), 1, 'HR can read phone and address');

-- Disabled account
select pg_temp.sign_in('a2');
select lives_ok($$ select admin_set_user_status('00000000-0000-0000-0000-0000000000c1', 'disabled') $$,
  'admin can disable a client');
select pg_temp.sign_in('c1');
select throws_ok($$ select * from admin_list_users() $$, '42501', 'not_allowed', 'disabled account cannot list users');
select is_empty($$ select * from user_roles $$, 'disabled account loses access');
select throws_ok($$ select set_active_role('client') $$,
  '42501', 'account_unavailable', 'disabled account cannot pick a role');

select * from finish();
rollback;
