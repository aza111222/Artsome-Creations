-- Phone and address are private: only the person, Owner, Admin and HR (active role) can read them.
-- Writes go through save_profile_details, which checks who is asking.

create table public.profile_details (
  user_id uuid primary key references public.profiles (id) on delete restrict,
  phone text check (phone is null or phone ~ '^[0-9 +()-]{5,25}$'),
  address text check (address is null or char_length(address) <= 200),
  city text check (city is null or char_length(city) <= 80),
  country text check (country is null or char_length(country) <= 80),
  updated_at timestamptz not null default now()
);

revoke all on public.profile_details from anon, authenticated;
grant select on public.profile_details to authenticated;
alter table public.profile_details enable row level security;

create policy profile_details_read on public.profile_details for select to authenticated
using (
  (user_id = (select auth.uid()) and (select app_private.is_enabled()))
  or (select app_private.active_role()) in ('owner', 'admin', 'hr')
);

-- Empty text means "not added".
create function app_private.save_profile_details(
  p_user uuid, p_name text, p_phone text, p_address text, p_city text, p_country text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  actor_role text := app_private.active_role();
begin
  if not app_private.is_enabled() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_user is distinct from (select auth.uid()) and coalesce(actor_role in ('owner', 'admin'), false) is not true then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80 then
    raise exception 'name_required' using errcode = '23514';
  end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is not null and btrim(p_phone) !~ '^[0-9 +()-]{5,25}$' then
    raise exception 'phone_invalid' using errcode = '23514';
  end if;

  update public.profiles set display_name = btrim(p_name) where id = p_user;
  insert into public.profile_details (user_id, phone, address, city, country)
  values (p_user, nullif(btrim(p_phone), ''), nullif(left(btrim(p_address), 200), ''),
          nullif(left(btrim(p_city), 80), ''), nullif(left(btrim(p_country), 80), ''))
  on conflict (user_id) do update
    set phone = excluded.phone, address = excluded.address, city = excluded.city,
        country = excluded.country, updated_at = now();

  insert into public.audit_events (actor_id, actor_role, action, target_user_id)
  values ((select auth.uid()), actor_role, 'user.details_changed', p_user);
end
$$;

create function public.save_profile_details(
  p_user uuid, p_name text, p_phone text, p_address text, p_city text, p_country text)
returns void
language sql set search_path = ''
as $$ select app_private.save_profile_details(p_user, p_name, p_phone, p_address, p_city, p_country) $$;

revoke all on function app_private.save_profile_details(uuid, text, text, text, text, text),
  public.save_profile_details(uuid, text, text, text, text, text) from public, anon;
grant execute on function app_private.save_profile_details(uuid, text, text, text, text, text),
  public.save_profile_details(uuid, text, text, text, text, text) to authenticated;
