-- Studio-wide profit numbers on the Services page strip.
--  * target_profit_pct   : the profit the studio aims for, as a share of the price (suggested prices use it)
--  * revision_buffer_pct : extra time for revisions, the same for every service (was typed per service)
-- Additive only: the live build keeps working (it still reads revision_buffer_pct per service).

alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'nonprod_leave_hours', 'nonprod_equipment_hours', 'nonprod_idle_hours', 'nonprod_meeting_hours',
  'target_profit_pct', 'lowest_profit_pct', 'revision_buffer_pct'));

insert into public.studio_numbers (key, value) values
  ('target_profit_pct', 35), ('lowest_profit_pct', 15), ('revision_buffer_pct', 10)
on conflict (key) do nothing;

-- Owner saves the three numbers. The revision % is copied to every service so old code and quotes keep one rule.
create or replace function app_private.save_profit_settings(p jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_target numeric;
  v_lowest numeric;
  v_revision numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_target := (p ->> 'target')::numeric;
    v_lowest := (p ->> 'lowest')::numeric;
    v_revision := (p ->> 'revision')::numeric;
  exception when others then raise exception 'invalid_profit_settings' using errcode = '22023';
  end;
  if v_target is null or v_lowest is null or v_revision is null
     or v_target < 1 or v_target > 80 or v_lowest < 0 or v_lowest > v_target
     or v_revision < 0 or v_revision > 100
     or round(v_target, 2) <> v_target or round(v_lowest, 2) <> v_lowest or round(v_revision, 2) <> v_revision then
    raise exception 'invalid_profit_settings' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('target_profit_pct', v_target, now(), (select auth.uid())),
    ('lowest_profit_pct', v_lowest, now(), (select auth.uid())),
    ('revision_buffer_pct', v_revision, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
  update public.service_production_hours set revision_buffer_pct = v_revision;
end
$$;

create or replace function public.save_profit_settings(p jsonb) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_profit_settings(p) $$;

revoke all on function app_private.save_profit_settings(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_profit_settings(jsonb) to authenticated;
revoke all on function public.save_profit_settings(jsonb) from public, anon;
grant execute on function public.save_profit_settings(jsonb) to authenticated;
