-- Studio settings (task 6b-1): the Owner decides who else may see the minimum rates.
-- Only on/off switches for now. Rates stay Owner only to change.

create table public.studio_settings (
  key text primary key check (key in ('sales_lead_sees_min', 'admin_sees_min')),
  enabled boolean not null,
  updated_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null
);

insert into public.studio_settings (key, enabled) values
  ('sales_lead_sees_min', true),
  ('admin_sees_min', false);

revoke all on public.studio_settings from anon, authenticated;
grant select on public.studio_settings to authenticated;
alter table public.studio_settings enable row level security;

create policy studio_settings_read on public.studio_settings for select to authenticated
using ((select app_private.active_role()) = 'owner');

create function app_private.setting_on(p_key text) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select enabled from public.studio_settings where key = p_key), false) $$;

drop policy service_rate_floors_read on public.service_rate_floors;
create policy service_rate_floors_read on public.service_rate_floors for select to authenticated
using (
  case (select app_private.active_role())
    when 'owner' then true
    when 'sales_lead' then (select app_private.setting_on('sales_lead_sees_min'))
    when 'admin' then (select app_private.setting_on('admin_sees_min'))
    else false
  end
);

create function app_private.save_studio_setting(p_key text, p_enabled boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_enabled is null then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update public.studio_settings
  set enabled = p_enabled, updated_at = now(), updated_by = (select auth.uid())
  where key = p_key;
  if not found then
    raise exception 'setting_not_found' using errcode = 'P0002';
  end if;
end
$$;

create function public.save_studio_setting(p_key text, p_enabled boolean) returns void
language sql set search_path = ''
as $$ select app_private.save_studio_setting(p_key, p_enabled) $$;

revoke all on function app_private.setting_on(text), app_private.save_studio_setting(text, boolean)
from public, anon, authenticated;
grant execute on function app_private.setting_on(text), app_private.save_studio_setting(text, boolean)
to authenticated;
revoke all on function public.save_studio_setting(text, boolean) from public, anon;
grant execute on function public.save_studio_setting(text, boolean) to authenticated;
