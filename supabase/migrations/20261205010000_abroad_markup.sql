-- Abroad price = PKR price + this %, at the dollar rate (Owner only). Used to fill the USD list from PKR.
alter table public.studio_costs drop constraint studio_costs_key_check;
alter table public.studio_costs add constraint studio_costs_key_check
  check (key in ('cost_per_hour_pkr', 'usd_rate', 'abroad_markup_pct'));
insert into public.studio_costs (key) values ('abroad_markup_pct') on conflict (key) do nothing;

create function app_private.save_abroad_markup(p_pct numeric) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_pct is not null and (p_pct <= 0 or p_pct > 500 or round(p_pct, 2) <> p_pct) then
    raise exception 'invalid_setting' using errcode = '22023';
  end if;
  update public.studio_costs set value = p_pct, updated_at = now(), updated_by = (select auth.uid())
  where key = 'abroad_markup_pct';
end
$$;

create function public.save_abroad_markup(p_pct numeric) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_abroad_markup(p_pct) $$;

revoke all on function app_private.save_abroad_markup(numeric) from public, anon, authenticated;
grant execute on function app_private.save_abroad_markup(numeric) to authenticated;
revoke all on function public.save_abroad_markup(numeric) from public, anon;
grant execute on function public.save_abroad_markup(numeric) to authenticated;
