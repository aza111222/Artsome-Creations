-- Lead actions: follow up and mark lost. Run with: npm run db:test (rolled back).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(10);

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


-- A lead for sales1 (d1)
set local role authenticated;
select pg_temp.sign_in('c1');
create temp table made (id uuid);
grant all on made to authenticated;
insert into made select create_brief('Wolf pack', 'Overlay', array['gif'], null, 2, null, '{}', null, '{}', null, null);
reset role;
update leads set assigned_to = '00000000-0000-0000-0000-0000000000d1' where id = (select id from made);

-- Client cannot act
set local role authenticated;
select pg_temp.sign_in('c1');
select throws_ok($$ select save_follow_up((select id from made), current_date, 'x') $$, '42501', 'not_allowed', 'client cannot set a follow up');
select throws_ok($$ select mark_lead_lost((select id from made), 'x') $$, '42501', 'not_allowed', 'client cannot mark lost');
reset role;

-- The other Salesperson cannot touch it
set local role authenticated;
select pg_temp.sign_in('d2');
select throws_ok($$ select save_follow_up((select id from made), current_date, 'x') $$, 'P0002', 'lead_not_found', 'other Salesperson cannot reach this lead');
reset role;

-- The assigned Salesperson can
set local role authenticated;
select pg_temp.sign_in('d1');
select lives_ok($$ select save_follow_up((select id from made), current_date + 2, 'Ask about voice over') $$, 'Salesperson sets a follow up');
select results_eq($$ select next_step from leads where id = (select id from made) $$, $$ values ('Ask about voice over') $$, 'note saved');
select throws_ok($$ select save_follow_up((select id from made), null, 'a note without a date') $$, '22023', 'invalid_follow_up', 'a note needs a date');
select throws_ok($$ select save_follow_up((select id from made), current_date, repeat('x', 121)) $$, '22023', 'invalid_follow_up', 'note is limited to 120 characters');
select lives_ok($$ select mark_lead_lost((select id from made), 'Budget too low') $$, 'Salesperson marks lost');
select results_eq($$ select stage || ':' || coalesce(next_step, '-') from leads where id = (select id from made) $$, $$ values ('lost:-') $$, 'stage is lost and follow up cleared');
select throws_ok($$ select mark_lead_lost((select id from made), 'again') $$, '55000', 'lead_closed', 'a closed lead cannot be changed again');
reset role;

select * from finish();
rollback;
