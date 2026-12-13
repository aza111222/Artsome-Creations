-- Tasks tab: delete a task that services still use, in one go.
--   p_with = another task of the same kind -> every service that used the task now uses that one
--   p_with = null                           -> the task is taken out of those services
-- Then the task is deleted and the production hours of every touched service are worked out again.
-- Owner only. Additive: a new function, nothing existing changes (delete_task stays as it is).

create or replace function app_private.delete_task_in_use(p_id uuid, p_with uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  old_task public.service_tasks;
  new_task public.service_tasks;
  svc text;
  touched text[];
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;

  select * into old_task from public.service_tasks where id = p_id;
  if not found then raise exception 'task_not_found' using errcode = 'P0002'; end if;

  select coalesce(array_agg(distinct service_key), '{}') into touched from public.service_work_steps where task_id = p_id;

  if p_with is not null then
    if p_with = p_id then raise exception 'task_replace_same' using errcode = '22023'; end if;
    select * into new_task from public.service_tasks where id = p_with;
    if not found then raise exception 'task_not_found' using errcode = 'P0002'; end if;
    if new_task.basis <> old_task.basis then raise exception 'task_replace_basis' using errcode = '22023'; end if;

    -- A service that already has the new task just loses the old step (no double step).
    delete from public.service_work_steps w
    where w.task_id = p_id
      and exists (select 1 from public.service_work_steps o where o.service_key = w.service_key and o.task_id = p_with);
    update public.service_work_steps
    set task_id = p_with, name = new_task.name, name_ur = new_task.name_ur, hours = new_task.hours
    where task_id = p_id;
  else
    delete from public.service_work_steps where task_id = p_id;
  end if;

  foreach svc in array touched loop
    update public.service_production_hours set
      hours_per_unit = coalesce((select round(sum(w.hours), 2) from public.service_work_steps w where w.service_key = svc and w.per = 'unit'), 0),
      fixed_order_hours = coalesce((select round(sum(w.hours), 2) from public.service_work_steps w where w.service_key = svc and w.per = 'order'), 0),
      updated_at = now(), updated_by = (select auth.uid())
    where service_key = svc;
  end loop;

  delete from public.service_tasks where id = p_id;
  return coalesce(array_length(touched, 1), 0);
end
$$;

create or replace function public.delete_task_in_use(p_id uuid, p_with uuid default null) returns integer
language sql security invoker set search_path = '' as $$ select app_private.delete_task_in_use(p_id, p_with) $$;

revoke all on function app_private.delete_task_in_use(uuid, uuid) from public, anon, authenticated;
grant execute on function app_private.delete_task_in_use(uuid, uuid) to authenticated;
revoke all on function public.delete_task_in_use(uuid, uuid) from public, anon;
grant execute on function public.delete_task_in_use(uuid, uuid) to authenticated;
