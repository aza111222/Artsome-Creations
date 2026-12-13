-- Fix: the Pricing settings save failed online with "UPDATE requires a WHERE clause" (the API role blocks an UPDATE without WHERE).
-- Same function as before; the revision % copy to every service now has a WHERE (only rows that differ). No data change.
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
  update public.service_production_hours set revision_buffer_pct = v_revision
  where revision_buffer_pct is distinct from v_revision;
end
$$;
