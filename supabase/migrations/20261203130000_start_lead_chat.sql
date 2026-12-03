-- A client can start with a chat instead of the brief form.
-- It makes a lead (source 'chat'), picks a Salesperson the same way briefs do, and posts the first line.

create function app_private.start_lead_chat(p_body text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  text_in text := btrim(coalesce(p_body, ''));
  new_lead uuid;
  assignee uuid;
  my_name text;
  my_email text;
begin
  if app_private.active_role() is distinct from 'client' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(text_in) not between 1 and 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  -- One open chat lead at a time is enough; more just splits the conversation.
  if exists (select 1 from public.leads where client_id = me and source = 'chat' and stage not in ('won', 'lost')) then
    raise exception 'chat_open' using errcode = '23505';
  end if;

  select p.display_name, u.email::text into my_name, my_email
  from public.profiles p join auth.users u on u.id = p.id where p.id = me;

  perform pg_advisory_xact_lock(hashtext('app_private.lead_assignment'));
  assignee := app_private.pick_salesperson();

  insert into public.leads (client_id, contact_name, contact_email, source, assigned_to, respond_by)
  values (me, my_name, my_email, 'chat', assignee, now() + interval '24 hours')
  returning id into new_lead;
  insert into public.lead_messages (lead_id, sender_id, body) values (new_lead, me, text_in);
  insert into public.lead_events (lead_id, kind, actor_id, details) values (new_lead, 'chat_started', me, '{}');
  if assignee is not null then
    insert into public.lead_events (lead_id, kind, details)
    values (new_lead, 'assigned', jsonb_build_object('to', assignee, 'how', 'auto'));
  end if;
  return new_lead;
end
$$;

create function public.start_lead_chat(p_body text) returns uuid
language sql set search_path = '' as $$ select app_private.start_lead_chat(p_body) $$;

revoke all on function app_private.start_lead_chat(text) from public, anon, authenticated;
grant execute on function app_private.start_lead_chat(text) to authenticated;
revoke all on function public.start_lead_chat(text) from public, anon;
grant execute on function public.start_lead_chat(text) to authenticated;
