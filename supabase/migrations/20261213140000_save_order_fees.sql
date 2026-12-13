-- Owner changes the once-per-order fee (price + minimum) of existing services, from the Services list.
--  * "Set all to target" brings the order fee down together with the price.
--  * "Update USD prices" now also fills the USD order fee from the PKR one.
-- Only fees that already exist are changed (a service without a fee never gets one here).
-- p: [{ "key": "rigged_character", "pkr": {"price": 20460, "min": 20460} | null, "usd": {"price": 191, "min": 164} | null }, ...]
-- Additive: a new function, no table or data change. Every UPDATE has a WHERE (the API role refuses one without).

create or replace function app_private.save_order_fees(p jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  item jsonb;
  k text;
  v_price numeric;
  v_min numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) = 0 or jsonb_array_length(p) > 100 then
    raise exception 'invalid_order_fee' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p) loop
    k := item ->> 'key';
    if k is null or not exists (select 1 from public.service_types where key = k and deleted_at is null) then
      raise exception 'service_not_found' using errcode = 'P0002';
    end if;

    if jsonb_typeof(item -> 'usd') = 'object' then
      begin
        v_price := (item -> 'usd' ->> 'price')::numeric;
        v_min := (item -> 'usd' ->> 'min')::numeric;
      exception when others then raise exception 'invalid_order_fee' using errcode = '22023';
      end;
      if v_price is null or v_min is null or v_min < 0 or v_min > v_price or v_price > 100000
         or round(v_price, 2) <> v_price or round(v_min, 2) <> v_min then
        raise exception 'invalid_order_fee' using errcode = '22023';
      end if;
      update public.service_rates set price_order = v_price, updated_at = now(), updated_by = me
      where service_key = k and price_order is not null;
      if found then
        update public.service_rate_floors set price_min_order = v_min where service_key = k;
      end if;
    end if;

    if jsonb_typeof(item -> 'pkr') = 'object' then
      begin
        v_price := (item -> 'pkr' ->> 'price')::numeric;
        v_min := (item -> 'pkr' ->> 'min')::numeric;
      exception when others then raise exception 'invalid_order_fee' using errcode = '22023';
      end;
      if v_price is null or v_min is null or v_min < 0 or v_min > v_price or v_price > 10000000
         or round(v_price, 2) <> v_price or round(v_min, 2) <> v_min then
        raise exception 'invalid_order_fee' using errcode = '22023';
      end if;
      update public.service_rates set price_order_pkr = v_price, updated_at = now(), updated_by = me
      where service_key = k and price_order_pkr is not null;
      if found then
        update public.service_rate_floors set price_min_order_pkr = v_min where service_key = k;
      end if;
    end if;
  end loop;
end
$$;

create or replace function public.save_order_fees(p jsonb) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_order_fees(p) $$;

revoke all on function app_private.save_order_fees(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_order_fees(jsonb) to authenticated;
revoke all on function public.save_order_fees(jsonb) from public, anon;
grant execute on function public.save_order_fees(jsonb) to authenticated;
