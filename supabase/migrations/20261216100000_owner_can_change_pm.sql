-- Owner can give a started project to any active PM, or lead it himself, at any time (also to change the PM).
-- Auto assignment at project start is unchanged: PMs only, fewest running projects first.

create or replace function app_private.assign_pm(p_order uuid, p_pm uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare o record;
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order_not_found' using errcode = 'P0002'; end if;
  if o.status <> 'started' then raise exception 'project_not_started' using errcode = '55000'; end if;
  if o.pm_id is not distinct from p_pm then raise exception 'pm_already_set' using errcode = '55000'; end if;
  -- An active PM, or the Owner himself.
  if not (
    p_pm = (select auth.uid())
    or exists (
      select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
      where ur.user_id = p_pm and ur.role_key = 'pm' and p.status = 'active')
  ) then raise exception 'not_a_pm' using errcode = '22023'; end if;
  perform app_private.join_pm(p_order, p_pm, (select auth.uid()));
end
$$;

-- Owner's list: projects with nobody leading, the PMs with how many projects each runs, and the Owner's own id.
create or replace function app_private.projects_needing_pm() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'me', (select auth.uid()),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object('order_id', o.id, 'lead_id', o.lead_id, 'code', o.code, 'client', l.contact_name,
        'project', b.project_name, 'deadline', q.deadline, 'started_at', o.started_at) order by o.started_at)
      from public.orders o join public.leads l on l.id = o.lead_id join public.quotes q on q.id = o.quote_id
      left join public.lead_briefs b on b.lead_id = o.lead_id
      where o.status = 'started' and o.pm_id is null), '[]'::jsonb),
    'pms', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name,
        'running', (select count(*) from public.orders x where x.pm_id = p.id and x.status = 'started')) order by p.display_name)
      from public.user_roles ur join public.profiles p on p.id = ur.user_id
      where ur.role_key = 'pm' and p.status = 'active'), '[]'::jsonb)
  );
end
$$;
