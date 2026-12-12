-- Difficulty (Simple / Medium / Hard): studio-wide multipliers and, per service, one example for each level of each Part.
-- Additive only: nothing existing changes. Quotes do not use this yet (next round).
--   difficulty_medium_x : Medium costs this many times Simple (default 1.3)
--   difficulty_hard_x   : Hard costs this many times Simple (default 1.7)

alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'nonprod_leave_hours', 'nonprod_equipment_hours', 'nonprod_idle_hours', 'nonprod_meeting_hours',
  'target_profit_pct', 'lowest_profit_pct', 'revision_buffer_pct',
  'difficulty_medium_x', 'difficulty_hard_x'));

insert into public.studio_numbers (key, value) values ('difficulty_medium_x', 1.3), ('difficulty_hard_x', 1.7)
on conflict (key) do nothing;

create table public.service_difficulty_examples (
  service_key text not null references public.service_types (key) on delete cascade,
  part text not null check (part in ('character', 'background', 'overall')),
  simple text check (simple is null or char_length(btrim(simple)) between 1 and 160),
  medium text check (medium is null or char_length(btrim(medium)) between 1 and 160),
  hard text check (hard is null or char_length(btrim(hard)) between 1 and 160),
  primary key (service_key, part)
);

revoke all on public.service_difficulty_examples from anon, authenticated;
grant select on public.service_difficulty_examples to authenticated;
alter table public.service_difficulty_examples enable row level security;
create policy service_difficulty_examples_read on public.service_difficulty_examples for select to authenticated
using ((select app_private.active_role()) in ('owner', 'admin', 'sales_lead', 'salesperson', 'pm'));

-- Owner saves the two multipliers: Simple is always x1, Medium is above 1, Hard is above Medium.
create or replace function app_private.save_difficulty_settings(p jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_medium numeric;
  v_hard numeric;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  begin
    v_medium := (p ->> 'medium')::numeric;
    v_hard := (p ->> 'hard')::numeric;
  exception when others then raise exception 'invalid_difficulty' using errcode = '22023';
  end;
  if v_medium is null or v_hard is null or v_medium <= 1 or v_hard <= v_medium or v_hard > 5
     or round(v_medium, 2) <> v_medium or round(v_hard, 2) <> v_hard then
    raise exception 'invalid_difficulty' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('difficulty_medium_x', v_medium, now(), (select auth.uid())),
    ('difficulty_hard_x', v_hard, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by;
end
$$;

-- Owner saves the examples of one service: a list of { part, simple, medium, hard } (empty text = no example).
create or replace function app_private.save_difficulty_examples(p_service text, p jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item jsonb;
  v_part text;
  v_simple text;
  v_medium text;
  v_hard text;
begin
  if app_private.active_role() is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 3 then raise exception 'invalid_difficulty' using errcode = '22023'; end if;
  if not exists (select 1 from public.service_types where key = p_service and deleted_at is null) then
    raise exception 'service_not_found' using errcode = 'P0002';
  end if;
  delete from public.service_difficulty_examples where service_key = p_service;
  for item in select value from jsonb_array_elements(p) loop
    v_part := item ->> 'part';
    v_simple := nullif(btrim(coalesce(item ->> 'simple', '')), '');
    v_medium := nullif(btrim(coalesce(item ->> 'medium', '')), '');
    v_hard := nullif(btrim(coalesce(item ->> 'hard', '')), '');
    if v_part is null or v_part not in ('character', 'background', 'overall')
       or char_length(coalesce(v_simple, '')) > 160 or char_length(coalesce(v_medium, '')) > 160 or char_length(coalesce(v_hard, '')) > 160 then
      raise exception 'invalid_difficulty' using errcode = '22023';
    end if;
    if v_simple is null and v_medium is null and v_hard is null then continue; end if;
    insert into public.service_difficulty_examples (service_key, part, simple, medium, hard)
    values (p_service, v_part, v_simple, v_medium, v_hard);
  end loop;
end
$$;

create or replace function public.save_difficulty_settings(p jsonb) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_difficulty_settings(p) $$;
create or replace function public.save_difficulty_examples(p_service text, p jsonb) returns void
language sql security invoker set search_path = '' as $$ select app_private.save_difficulty_examples(p_service, p) $$;

revoke all on function app_private.save_difficulty_settings(jsonb) from public, anon, authenticated;
grant execute on function app_private.save_difficulty_settings(jsonb) to authenticated;
revoke all on function app_private.save_difficulty_examples(text, jsonb) from public, anon, authenticated;
grant execute on function app_private.save_difficulty_examples(text, jsonb) to authenticated;
revoke all on function public.save_difficulty_settings(jsonb) from public, anon;
grant execute on function public.save_difficulty_settings(jsonb) to authenticated;
revoke all on function public.save_difficulty_examples(text, jsonb) from public, anon;
grant execute on function public.save_difficulty_examples(text, jsonb) to authenticated;
