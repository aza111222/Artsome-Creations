-- Tasks library: the one place where a piece of work (name, Part, what it counts with, hours) is defined.
-- Services pick their steps from it; the hours of a task live only here (later they come from the live task timer).
--
--   basis  'second' : hours for ONE second of video (typed in the app for a 10 s video, stored per second)
--          'item'   : hours for one piece / one minute, depending on the service
--          'order'  : hours once per order (rough sketch, rigging, storyboard)
--   part   'character' | 'background' | 'overall' : what a Salesperson can set the difficulty of separately (next round)
--
-- Additive: service_work_steps keeps its own copy of name / hours / per, so the live build keeps working.

---------------------------------------------------------------------------------------------
-- 1. Table
---------------------------------------------------------------------------------------------
create table public.service_tasks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  name_ur text check (name_ur is null or char_length(btrim(name_ur)) between 1 and 60),
  part text not null default 'overall' check (part in ('character', 'background', 'overall')),
  basis text not null check (basis in ('second', 'item', 'order')),
  hours numeric(6, 2) not null check (hours > 0 and hours <= 1000),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index service_tasks_name_idx on public.service_tasks (lower(name));

revoke all on public.service_tasks from anon, authenticated;
grant select on public.service_tasks to authenticated;
alter table public.service_tasks enable row level security;
create policy service_tasks_read on public.service_tasks for select to authenticated
using ((select app_private.active_role()) in ('owner', 'admin', 'sales_lead', 'salesperson', 'pm'));

alter table public.service_work_steps add column task_id uuid references public.service_tasks (id) on delete set null;
create index service_work_steps_task_idx on public.service_work_steps (task_id);

---------------------------------------------------------------------------------------------
-- 2. Fill the library from the steps that exist today (same name + kind + hours = one task)
---------------------------------------------------------------------------------------------
create temp table _task_seed as
select gen_random_uuid() as id, g.name, g.name_ur, g.basis, g.hours,
       case when g.n > 1
            then g.name || ' · ' || trim(trailing '.' from trim(trailing '0' from g.hours::text)) || ' h'
                 || case g.basis when 'second' then '/s' when 'item' then '/item' else ' once' end
            else g.name end as final_name,
       row_number() over (order by g.name, g.basis, g.hours) as ord
from (
  select s.name, s.basis, s.hours, max(s.name_ur) as name_ur, count(*) over (partition by lower(s.name)) as n
  from (
    select w.name, w.name_ur, w.hours,
           case when w.per = 'order' then 'order' when t.unit = 'second' then 'second' else 'item' end as basis
    from public.service_work_steps w join public.service_types t on t.key = w.service_key
  ) s
  group by s.name, s.basis, s.hours
) g;

insert into public.service_tasks (id, name, name_ur, part, basis, hours, sort)
select id, final_name, name_ur,
       case when lower(name) like '%background%' then 'background' when lower(name) like '%character%' then 'character' else 'overall' end,
       basis, hours, ord::integer
from _task_seed;

update public.service_work_steps w set task_id = s.id, name = s.final_name
from public.service_types t, _task_seed s
where t.key = w.service_key and s.name = w.name and s.hours = w.hours
  and s.basis = case when w.per = 'order' then 'order' when t.unit = 'second' then 'second' else 'item' end;

drop table _task_seed;

---------------------------------------------------------------------------------------------
-- 3. Owner saves / deletes a task. A change of name or hours flows into every service that uses it.
---------------------------------------------------------------------------------------------
create or replace function app_private.save_task(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  nm text := btrim(coalesce(p ->> 'name', ''));
  nm_ur text := nullif(btrim(coalesce(p ->> 'name_ur', '')), '');
  v_part text := p ->> 'part';
  v_basis text := p ->> 'basis';
  v_hours numeric;
  svc text;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid_task' using errcode = '22023'; end if;
  begin
    v_id := nullif(p ->> 'id', '')::uuid;
    v_hours := (p ->> 'hours')::numeric;
  exception when others then raise exception 'invalid_task' using errcode = '22023';
  end;
  if char_length(nm) not between 1 and 60 or char_length(coalesce(nm_ur, '')) > 60
     or v_part is null or v_part not in ('character', 'background', 'overall')
     or v_basis is null or v_basis not in ('second', 'item', 'order')
     or v_hours is null or v_hours <= 0 or v_hours > 1000 or round(v_hours, 2) <> v_hours then
    raise exception 'invalid_task' using errcode = '22023';
  end if;
  if exists (select 1 from public.service_tasks where lower(name) = lower(nm) and id is distinct from v_id) then
    raise exception 'task_name_taken' using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.service_tasks (name, name_ur, part, basis, hours, sort)
    values (nm, nm_ur, v_part, v_basis, v_hours, coalesce((select max(sort) from public.service_tasks), 0) + 1)
    returning id into v_id;
    return v_id;
  end if;

  -- What a task counts with cannot change while a service uses it: the service would mean something else.
  if exists (select 1 from public.service_tasks where id = v_id and basis <> v_basis)
     and exists (select 1 from public.service_work_steps where task_id = v_id) then
    raise exception 'task_basis_in_use' using errcode = '22023';
  end if;
  update public.service_tasks set name = nm, name_ur = nm_ur, part = v_part, basis = v_basis, hours = v_hours where id = v_id;
  if not found then raise exception 'task_not_found' using errcode = 'P0002'; end if;

  update public.service_work_steps set name = nm, name_ur = nm_ur, hours = v_hours where task_id = v_id;
  for svc in select distinct service_key from public.service_work_steps where task_id = v_id loop
    update public.service_production_hours set
      hours_per_unit = coalesce((select round(sum(w.hours), 2) from public.service_work_steps w where w.service_key = svc and w.per = 'unit'), 0),
      fixed_order_hours = coalesce((select round(sum(w.hours), 2) from public.service_work_steps w where w.service_key = svc and w.per = 'order'), 0),
      updated_at = now(), updated_by = (select auth.uid())
    where service_key = svc;
  end loop;
  return v_id;
end
$$;

create or replace function app_private.delete_task(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.service_work_steps where task_id = p_id) then
    raise exception 'task_in_use' using errcode = '22023';
  end if;
  delete from public.service_tasks where id = p_id;
  if not found then raise exception 'task_not_found' using errcode = 'P0002'; end if;
end
$$;

create or replace function public.save_task(p jsonb) returns uuid
language sql security invoker set search_path = '' as $$ select app_private.save_task(p) $$;
create or replace function public.delete_task(p_id uuid) returns void
language sql security invoker set search_path = '' as $$ select app_private.delete_task(p_id) $$;

revoke all on function app_private.save_task(jsonb) from public, anon, authenticated;
revoke all on function app_private.delete_task(uuid) from public, anon, authenticated;
grant execute on function app_private.save_task(jsonb) to authenticated;
grant execute on function app_private.delete_task(uuid) to authenticated;
revoke all on function public.save_task(jsonb) from public, anon;
revoke all on function public.delete_task(uuid) from public, anon;
grant execute on function public.save_task(jsonb) to authenticated;
grant execute on function public.delete_task(uuid) to authenticated;

---------------------------------------------------------------------------------------------
-- 4. save_service: a step with a task_id takes its name, hours and kind from the library.
--    The existing function becomes save_service_core; this thin wrapper fills the steps in, calls it, then links them.
---------------------------------------------------------------------------------------------
alter function app_private.save_service(jsonb) rename to save_service_core;
revoke all on function app_private.save_service_core(jsonb) from public, anon, authenticated;

create or replace function app_private.save_service(p jsonb) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  p2 jsonb := p;
  k text;
  steps jsonb := '[]'::jsonb;
  ws jsonb;
  ws2 jsonb;
  t record;
  tid uuid;
  linked boolean := (jsonb_typeof(p) = 'object' and p ? 'work_steps' and jsonb_typeof(p -> 'work_steps') = 'array');
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid_service' using errcode = '22023'; end if;
  if linked then
    for ws in select value from jsonb_array_elements(p -> 'work_steps') loop
      ws2 := ws;
      begin
        tid := nullif(ws ->> 'task_id', '')::uuid;
      exception when others then raise exception 'invalid_work_step' using errcode = '22023';
      end;
      if tid is not null then
        select s.name, s.name_ur, s.hours, s.basis into t from public.service_tasks s where s.id = tid;
        if not found then raise exception 'invalid_work_step' using errcode = '22023'; end if;
        ws2 := ws || jsonb_build_object('name', t.name, 'name_ur', t.name_ur, 'hours', t.hours,
                                        'per', case when t.basis = 'order' then 'order' else 'unit' end);
      end if;
      steps := steps || jsonb_build_array(ws2);
    end loop;
    p2 := jsonb_set(p, '{work_steps}', steps);
  end if;

  k := app_private.save_service_core(p2);

  if linked then
    update public.service_work_steps w set task_id = nullif(s.step ->> 'task_id', '')::uuid
    from jsonb_array_elements(p2 -> 'work_steps') with ordinality as s(step, ord)
    where w.service_key = k and w.sort = s.ord::integer;
  end if;
  return k;
end
$$;

revoke all on function app_private.save_service(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_service(jsonb) to authenticated;
