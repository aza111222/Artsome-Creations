-- Leads page actions: set a follow up, and mark a lead as lost.
-- Stages are never dragged. Only "lost" is set by hand; the rest follow what people do.

create function app_private.can_work_lead(p_lead uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.leads l
    where l.id = p_lead
      and case app_private.active_role()
        when 'salesperson' then l.assigned_to = (select auth.uid())
        when 'sales_lead' then true
        else false
      end
  )
$$;

create function app_private.save_follow_up(p_lead uuid, p_when date, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if app_private.active_role() not in ('salesperson', 'sales_lead') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not app_private.can_work_lead(p_lead) then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  if (p_when is null and note is not null) or char_length(coalesce(note, '')) > 120 then
    raise exception 'invalid_follow_up' using errcode = '22023';
  end if;
  if exists (select 1 from public.leads where id = p_lead and stage in ('won', 'lost')) then
    raise exception 'lead_closed' using errcode = '55000';
  end if;

  update public.leads
  set next_step = note, next_step_at = (p_when::timestamp at time zone 'UTC')
  where id = p_lead;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (p_lead, 'follow_up_set', me, jsonb_build_object('date', p_when));
end
$$;

create function app_private.mark_lead_lost(p_lead uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  why text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if app_private.active_role() not in ('salesperson', 'sales_lead') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not app_private.can_work_lead(p_lead) then
    raise exception 'lead_not_found' using errcode = 'P0002';
  end if;
  if char_length(coalesce(why, '')) > 200 then
    raise exception 'invalid_reason' using errcode = '22023';
  end if;
  if exists (select 1 from public.leads where id = p_lead and stage in ('won', 'lost')) then
    raise exception 'lead_closed' using errcode = '55000';
  end if;

  update public.leads
  set stage = 'lost', stage_changed_at = now(), lost_reason = why, next_step = null, next_step_at = null
  where id = p_lead;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (p_lead, 'marked_lost', me, jsonb_build_object('reason', why));
end
$$;

create function public.save_follow_up(p_lead uuid, p_when date, p_note text) returns void
language sql set search_path = ''
as $$ select app_private.save_follow_up(p_lead, p_when, p_note) $$;

create function public.mark_lead_lost(p_lead uuid, p_reason text) returns void
language sql set search_path = ''
as $$ select app_private.mark_lead_lost(p_lead, p_reason) $$;

revoke all on function
  app_private.can_work_lead(uuid),
  app_private.save_follow_up(uuid, date, text),
  app_private.mark_lead_lost(uuid, text)
from public, anon, authenticated;
grant execute on function
  app_private.save_follow_up(uuid, date, text),
  app_private.mark_lead_lost(uuid, text)
to authenticated;

revoke all on function public.save_follow_up(uuid, date, text), public.mark_lead_lost(uuid, text)
from public, anon;
grant execute on function public.save_follow_up(uuid, date, text), public.mark_lead_lost(uuid, text)
to authenticated;
