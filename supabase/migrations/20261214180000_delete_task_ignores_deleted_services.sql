-- A task whose only steps belong to an already deleted service could not be deleted: the app does not list that
-- service, so it showed "not used", but delete_task counted the leftover step. Now those steps are cleared with the task.
-- Only the function body changes (same name, same signature, same grants).
create or replace function app_private.delete_task(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.service_work_steps w
  using public.service_types st
  where w.task_id = p_id and st.key = w.service_key and st.deleted_at is not null;
  if exists (select 1 from public.service_work_steps where task_id = p_id) then
    raise exception 'task_in_use' using errcode = '22023';
  end if;
  delete from public.service_tasks where id = p_id;
  if not found then raise exception 'task_not_found' using errcode = 'P0002'; end if;
end
$$;
