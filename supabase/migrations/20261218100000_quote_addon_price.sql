-- Quote add-ons (Aza, 18 Dec): an add-on is a named bundle the Owner sets up once for the whole studio, e.g. "Extra character".
-- It lists the production steps it covers (rough, inking, coloring, shading ...) and has ONE price + minimum (PKR and USD).
-- The Salesperson only picks the add-on and how many; the price is the add-on's own, never an hours formula.
--  * Table studio_addons (Owner/Admin read only: it holds the minimum). Owner saves with save_studio_addon / delete_studio_addon.
--  * A quote line's extras may now be  {addon_id, qty}.  Old  {task_id}  extras still price from hours (old drafts do not change).
--  * The add-on amount is folded into the line's unit price, so the minimum and discount checks count it.
--  * Salespeople list add-ons with quote_addons(): name, price and the NAMES of the steps it covers, never the minimum.

create table public.studio_addons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  name_ur text check (name_ur is null or char_length(btrim(name_ur)) between 1 and 60),
  steps uuid[] not null default '{}' check (cardinality(steps) <= 20),
  price numeric(10, 2) check (price is null or (price > 0 and price <= 100000)),
  min_price numeric(10, 2) check (min_price is null or min_price >= 0),
  price_pkr numeric(12, 2) check (price_pkr is null or (price_pkr > 0 and price_pkr <= 100000000)),
  min_price_pkr numeric(12, 2) check (min_price_pkr is null or min_price_pkr >= 0),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  constraint studio_addons_one_price check (price is not null or price_pkr is not null),
  constraint studio_addons_usd_check check ((price is null) = (min_price is null) and (min_price is null or min_price <= price)),
  constraint studio_addons_pkr_check check ((price_pkr is null) = (min_price_pkr is null) and (min_price_pkr is null or min_price_pkr <= price_pkr))
);
create unique index studio_addons_name_idx on public.studio_addons (lower(name));
revoke all on public.studio_addons from anon, authenticated;
grant select on public.studio_addons to authenticated;
alter table public.studio_addons enable row level security;
create policy studio_addons_read on public.studio_addons for select to authenticated
using ((select app_private.active_role()) in ('owner', 'admin'));

create or replace function app_private.save_studio_addon(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  nm text := btrim(coalesce(p ->> 'name', ''));
  nm_ur text := nullif(btrim(coalesce(p ->> 'name_ur', '')), '');
  v_steps uuid[];
  v_usd numeric; v_usd_min numeric; v_pkr numeric; v_pkr_min numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid_addon' using errcode = '22023'; end if;
  begin
    v_id := nullif(p ->> 'id', '')::uuid;
    v_steps := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(p -> 'steps', '[]'::jsonb)) x), '{}');
    v_usd := nullif(p ->> 'price', '')::numeric; v_usd_min := nullif(p ->> 'min', '')::numeric;
    v_pkr := nullif(p ->> 'price_pkr', '')::numeric; v_pkr_min := nullif(p ->> 'min_pkr', '')::numeric;
  exception when others then raise exception 'invalid_addon' using errcode = '22023';
  end;
  if char_length(nm) not between 1 and 60 or char_length(coalesce(nm_ur, '')) > 60
     or exists (select 1 from unnest(v_steps) s where not exists (select 1 from public.service_tasks t where t.id = s)) then
    raise exception 'invalid_addon' using errcode = '22023';
  end if;
  if exists (select 1 from public.studio_addons where lower(name) = lower(nm) and id is distinct from v_id) then
    raise exception 'addon_name_taken' using errcode = '23505';
  end if;
  begin
    if v_id is null then
      insert into public.studio_addons (name, name_ur, steps, price, min_price, price_pkr, min_price_pkr, sort)
      values (nm, nm_ur, v_steps, v_usd, v_usd_min, v_pkr, v_pkr_min, coalesce((select max(sort) from public.studio_addons), 0) + 1)
      returning id into v_id;
    else
      update public.studio_addons set name = nm, name_ur = nm_ur, steps = v_steps, price = v_usd, min_price = v_usd_min,
        price_pkr = v_pkr, min_price_pkr = v_pkr_min where id = v_id;
      if not found then raise exception 'addon_not_found' using errcode = 'P0002'; end if;
    end if;
  exception when check_violation then raise exception 'invalid_addon' using errcode = '22023';
  end;
  return v_id;
end
$$;
create or replace function app_private.delete_studio_addon(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.studio_addons where id = p_id;
end
$$;
create or replace function public.save_studio_addon(p jsonb) returns uuid
language sql set search_path = '' as $$ select app_private.save_studio_addon(p) $$;
create or replace function public.delete_studio_addon(p_id uuid) returns void
language sql set search_path = '' as $$ select app_private.delete_studio_addon(p_id) $$;
revoke all on function app_private.save_studio_addon(jsonb), app_private.delete_studio_addon(uuid) from public, anon;
grant execute on function app_private.save_studio_addon(jsonb), app_private.delete_studio_addon(uuid) to authenticated;
revoke all on function public.save_studio_addon(jsonb), public.delete_studio_addon(uuid) from public, anon;
grant execute on function public.save_studio_addon(jsonb), public.delete_studio_addon(uuid) to authenticated;

-- What a Salesperson sees: name, price, and the names of the steps the add-on covers (no minimum).
create or replace function app_private.quote_addons() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() not in ('salesperson', 'sales_lead', 'pm', 'admin', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'name_ur', a.name_ur, 'price', a.price, 'price_pkr', a.price_pkr,
      'steps', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'name_ur', t.name_ur) order by t.sort) from public.service_tasks t where t.id = any (a.steps)), '[]'::jsonb)) order by a.sort, a.name)
    from public.studio_addons a), '[]'::jsonb);
end
$$;
create or replace function public.quote_addons() returns jsonb
language sql stable set search_path = '' as $$ select app_private.quote_addons() $$;
revoke all on function app_private.quote_addons() from public, anon;
grant execute on function app_private.quote_addons() to authenticated;
revoke all on function public.quote_addons() from public, anon;
grant execute on function public.quote_addons() to authenticated;

create or replace function app_private.price_quote(p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date, p_currency text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  item jsonb;
  n integer := 0;
  svc text;
  q numeric;
  pr numeric;
  dflt numeric;
  mn numeric;
  hrs numeric;
  fixed_hrs numeric;
  list numeric;
  pkg numeric;
  list_total numeric := 0;
  lines jsonb := '[]';
  below text[] := '{}';
  default_total numeric := 0;
  lines_total numeric := 0;
  final_total numeric;
  factor numeric := 1;
  work_hours numeric := 0;
  team_hours numeric := coalesce(app_private.studio_number('team_hours_per_day'), 8);
  max_pct numeric := coalesce(app_private.studio_number('max_discount_pct'), 0);
  rush_pct numeric := case when coalesce(p_rush, false) then coalesce(app_private.studio_number('rush_fee_pct'), 0) else 0 end;
  busy date := (select busy_until from public.studio_capacity);
  earliest date;
  discount numeric;
  pct numeric;
  rush_amount numeric;
  diff jsonb;
  med numeric := coalesce(app_private.studio_number('difficulty_medium_x'), 1.3);
  hrd numeric := coalesce(app_private.studio_number('difficulty_hard_x'), 1.7);
  lowest numeric := coalesce(app_private.studio_number('lowest_profit_pct'), 15);
  mult numeric;
  parts jsonb;
  buf numeric;
  base_hrs numeric;
  base_list numeric;
  core numeric;
  svc_pkr numeric;
  svc_usd numeric;
  svc_min_pkr numeric;
  svc_min_usd numeric;
  svc_eff numeric;
  min_eff numeric;
  ex jsonb;
  ex_task record;
  ex_hours numeric;
  ex_cost numeric;
  ex_p numeric;
  ex_m numeric;
  ex_list jsonb;
  ex_tot numeric;
  ex_tot_min numeric;
  ex_tot_hours numeric;
  hour_cost numeric;
  unit_cost numeric;
  prof numeric;
  profm numeric;
  usd_rate numeric;
  markup numeric;
  has_task boolean;
  ad record;
  ad_qty integer;
  ad_price numeric;
  ad_min numeric;
begin
  if p_currency is null or p_currency not in ('PKR', 'USD') then raise exception 'invalid_currency' using errcode = '22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    raise exception 'invalid_lines' using errcode = '22023';
  end if;

  for item in select value from jsonb_array_elements(p_lines) loop
    begin
      svc := item ->> 'service';
      q := (item ->> 'qty')::numeric;
      pr := (item ->> 'price')::numeric;
    exception when others then
      raise exception 'invalid_lines' using errcode = '22023';
    end;
    select case when p_currency = 'PKR' then r.price_low_pkr else r.price_low end,
           coalesce(case when p_currency = 'PKR' then f.price_min_pkr else f.price_min end, 0),
           coalesce(h.hours_per_unit, 0),
           coalesce(h.fixed_order_hours, 0), 1 + coalesce(h.revision_buffer_pct, 10) / 100.0,
           r.price_low_pkr, r.price_low, f.price_min_pkr, f.price_min
      into dflt, mn, hrs, fixed_hrs, buf, svc_pkr, svc_usd, svc_min_pkr, svc_min_usd
    from public.service_types t
    join public.service_rates r on r.service_key = t.key
    left join public.service_rate_floors f on f.service_key = t.key
    left join public.service_production_hours h on h.service_key = t.key
    where t.key = svc and t.is_active;
    if not found then raise exception 'service_not_found' using errcode = 'P0002'; end if;
    -- No price in this currency yet: the Owner sets it on the Rates page first.
    if dflt is null then raise exception 'no_rate' using errcode = '22023', detail = svc; end if;
    -- Difficulty: the line's per-unit price, minimum and hours grow by the weighted multiplier of its Parts.
    diff := coalesce(item -> 'difficulty', '{}'::jsonb);
    if jsonb_typeof(diff) is distinct from 'object'
       or exists (select 1 from jsonb_each_text(diff) d
                  where d.key not in ('character', 'background', 'overall') or d.value not in ('simple', 'medium', 'hard')) then
      raise exception 'invalid_lines' using errcode = '22023';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('part', g.part, 'level', g.lvl, 'mult', g.m, 'share', round(g.share, 4)) order by g.part), '[]'::jsonb),
           coalesce(sum(g.share * g.m), 1)
    into parts, mult
    from (select s.part, s.lvl,
                 case s.lvl when 'hard' then hrd when 'medium' then med else 1 end as m,
                 s.h / nullif(sum(s.h) over (), 0) as share
          from (select coalesce(t.part, 'overall') as part,
                       coalesce(diff ->> coalesce(t.part, 'overall'), 'simple') as lvl,
                       sum(w.hours) as h
                from public.service_work_steps w
                left join public.service_tasks t on t.id = w.task_id
                where w.service_key = svc and w.per = 'unit'
                group by 1, 2) s) g;
    base_hrs := hrs;
    base_list := dflt;
    dflt := round(dflt * mult, 2);
    mn := round(mn * mult, 2);
    hrs := hrs * mult;
    -- Package step for this quantity (set by the Owner, no approval). Never below the minimum.
    list := dflt;
    pkg := app_private.package_pct(svc, q);
    if pkg > 0 then dflt := greatest(round(list * (100 - pkg) / 100, 2), mn); end if;
    core := dflt;
    -- Extra steps (library tasks): the task's own add-on price x qty, else (old) priced from hours; folded into the unit price.
    ex_list := '[]'::jsonb;
    ex_tot := 0;
    ex_tot_min := 0;
    ex_tot_hours := 0;
    has_task := false;
    prof := null;
    profm := null;
    if item ? 'extras' then
      if jsonb_typeof(item -> 'extras') is distinct from 'array' or jsonb_array_length(item -> 'extras') > 10 then
        raise exception 'invalid_lines' using errcode = '22023';
      end if;
      if jsonb_array_length(item -> 'extras') > 0 and q is not null and q > 0 then
        -- Hours-based pricing is only for old quotes whose extras are library tasks. Add-ons use their own price below.
        select coalesce(bool_or(e ? 'task_id'), false) into has_task from jsonb_array_elements(item -> 'extras') e;
      end if;
      if has_task and q is not null and q > 0 then
        hour_cost := (app_private.studio_hour_cost_calc() ->> 'per_hour')::numeric;
        usd_rate := (select value from public.studio_costs where key = 'usd_rate');
        markup := coalesce((select value from public.studio_costs where key = 'abroad_markup_pct'), 0);
        svc_eff := coalesce(svc_pkr, svc_usd * usd_rate);
        min_eff := case when svc_pkr is not null then coalesce(svc_min_pkr, 0) else coalesce(svc_min_usd * usd_rate, 0) end;
        -- Costs are only needed for tasks with no add-on price (old hours-based pricing).
        if not (hour_cost is null or svc_eff is null or (p_currency = 'USD' and usd_rate is null)) then
          unit_cost := base_hrs * buf * hour_cost;
          prof := least(greatest(1 - unit_cost / nullif(svc_eff, 0), lowest / 100), 0.8);
          profm := least(greatest(1 - unit_cost / nullif(min_eff, 0), 0), 0.8);
        end if;
      end if;
      if jsonb_array_length(item -> 'extras') > 0 and q is not null and q > 0 then
        for ex in select value from jsonb_array_elements(item -> 'extras') loop
          if ex ? 'addon_id' then
            -- An add-on bundle: its own price x how many. Work hours: the steps it covers (per-second steps scale with the line's quantity).
            begin
              ad_qty := coalesce((ex ->> 'qty')::integer, 1);
              select a.* into ad from public.studio_addons a where a.id = (ex ->> 'addon_id')::uuid;
            exception when others then
              raise exception 'invalid_lines' using errcode = '22023';
            end;
            if ad.id is null or ad_qty < 1 or ad_qty > 50 then raise exception 'invalid_lines' using errcode = '22023'; end if;
            ad_price := case when p_currency = 'PKR' then ad.price_pkr else ad.price end;
            ad_min := case when p_currency = 'PKR' then ad.min_price_pkr else ad.min_price end;
            if ad_price is null or ad_min is null then raise exception 'addon_no_price' using errcode = '22023', detail = ad.name; end if;
            ex_p := round(ad_qty * ad_price, 2);
            ex_m := least(round(ad_qty * ad_min, 2), ex_p);
            ex_tot := ex_tot + ex_p;
            ex_tot_min := ex_tot_min + ex_m;
            ex_tot_hours := ex_tot_hours + ad_qty * coalesce((select sum(case t.basis when 'second' then t.hours * q else t.hours end)
                                                              from public.service_tasks t where t.id = any (ad.steps)), 0);
            ex_list := ex_list || jsonb_build_object('addon_id', ad.id, 'name', ad.name, 'qty', ad_qty, 'price', ex_p);
            continue;
          end if;
          begin
            select t.* into ex_task from public.service_tasks t where t.id = (ex ->> 'task_id')::uuid;
          exception when others then
            raise exception 'invalid_lines' using errcode = '22023';
          end;
          if ex_task.id is null then raise exception 'invalid_lines' using errcode = '22023'; end if;
          ex_hours := case ex_task.basis when 'order' then ex_task.hours else ex_task.hours * q end;
          if hour_cost is null or prof is null then raise exception 'extras_need_costs' using errcode = '22023'; end if;
          ex_cost := ex_hours * buf * hour_cost;
          ex_p := ceil(ex_cost / (1 - prof) / 100) * 100;
          ex_m := least(ceil(ex_cost / (1 - profm) / 100) * 100, ex_p);
          if p_currency = 'USD' then
            ex_p := ceil(round(ex_p * (100 + markup) / usd_rate) / 100.0);
            ex_m := least(ceil(round(ex_m * (100 + markup) / usd_rate) / 100.0), ex_p);
          end if;
          ex_tot := ex_tot + ex_p;
          ex_tot_min := ex_tot_min + ex_m;
          ex_tot_hours := ex_tot_hours + ex_hours;
          ex_list := ex_list || jsonb_build_object('task_id', ex_task.id, 'name', ex_task.name, 'price', ex_p);
        end loop;
        dflt := dflt + round(ex_tot / q, 2);
        mn := mn + round(ex_tot_min / q, 2);
        list := list + round(ex_tot / q, 2);
      end if;
    end if;
    pr := coalesce(pr, dflt);
    if q is null or q <= 0 or q > 100000 or round(q, 2) <> q
       or pr < 0 or pr > 10000000 or round(pr, 2) <> pr then
      raise exception 'invalid_lines' using errcode = '22023';
    end if;
    n := n + 1;
    lines := lines || jsonb_build_object('sort', n, 'service', svc, 'qty', q, 'price', pr, 'default', dflt, 'min', mn,
                                         'list', list, 'package_pct', pkg,
                                         'difficulty', diff, 'mult', round(mult, 4), 'extras', ex_list,
                                         'parts', (select coalesce(jsonb_agg(pt || jsonb_build_object(
                                                     'amount', round(q * core * (pt ->> 'share')::numeric * (pt ->> 'mult')::numeric / mult, 2))), '[]'::jsonb)
                                                   from jsonb_array_elements(parts) pt));
    list_total := list_total + round(q * list, 2);
    default_total := default_total + round(q * dflt, 2);
    lines_total := lines_total + round(q * pr, 2);
    -- Per-order work is added once for the line; per-unit work scales with the quantity.
    work_hours := work_hours + q * hrs + fixed_hrs + ex_tot_hours;
  end loop;

  if p_target is not null and (p_target <= 0 or p_target > 100000000 or round(p_target, 2) <> p_target) then
    raise exception 'invalid_total' using errcode = '22023';
  end if;
  final_total := coalesce(p_target, lines_total);
  if lines_total > 0 then factor := final_total / lines_total; end if;

  -- Spread the total over the lines and check each against its minimum.
  select jsonb_agg(l - 'min' || jsonb_build_object('final', round((l ->> 'price')::numeric * factor, 2)) order by (l ->> 'sort')::int),
         coalesce(array_agg(distinct l ->> 'service') filter (
           where round((l ->> 'price')::numeric * factor, 2) < (l ->> 'min')::numeric), '{}')
  into lines, below
  from jsonb_array_elements(lines) as l;

  discount := greatest(default_total - final_total, 0);
  pct := case when default_total > 0 then round(discount * 100 / default_total, 2) else 0 end;
  rush_amount := round(final_total * rush_pct / 100, 2);
  earliest := app_private.add_work_days(greatest(current_date, coalesce(busy, current_date)),
                                        ceil(work_hours / greatest(team_hours, 1))::int);

  return jsonb_build_object(
    'currency', p_currency,
    'lines', lines,
    'default_total', default_total,
    'list_total', list_total,
    'package_saving', greatest(list_total - default_total, 0),
    'lines_total', lines_total,
    'final_total', final_total,
    'discount', discount,
    'discount_pct', pct,
    'max_discount_pct', max_pct,
    'over_max', pct > max_pct,
    'below_min', to_jsonb(below),
    'rush_pct', rush_pct,
    'rush_amount', rush_amount,
    'client_total', final_total + rush_amount,
    'work_hours', round(work_hours, 2),
    'earliest', earliest,
    'early', p_deadline is not null and p_deadline < earliest and not coalesce(p_rush, false)
  );
end
$$;
