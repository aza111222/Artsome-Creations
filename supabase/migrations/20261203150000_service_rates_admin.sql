-- Rates page (task 6b-1): only the Owner changes service rates.
-- Each service has an estimate range (low to high, per second or each) and a minimum.
-- The minimum is kept in its own table so Salespersons and clients can never read it.
-- Later, a quote line below the minimum is refused by the database.

alter table public.service_rates
  add column updated_at timestamptz,
  add column updated_by uuid references public.profiles (id) on delete set null;

create table public.service_rate_floors (
  service_key text primary key references public.service_types (key),
  price_min numeric(10, 2) not null default 0 check (price_min >= 0)
);

-- Sample minimums (80% of the low rate). The Owner sets the real ones on the Rates page.
insert into public.service_rate_floors (service_key, price_min)
select service_key, round(price_low * 0.8, 2) from public.service_rates;

alter table public.service_rates
  add constraint service_rates_high_limit check (price_high <= 100000);

revoke all on public.service_rate_floors from anon, authenticated;
grant select on public.service_rate_floors to authenticated;
alter table public.service_rate_floors enable row level security;

create policy service_rate_floors_read on public.service_rate_floors for select to authenticated
using ((select app_private.active_role()) in ('sales_lead', 'admin', 'owner'));

-- p_rates: [{"key": "gif", "low": 15, "high": 30, "min": 12}, ...]. All rows save together or none do.
create function app_private.save_service_rates(p_rates jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  item jsonb;
  k text;
  lo numeric;
  hi numeric;
  mn numeric;
begin
  if app_private.active_role() is distinct from 'owner' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rates) is distinct from 'array' or jsonb_array_length(p_rates) = 0 then
    raise exception 'invalid_rate' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_rates) loop
    begin
      k := item ->> 'key';
      lo := (item ->> 'low')::numeric;
      hi := (item ->> 'high')::numeric;
      mn := (item ->> 'min')::numeric;
    exception when others then
      raise exception 'invalid_rate' using errcode = '22023';
    end;
    if k is null or lo is null or hi is null or mn is null
      or mn < 0 or mn > lo or lo > hi or hi > 100000
      or round(lo, 2) <> lo or round(hi, 2) <> hi or round(mn, 2) <> mn then
      raise exception 'invalid_rate' using errcode = '22023';
    end if;
    if not exists (select 1 from public.service_types where key = k) then
      raise exception 'service_not_found' using errcode = 'P0002';
    end if;

    insert into public.service_rates (service_key, price_low, price_high, updated_at, updated_by)
    values (k, lo, hi, now(), me)
    on conflict (service_key) do update
      set price_low = excluded.price_low, price_high = excluded.price_high,
          updated_at = excluded.updated_at, updated_by = excluded.updated_by;
    insert into public.service_rate_floors (service_key, price_min)
    values (k, mn)
    on conflict (service_key) do update set price_min = excluded.price_min;
  end loop;
end
$$;

create function public.save_service_rates(p_rates jsonb) returns void
language sql set search_path = ''
as $$ select app_private.save_service_rates(p_rates) $$;

revoke all on function app_private.save_service_rates(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_service_rates(jsonb) to authenticated;
revoke all on function public.save_service_rates(jsonb) from public, anon;
grant execute on function public.save_service_rates(jsonb) to authenticated;
