-- Quote: Difficulty per Part, and Extra steps from the Tasks library.
--
--  * Each quote line can carry  difficulty {character|background|overall: simple|medium|hard}  and  extras [{task_id}].
--  * Difficulty multiplies the line's per-unit price, minimum and work hours by the weighted studio multiplier of its Parts
--    (Simple x1, Medium x difficulty_medium_x, Hard x difficulty_hard_x; weights = the Part's share of the service's hours).
--  * An extra step costs  hours x studio hour cost (+ the service's revision %)  and is priced so the profit matches the service's own
--    profit (at its price for the price, at its minimum for the minimum). Extras are folded into the line's unit price, so
--    orders, invoices and old quotes keep working without any change.
--  * Nothing about old quotes changes: lines without difficulty / extras price exactly as before.
-- The Salesperson never gets cost or minimum back from preview_quote (extras show name and price only).

alter table public.quote_lines add column difficulty jsonb not null default '{}'::jsonb;
alter table public.quote_lines add column extras jsonb not null default '[]'::jsonb;

-- The studio hour cost without the Owner check, for pricing extra steps (not callable by users).

create or replace function app_private.studio_hour_cost_calc() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_rate numeric := (select value from public.studio_costs where key = 'usd_rate');
  v_minutes integer := app_private.office_minutes_week();
  v_days integer := app_private.office_days_week();
  v_office_hours numeric := round(v_minutes / 60.0 * 52 / 12, 1);
  v_costs numeric;
  v_missing_rate boolean;
  v_artist_pay numeric;
  v_other_pay numeric;
  v_scheduled numeric;
  v_artists integer;
  v_shifts integer := (select count(*) from public.studio_shifts);
  v_leave numeric := coalesce(app_private.studio_number('nonprod_leave_hours'), 0);
  v_equipment numeric := coalesce(app_private.studio_number('nonprod_equipment_hours'), 0);
  v_idle numeric := coalesce(app_private.studio_number('nonprod_idle_hours'), 0);
  v_meeting numeric := coalesce(app_private.studio_number('nonprod_meeting_hours'), 0);
  v_nonprod numeric;
  v_productive numeric;
  v_salaries numeric;
begin

  -- A dollar cost needs the dollar rate; without it that cost is left out and flagged.
  select coalesce(sum((case when e.currency = 'USD' then e.amount * v_rate else e.amount end) * case e.every
                        when 'day' then v_days * 52 / 12.0
                        when 'week' then 52 / 12.0
                        when 'year' then 1 / 12.0
                        else 1 end)
                  filter (where e.currency = 'PKR' or v_rate is not null), 0),
         coalesce(bool_or(e.currency = 'USD' and v_rate is null), false)
  into v_costs, v_missing_rate
  from public.studio_expenses e;

  -- (their hours a day - their break) x days a week x 52 / 12. A shift's own days win; Flexible uses days_per_week.
  select coalesce(sum(m.salary_pkr) filter (where m.is_artist), 0),
         coalesce(sum(m.salary_pkr) filter (where not m.is_artist), 0),
         coalesce(sum(greatest(coalesce(m.work_hours, s.hours, 8) - coalesce(m.work_break, s.break_hours, 0), 0)
                      * coalesce(
                          m.days_per_week,
                          case when s.id is not null then
                            (select count(*) from generate_series(0, 6) d where (s.days >> d) & 1 = 1)
                          end,
                          v_days) * 52 / 12) filter (where m.is_artist), 0),
         count(*) filter (where m.is_artist)
  into v_artist_pay, v_other_pay, v_scheduled, v_artists
  from public.team_costs m
  left join public.studio_shifts s on s.id = m.shift_id
  where m.pay_type <> 'freelancer' and (m.contract_until is null or m.contract_until >= current_date);

  -- Scheduled hours are the artists' real work hours (breaks already left out).
  -- Productive hours are what is left after leave, equipment/power/net, idle and meetings.
  v_scheduled := round(v_scheduled, 1);
  v_nonprod := round(v_leave + v_equipment + v_idle + v_meeting, 1);
  v_productive := greatest(round(v_scheduled - v_nonprod, 1), 0);
  v_salaries := v_artist_pay + v_other_pay;

  return jsonb_build_object(
    'costs', round(v_costs), 'artist_pay', v_artist_pay, 'other_pay', v_other_pay,
    'salaries', v_salaries,
    'total', round(v_costs + v_salaries),
    'hours', v_productive, 'hours_scheduled', v_scheduled,
    'nonproductive_hours', v_nonprod,
    'nonproductive', jsonb_build_object('leave', v_leave, 'equipment', v_equipment, 'idle', v_idle, 'meeting', v_meeting),
    'utilization_pct', case when v_scheduled > 0 then round(v_productive * 100 / v_scheduled, 1) else null end,
    'artists', v_artists, 'days', v_days, 'office_hours', v_office_hours, 'shifts', v_shifts,
    'windows', app_private.office_windows(), 'usd_rate', v_rate,
    'missing_rate', coalesce(v_missing_rate, false),
    'per_hour', case when v_productive > 0 then round((v_costs + v_salaries) / v_productive) end,
    'artist_part', case when v_productive > 0 then round(v_artist_pay / v_productive) end,
    'studio_part', case when v_productive > 0 then round((v_costs + v_other_pay) / v_productive) end,
    'per_office_hour', case when v_office_hours > 0 then round((v_costs + v_salaries) / v_office_hours) end);
end
$$;

revoke all on function app_private.studio_hour_cost_calc() from public, anon, authenticated;


create or replace function app_private.studio_hour_cost() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return app_private.studio_hour_cost_calc();
end
$$;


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
    -- Extra steps: priced from their hours so the profit matches this service's own profit; folded into the unit price.
    ex_list := '[]'::jsonb;
    ex_tot := 0;
    ex_tot_min := 0;
    ex_tot_hours := 0;
    if item ? 'extras' then
      if jsonb_typeof(item -> 'extras') is distinct from 'array' or jsonb_array_length(item -> 'extras') > 10 then
        raise exception 'invalid_lines' using errcode = '22023';
      end if;
      if jsonb_array_length(item -> 'extras') > 0 and q is not null and q > 0 then
        hour_cost := (app_private.studio_hour_cost_calc() ->> 'per_hour')::numeric;
        usd_rate := (select value from public.studio_costs where key = 'usd_rate');
        markup := coalesce((select value from public.studio_costs where key = 'abroad_markup_pct'), 0);
        svc_eff := coalesce(svc_pkr, svc_usd * usd_rate);
        min_eff := case when svc_pkr is not null then coalesce(svc_min_pkr, 0) else coalesce(svc_min_usd * usd_rate, 0) end;
        if hour_cost is null or svc_eff is null or (p_currency = 'USD' and usd_rate is null) then
          raise exception 'extras_need_costs' using errcode = '22023';
        end if;
        unit_cost := base_hrs * buf * hour_cost;
        prof := least(greatest(1 - unit_cost / nullif(svc_eff, 0), lowest / 100), 0.8);
        profm := least(greatest(1 - unit_cost / nullif(min_eff, 0), 0), 0.8);
        for ex in select value from jsonb_array_elements(item -> 'extras') loop
          begin
            select t.* into ex_task from public.service_tasks t where t.id = (ex ->> 'task_id')::uuid;
          exception when others then
            raise exception 'invalid_lines' using errcode = '22023';
          end;
          if ex_task.id is null then raise exception 'invalid_lines' using errcode = '22023'; end if;
          ex_hours := case ex_task.basis when 'order' then ex_task.hours else ex_task.hours * q end;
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


create or replace function app_private.save_quote(
  p_lead uuid, p_lines jsonb, p_target numeric, p_rush boolean, p_deadline date,
  p_free_revisions integer, p_note text, p_reason text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  l record;
  calc jsonb;
  qid uuid;
  st text;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  ln jsonb;
begin
  if app_private.lead_side(p_lead) is distinct from 'staff' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.stage in ('won', 'lost') then raise exception 'lead_closed' using errcode = '55000'; end if;
  if (select status from public.lead_briefs where lead_id = p_lead) is distinct from 'confirmed' then
    raise exception 'brief_not_confirmed' using errcode = '55000';
  end if;
  if p_free_revisions is null or p_free_revisions not between 0 and 20
     or char_length(coalesce(note, '')) > 1000
     or (p_deadline is not null and p_deadline < current_date) then
    raise exception 'invalid_quote' using errcode = '22023';
  end if;

  calc := app_private.price_quote(p_lines, p_target, p_rush, p_deadline, l.currency);
  if (calc ->> 'discount')::numeric > 0 and p_reason is null then
    raise exception 'discount_reason_needed' using errcode = '22023';
  end if;
  if p_reason is not null and p_reason not in ('client_budget', 'repeat_client', 'big_order', 'competitor', 'other') then
    raise exception 'invalid_quote' using errcode = '22023';
  end if;

  select id, status into qid, st from public.quotes
  where lead_id = p_lead and status in ('draft', 'needs_approval', 'rejected') for update;
  if st = 'needs_approval' then raise exception 'quote_locked' using errcode = '55000'; end if;

  if qid is null then
    insert into public.quotes (lead_id, version, created_by)
    values (p_lead, coalesce((select max(version) from public.quotes where lead_id = p_lead), 0) + 1, me)
    returning id into qid;
  end if;

  update public.quotes set
    status = 'draft',
    currency = l.currency,
    target_total = p_target,
    default_total = (calc ->> 'default_total')::numeric,
    final_total = (calc ->> 'final_total')::numeric,
    rush = coalesce(p_rush, false),
    rush_pct = (calc ->> 'rush_pct')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    discount_reason = case when (calc ->> 'discount')::numeric > 0 then p_reason end,
    deadline = p_deadline,
    earliest_date = (calc ->> 'earliest')::date,
    work_hours = (calc ->> 'work_hours')::numeric,
    free_revisions = p_free_revisions,
    note_to_client = note
  where id = qid;

  delete from public.quote_lines where quote_id = qid;
  for ln in select value from jsonb_array_elements(calc -> 'lines') loop
    insert into public.quote_lines (quote_id, sort, service_key, qty, unit_price, default_price, final_price, list_price, package_pct, difficulty, extras)
    values (qid, (ln ->> 'sort')::int, ln ->> 'service', (ln ->> 'qty')::numeric, (ln ->> 'price')::numeric,
            (ln ->> 'default')::numeric, (ln ->> 'final')::numeric, (ln ->> 'list')::numeric, (ln ->> 'package_pct')::numeric,
            coalesce(ln -> 'difficulty', '{}'::jsonb), coalesce(ln -> 'extras', '[]'::jsonb));
  end loop;
  return qid;
end
$$;


create or replace function app_private.submit_quote(p_quote uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  q record;
  calc jsonb;
  lines jsonb;
begin
  select * into q from public.quotes where id = p_quote for update;
  if not found or app_private.lead_side(q.lead_id) is distinct from 'staff' then
    raise exception 'quote_not_found' using errcode = 'P0002';
  end if;
  if q.status <> 'draft' then raise exception 'quote_locked' using errcode = '55000'; end if;
  if (select stage from public.leads where id = q.lead_id) in ('won', 'lost') then
    raise exception 'lead_closed' using errcode = '55000';
  end if;
  if q.deadline is null then raise exception 'deadline_needed' using errcode = '22023'; end if;
  if q.deadline < current_date then raise exception 'invalid_quote' using errcode = '22023'; end if;

  -- Check again with today's rates and minimums.
  select jsonb_agg(jsonb_build_object('service', service_key, 'qty', qty, 'price', unit_price, 'difficulty', difficulty, 'extras', extras) order by sort)
  into lines from public.quote_lines where quote_id = p_quote;
  calc := app_private.price_quote(lines, q.target_total, q.rush, q.deadline, q.currency);
  if jsonb_array_length(calc -> 'below_min') > 0 then
    raise exception 'below_minimum' using errcode = '22023', detail = (calc -> 'below_min')::text;
  end if;
  if (calc ->> 'discount')::numeric > 0 and q.discount_reason is null then
    raise exception 'discount_reason_needed' using errcode = '22023';
  end if;

  update public.quotes set
    submitted_at = now(),
    default_total = (calc ->> 'default_total')::numeric,
    final_total = (calc ->> 'final_total')::numeric,
    rush_pct = (calc ->> 'rush_pct')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    earliest_date = (calc ->> 'earliest')::date,
    work_hours = (calc ->> 'work_hours')::numeric,
    needs_discount_ok = (calc ->> 'discount')::numeric > 0,
    needs_date_ok = (calc ->> 'early')::boolean,
    needs_owner = (calc ->> 'over_max')::boolean,
    decided_by = null, decided_at = null, decision_note = null
  where id = p_quote;

  if (calc ->> 'discount')::numeric > 0 or (calc ->> 'early')::boolean then
    update public.quotes set status = 'needs_approval' where id = p_quote;
    insert into public.lead_events (lead_id, kind, actor_id, details)
    values (q.lead_id, 'quote_needs_approval', me, jsonb_build_object(
      'quote', p_quote, 'discount', (calc ->> 'discount')::numeric > 0, 'early', (calc ->> 'early')::boolean,
      'owner', (calc ->> 'over_max')::boolean));
    return 'needs_approval';
  end if;

  perform app_private.deliver_quote(p_quote, me);
  return 'sent';
end
$$;


create or replace function app_private.decide_quote(
  p_quote uuid, p_approve boolean, p_note text, p_total numeric, p_deadline date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  my_role text := app_private.active_role();
  q record;
  calc jsonb;
  lines jsonb;
  note text := nullif(btrim(coalesce(p_note, '')), '');
  new_total numeric;
  new_deadline date;
  changed boolean;
  ln jsonb;
begin
  if my_role not in ('sales_lead', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into q from public.quotes where id = p_quote for update;
  if not found then raise exception 'quote_not_found' using errcode = 'P0002'; end if;
  if q.status <> 'needs_approval' then raise exception 'quote_not_waiting' using errcode = '55000'; end if;
  if p_approve is null or char_length(coalesce(note, '')) > 1000 then raise exception 'invalid_decision' using errcode = '22023'; end if;

  new_total := coalesce(p_total, q.target_total);
  new_deadline := coalesce(p_deadline, q.deadline);
  changed := new_total is distinct from q.target_total or new_deadline is distinct from q.deadline;
  if (not p_approve or changed) and note is null then raise exception 'note_needed' using errcode = '22023'; end if;
  if new_deadline < current_date then raise exception 'invalid_quote' using errcode = '22023'; end if;

  if not p_approve then
    update public.quotes set status = 'rejected', decided_by = me, decided_at = now(), decision_note = note where id = p_quote;
    insert into public.lead_events (lead_id, kind, actor_id, details)
    values (q.lead_id, 'quote_rejected', me, jsonb_build_object('quote', p_quote, 'note', note));
    return;
  end if;

  select jsonb_agg(jsonb_build_object('service', service_key, 'qty', qty, 'price', unit_price, 'difficulty', difficulty, 'extras', extras) order by sort)
  into lines from public.quote_lines where quote_id = p_quote;
  calc := app_private.price_quote(lines, new_total, q.rush, new_deadline, q.currency);
  if jsonb_array_length(calc -> 'below_min') > 0 then
    raise exception 'below_minimum' using errcode = '22023', detail = (calc -> 'below_min')::text;
  end if;
  if (calc ->> 'over_max')::boolean and my_role <> 'owner' then
    raise exception 'owner_must_approve' using errcode = '42501';
  end if;

  update public.quotes set
    target_total = new_total,
    deadline = new_deadline,
    final_total = (calc ->> 'final_total')::numeric,
    rush_amount = (calc ->> 'rush_amount')::numeric,
    client_total = (calc ->> 'client_total')::numeric,
    discount_amount = (calc ->> 'discount')::numeric,
    discount_pct = (calc ->> 'discount_pct')::numeric,
    discount_reason = case when (calc ->> 'discount')::numeric > 0 then coalesce(q.discount_reason, 'other') end,
    earliest_date = (calc ->> 'earliest')::date,
    decided_by = me, decided_at = now(), decision_note = note
  where id = p_quote;
  if changed then
    for ln in select value from jsonb_array_elements(calc -> 'lines') loop
      update public.quote_lines set final_price = (ln ->> 'final')::numeric
      where quote_id = p_quote and sort = (ln ->> 'sort')::int;
    end loop;
  end if;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (q.lead_id, 'quote_approved', me, jsonb_build_object('quote', p_quote, 'changed', changed, 'note', note));
  perform app_private.deliver_quote(p_quote, me);
end
$$;
