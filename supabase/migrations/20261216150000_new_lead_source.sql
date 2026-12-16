-- New lead form (6b-4): a Salesperson or Sale Lead adds a lead by hand and says where it came from.
-- Additive only: two columns, 'manual' as a way a lead was made, and one function.
-- lead_source = where the lead came from (direct client, LinkedIn, Reddit, email, other platform).
-- Leads made by the app (brief, chat) keep lead_source empty.

alter table public.leads
  add column lead_source text check (lead_source in ('direct', 'linkedin', 'reddit', 'email', 'other_platform')),
  add column lead_note text check (lead_note is null or char_length(lead_note) <= 500);

alter table public.leads drop constraint leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('brief', 'quote_request', 'chat', 'invite', 'manual'));

create function app_private.create_manual_lead(
  p_name text, p_email text, p_phone text, p_source text, p_note text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  role text := app_private.active_role();
  new_lead uuid;
  email text := nullif(btrim(coalesce(p_email, '')), '');
  phone text := nullif(btrim(coalesce(p_phone, '')), '');
  note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if role not in ('salesperson', 'sales_lead') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 80
     or p_source is null or p_source not in ('direct', 'linkedin', 'reddit', 'email', 'other_platform')
     or (email is null and phone is null)
     or (email is not null and (char_length(email) > 254 or email !~ '^[^ @]+@[^ @]+\.[^ @]+$'))
     or (phone is not null and phone !~ '^[0-9 +()-]{6,20}$')
     or char_length(coalesce(note, '')) > 500 then
    raise exception 'invalid_lead' using errcode = '22023';
  end if;

  insert into public.leads (contact_name, contact_email, contact_phone, source, lead_source, lead_note, assigned_to, respond_by)
  values (btrim(p_name), email, phone, 'manual', p_source, note,
          case when role = 'salesperson' then me else null end, now() + interval '24 hours')
  returning id into new_lead;

  -- A Sale Lead's lead goes to the Salesperson with the fewest open leads, same as app leads.
  if role = 'sales_lead' then
    perform pg_advisory_xact_lock(hashtext('app_private.lead_assignment'));
    update public.leads set assigned_to = app_private.pick_salesperson() where id = new_lead;
  end if;

  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (new_lead, 'lead_added', me, jsonb_build_object('lead_source', p_source));
  return new_lead;
end
$$;

create function public.create_manual_lead(p_name text, p_email text, p_phone text, p_source text, p_note text)
returns uuid
language sql set search_path = ''
as $$ select app_private.create_manual_lead(p_name, p_email, p_phone, p_source, p_note) $$;

revoke all on function app_private.create_manual_lead(text, text, text, text, text) from public, anon, authenticated;
grant execute on function app_private.create_manual_lead(text, text, text, text, text) to authenticated;
revoke all on function public.create_manual_lead(text, text, text, text, text) from public, anon;
grant execute on function public.create_manual_lead(text, text, text, text, text) to authenticated;
