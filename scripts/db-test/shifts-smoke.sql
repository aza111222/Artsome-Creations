-- Shifts: quick check that runs anywhere (no pgTAP) and rolls itself back.
-- Works in the Supabase SQL editor too: it makes its own temporary Owner sign-in, then removes everything.
-- Paste the whole file and run it once. Nothing is kept; any failure raises an error.
begin;

-- A temporary Owner sign-in for this transaction only.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'shift-check@test.local', '{}') on conflict do nothing;
insert into public.user_roles (user_id, role_key) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner') on conflict do nothing;
insert into auth.sessions (id, user_id) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1') on conflict do nothing;
insert into public.session_roles (session_id, user_id, role_key) values
  ('10000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'owner') on conflict do nothing;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a1',
  'role', 'authenticated',
  'session_id', '10000000-0000-0000-0000-0000000000a1'
)::text, false);

do $$
declare
  v_din uuid;
  v_raat uuid;
  v_sara uuid;
  v_hours numeric;
  v_total numeric;
begin
  -- Start clean inside this transaction only.
  delete from public.team_costs;
  delete from public.studio_shifts;
  delete from public.studio_expenses;

  -- Two shifts: Din 9-18 Mon-Sat (6 days), Raat 21-06 Mon-Fri (5 days) = 99 open hours a week.
  v_din := public.save_shift_rule('{"name":"Din","start":9,"hours":9,"break":1,"days":63}');
  v_raat := public.save_shift_rule('{"name":"Raat","start":21,"hours":9,"break":1,"days":31}');
  assert (select count(*) from public.studio_shifts) = 2, 'two shifts';
  assert app_private.office_days_week() = 6, 'six open days';
  assert app_private.office_minutes_week() = 5940, '99 open hours a week';
  assert (app_private.studio_hour_cost() ->> 'office_hours')::numeric = 429, '429 open hours a month';

  -- Artist on the night shift: 9 h - 1 h break x 5 days.
  perform public.save_team_member(format('{"name":"Ali","pay_type":"fixed","salary":60000,"artist":true,"shift_id":"%s"}', v_raat)::jsonb);
  -- Flexible artist: 8 h x 5 days.
  v_sara := public.save_team_member('{"name":"Sara","pay_type":"fixed","salary":55000,"artist":true,"work_hours":8,"days":5}');

  -- Now that someone is on it, the shift cannot be removed.
  begin
    perform public.delete_shift_rule(v_raat);
    raise exception 'a shift with people on it was removed';
  exception when sqlstate '22023' then null;
  end;

  v_hours := (app_private.studio_hour_cost() ->> 'hours')::numeric;
  assert v_hours = 346.7, 'artist hours a month: (40 + 40) x 52 / 12 = 346.7, got ' || v_hours;
  v_total := (app_private.studio_hour_cost() ->> 'total')::numeric;
  assert v_total = 115000, 'total = the two salaries, got ' || v_total;

  -- Own hours with no break.
  perform public.save_team_member(format('{"id":"%s","name":"Sara","pay_type":"fixed","salary":55000,"artist":true,"shift_id":"%s","work_hours":7,"work_break":0}', v_sara, v_raat)::jsonb);
  v_hours := (app_private.studio_hour_cost() ->> 'hours')::numeric;
  assert v_hours = 325.0, 'own 7 h x 5 + 8 h x 5 = 75 h a week = 325 h a month, got ' || v_hours;

  raise notice 'Shifts: all checks passed.';
end
$$;

rollback;
