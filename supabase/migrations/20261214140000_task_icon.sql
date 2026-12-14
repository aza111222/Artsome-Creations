-- Task icons: each task can carry its own icon (a key from src/lib/task-icons.ts). Null = the app picks one from the name / Part.
-- Additive: one nullable column; save_task takes an optional "icon" and is otherwise unchanged.

alter table public.service_tasks add column if not exists icon text;
alter table public.service_tasks drop constraint if exists service_tasks_icon_check;
alter table public.service_tasks add constraint service_tasks_icon_check check (icon is null or icon ~ '^[a-z]{2,20}$');

create or replace function app_private.save_task(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  nm text := btrim(coalesce(p ->> 'name', ''));
  nm_ur text := nullif(btrim(coalesce(p ->> 'name_ur', '')), '');
  v_part text := p ->> 'part';
  v_basis text := p ->> 'basis';
  v_icon text := nullif(btrim(coalesce(p ->> 'icon', '')), '');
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
     or (v_icon is not null and v_icon !~ '^[a-z]{2,20}$')
     or v_hours is null or v_hours <= 0 or v_hours > 1000 or round(v_hours, 2) <> v_hours then
    raise exception 'invalid_task' using errcode = '22023';
  end if;
  if exists (select 1 from public.service_tasks where lower(name) = lower(nm) and id is distinct from v_id) then
    raise exception 'task_name_taken' using errcode = '23505';
  end if;

  if v_id is null then
    insert into public.service_tasks (name, name_ur, part, basis, hours, icon, sort)
    values (nm, nm_ur, v_part, v_basis, v_hours, v_icon, coalesce((select max(sort) from public.service_tasks), 0) + 1)
    returning id into v_id;
    return v_id;
  end if;

  if exists (select 1 from public.service_tasks where id = v_id and basis <> v_basis)
     and exists (select 1 from public.service_work_steps where task_id = v_id) then
    raise exception 'task_basis_in_use' using errcode = '22023';
  end if;
  update public.service_tasks set name = nm, name_ur = nm_ur, part = v_part, basis = v_basis, hours = v_hours, icon = v_icon where id = v_id;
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
