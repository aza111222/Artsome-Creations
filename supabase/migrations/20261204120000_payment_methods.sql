-- Payments v2 (design 13c/13d, owner approved 4 Dec):
-- * Several payment methods (bank, wallet, Payoneer), each with currency, optional QR, on/off.
-- * Client gives a Transaction ID (TID); the screenshot is optional.
-- * Accounts working hours and the real average check time, shown to the client.
-- * An invoice number when the advance is received; the invoice is built from the quote.
-- * The PM is picked by the system: fewest running projects first.
-- The single studio_bank row from the first version is replaced by payment_methods.

---------------------------------------------------------------------------------------------
-- Payment methods
---------------------------------------------------------------------------------------------

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('bank', 'wallet', 'payoneer', 'other')),
  -- Bank or wallet name from the list (Meezan Bank, JazzCash ...), or what the Owner typed.
  provider text not null check (char_length(provider) between 1 and 80),
  account_title text not null check (char_length(account_title) between 1 and 120),
  -- IBAN for banks, mobile number for wallets, email or account id for Payoneer.
  account_number text not null check (char_length(account_number) between 3 and 60),
  currency text not null check (currency in ('PKR', 'USD')),
  -- Payments here are confirmed by bank alerts (Raast / bank transfer). Shown as "confirms by itself".
  auto_confirm boolean not null default false,
  qr_path text check (qr_path is null or char_length(qr_path) <= 300),
  enabled boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger payment_methods_touch before update on public.payment_methods
for each row execute function app_private.touch_updated_at();

-- Carry over a bank account saved in the first version, if any.
insert into public.payment_methods (kind, provider, account_title, account_number, currency, auto_confirm)
select 'bank', bank_name, account_title, iban, 'PKR', true from public.studio_bank where iban <> '';

drop function public.save_bank_details(text, text, text);
drop function app_private.save_bank_details(text, text, text);
drop table public.studio_bank;

-- Accounts working hours (PKT): start and end hour, and the days as a mask (Mon = 1, Tue = 2 ... Sun = 64).
alter table public.studio_numbers drop constraint studio_numbers_key_check;
alter table public.studio_numbers add constraint studio_numbers_key_check check (key in (
  'rush_fee_pct', 'quote_valid_days', 'advance_pct', 'max_discount_pct', 'team_hours_per_day',
  'work_start_hour', 'work_end_hour', 'work_days'));
insert into public.studio_numbers (key, value) values ('work_start_hour', 10), ('work_end_hour', 19), ('work_days', 63)
on conflict (key) do nothing;

---------------------------------------------------------------------------------------------
-- Orders and payments
---------------------------------------------------------------------------------------------

alter table public.orders add column currency text not null default 'USD' check (currency in ('PKR', 'USD'));
create sequence public.invoice_seq start 1;
alter table public.orders add column invoice_no text unique;

alter table public.order_payments add column method_id uuid references public.payment_methods (id) on delete set null;
alter table public.order_payments add column tid text check (tid is null or char_length(tid) between 3 and 60);
alter table public.order_payments alter column proof_path drop not null;
alter table public.order_payments drop constraint order_payments_proof_path_check;
alter table public.order_payments add constraint order_payments_proof_path_check
  check (proof_path is null or char_length(proof_path) between 3 and 300);
-- New payments need a TID; the screenshot is optional.
alter table public.order_payments add constraint order_payments_tid_or_proof check (tid is not null or proof_path is not null);
create index order_payments_tid_idx on public.order_payments (tid);

---------------------------------------------------------------------------------------------
-- Owner: methods and working hours
---------------------------------------------------------------------------------------------

create function app_private.save_payment_method(
  p_id uuid, p_kind text, p_provider text, p_title text, p_number text, p_currency text,
  p_auto boolean, p_qr text, p_enabled boolean)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  num text := btrim(coalesce(p_number, ''));
  new_id uuid;
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_kind not in ('bank', 'wallet', 'payoneer', 'other') or p_currency not in ('PKR', 'USD')
     or char_length(btrim(coalesce(p_provider, ''))) not between 1 and 80
     or char_length(btrim(coalesce(p_title, ''))) not between 1 and 120
     or char_length(num) not between 3 and 60 then
    raise exception 'invalid_method' using errcode = '22023';
  end if;
  -- A bank needs a real IBAN shape; spaces are dropped.
  if p_kind = 'bank' then
    num := upper(regexp_replace(num, '\s', '', 'g'));
    if num !~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{8,30}$' then raise exception 'invalid_iban' using errcode = '22023'; end if;
  end if;
  if p_qr is not null and p_qr !~ '^qr/[A-Za-z0-9._-]{1,200}$' then raise exception 'invalid_file' using errcode = '22023'; end if;

  if p_id is null then
    insert into public.payment_methods (kind, provider, account_title, account_number, currency, auto_confirm, qr_path, enabled, sort)
    values (p_kind, btrim(p_provider), btrim(p_title), num, p_currency, coalesce(p_auto, false), p_qr, coalesce(p_enabled, true),
            coalesce((select max(sort) + 1 from public.payment_methods), 0))
    returning id into new_id;
  else
    update public.payment_methods
    set kind = p_kind, provider = btrim(p_provider), account_title = btrim(p_title), account_number = num,
        currency = p_currency, auto_confirm = coalesce(p_auto, false), qr_path = p_qr, enabled = coalesce(p_enabled, true)
    where id = p_id returning id into new_id;
    if new_id is null then raise exception 'method_not_found' using errcode = 'P0002'; end if;
  end if;
  return new_id;
end
$$;

-- Removing a method keeps old payments readable (their method_id becomes null).
create function app_private.delete_payment_method(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.payment_methods where id = p_id;
end
$$;

create function app_private.save_work_hours(p_start integer, p_end integer, p_days integer) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if app_private.active_role() <> 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_start not between 0 and 23 or p_end not between 1 and 24 or p_end <= p_start or p_days not between 1 and 127 then
    raise exception 'invalid_hours' using errcode = '22023';
  end if;
  insert into public.studio_numbers (key, value, updated_at, updated_by) values
    ('work_start_hour', p_start, now(), (select auth.uid())),
    ('work_end_hour', p_end, now(), (select auth.uid())),
    ('work_days', p_days, now(), (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end
$$;

---------------------------------------------------------------------------------------------
-- Client: pay with a method and a TID (screenshot optional)
---------------------------------------------------------------------------------------------

drop function public.submit_advance(uuid, text);
drop function app_private.submit_advance(uuid, text);

create function app_private.submit_advance(p_order uuid, p_method uuid, p_tid text, p_path text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  o record;
  m record;
  v_tid text := upper(regexp_replace(btrim(coalesce(p_tid, '')), '\s', '', 'g'));
  new_id uuid;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or app_private.lead_side(o.lead_id) is distinct from 'client' then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  if o.status = 'started' then raise exception 'order_started' using errcode = '55000'; end if;
  select * into m from public.payment_methods where id = p_method and enabled;
  -- Only methods in the order's currency: a PKR price is paid with Pakistani methods.
  if not found or m.currency <> o.currency then raise exception 'invalid_method' using errcode = '22023'; end if;
  if v_tid !~ '^[A-Z0-9-]{3,60}$' then raise exception 'invalid_tid' using errcode = '22023'; end if;
  if p_path is not null and p_path !~ ('^' || p_order::text || '/[A-Za-z0-9._-]{1,200}$') then
    raise exception 'invalid_file' using errcode = '22023';
  end if;
  -- The same TID cannot pay two orders.
  if exists (select 1 from public.order_payments p where p.tid = v_tid and p.order_id <> p_order and p.status <> 'rejected') then
    raise exception 'tid_used' using errcode = '23505';
  end if;

  delete from public.order_payments where order_id = p_order and status = 'submitted';
  insert into public.order_payments (order_id, amount, method_id, tid, proof_path, submitted_by)
  values (p_order, o.advance_amount, p_method, v_tid, p_path, me) returning id into new_id;
  update public.orders set status = 'checking' where id = p_order;
  if o.status <> 'checking' then
    insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, me, 'advance_sent', o.code);
  end if;
  return new_id;
end
$$;

-- Client adds or replaces the screenshot of a payment that is still waiting.
create function app_private.attach_proof(p_payment uuid, p_path text) returns void
language plpgsql security definer set search_path = ''
as $$
declare pay record; o record;
begin
  select * into pay from public.order_payments where id = p_payment for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  select * into o from public.orders where id = pay.order_id;
  if app_private.lead_side(o.lead_id) is distinct from 'client' then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if pay.status <> 'submitted' then raise exception 'payment_not_waiting' using errcode = '55000'; end if;
  if p_path is null or p_path !~ ('^' || o.id::text || '/[A-Za-z0-9._-]{1,200}$') then raise exception 'invalid_file' using errcode = '22023'; end if;
  update public.order_payments set proof_path = p_path where id = p_payment;
end
$$;

---------------------------------------------------------------------------------------------
-- Project start: invoice number, and the PM with the fewest running projects
---------------------------------------------------------------------------------------------

create or replace function app_private.start_project(p_order uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o record;
  pick uuid;
begin
  select * into o from public.orders where id = p_order for update;
  update public.orders
  set status = 'started', started_at = now(),
      invoice_no = coalesce(invoice_no, 'INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_seq')::text, 4, '0'))
  where id = p_order;
  update public.leads set stage = 'won', stage_changed_at = now(), respond_by = null, next_step = null, next_step_at = null
  where id = o.lead_id;
  insert into public.lead_events (lead_id, kind, actor_id, details)
  values (o.lead_id, 'stage', p_actor, jsonb_build_object('to', 'won', 'how', 'advance_received', 'order', p_order));
  insert into public.lead_messages (lead_id, sender_id, kind, body) values (o.lead_id, p_actor, 'project_started', o.code);

  -- Fewest running projects first; on a tie, the one who got a project longest ago (round robin).
  select p.id into pick
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id and p.status = 'active'
  left join lateral (
    select count(*) as running, max(x.started_at) as last_at
    from public.orders x where x.pm_id = p.id and x.status = 'started'
  ) load on true
  where ur.role_key = 'pm'
  order by load.running, load.last_at nulls first, p.id
  limit 1;
  if pick is not null then perform app_private.join_pm(p_order, pick, p_actor); end if;
end
$$;

---------------------------------------------------------------------------------------------
-- Reads
---------------------------------------------------------------------------------------------

-- Methods the client may use for this order (its currency, switched on), with how fast they confirm.
create or replace function app_private.order_status(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  o record; pay record; q record; m record; pm_name text;
  side text := app_private.lead_side(p_lead);
  avg_minutes numeric;
begin
  if side is null or side = 'pm' then
    if not (app_private.active_role() = 'salesperson'
            and exists (select 1 from public.leads where id = p_lead and assigned_to = (select auth.uid()))) then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  select * into o from public.orders where lead_id = p_lead;
  if not found then return null; end if;
  select * into pay from public.order_payments where order_id = o.id order by submitted_at desc limit 1;
  select * into m from public.payment_methods where id = pay.method_id;
  select * into q from public.quotes where id = o.quote_id;
  select display_name into pm_name from public.profiles where id = o.pm_id;
  -- Real average check time over the last 30 days (hand-checked payments only).
  select round(avg(extract(epoch from (checked_at - submitted_at)) / 60)) into avg_minutes
  from public.order_payments where checked_at > now() - interval '30 days';

  return jsonb_build_object(
    'id', o.id, 'code', o.code, 'status', o.status, 'currency', o.currency, 'total', o.total,
    'advance_pct', o.advance_pct, 'advance_amount', o.advance_amount,
    'started_at', o.started_at, 'pm_name', pm_name, 'invoice_no', o.invoice_no,
    'methods', case when o.status <> 'started' then coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'provider', x.provider, 'title', x.account_title,
        'number', x.account_number, 'auto', x.auto_confirm, 'qr_path', x.qr_path) order by x.auto_confirm desc, x.sort)
      from public.payment_methods x where x.enabled and x.currency = o.currency), '[]'::jsonb) end,
    'hours', jsonb_build_object(
      'start', app_private.studio_number('work_start_hour'), 'end', app_private.studio_number('work_end_hour'),
      'days', app_private.studio_number('work_days'), 'avg_minutes', avg_minutes),
    'payment', case when pay.id is not null then jsonb_build_object(
      'id', pay.id, 'status', pay.status, 'note', pay.note, 'proof_path', pay.proof_path, 'tid', pay.tid,
      'method', m.provider, 'auto', coalesce(m.auto_confirm, false),
      'submitted_at', pay.submitted_at, 'checked_at', pay.checked_at) end,
    -- The invoice, once the advance is in: lines at their normal price, discount, rush, payments, balance.
    'invoice', case when o.invoice_no is not null then jsonb_build_object(
      'no', o.invoice_no, 'date', o.started_at,
      'lines', (select jsonb_agg(jsonb_build_object('service', t.label, 'unit', t.unit, 'qty', ql.qty,
                  'amount', round(ql.qty * greatest(ql.default_price, ql.unit_price), 2)) order by ql.sort)
                from public.quote_lines ql join public.service_types t on t.key = ql.service_key where ql.quote_id = q.id),
      'discount', greatest((select sum(round(ql.qty * greatest(ql.default_price, ql.unit_price), 2))
                            from public.quote_lines ql where ql.quote_id = q.id) - q.final_total, 0),
      'rush', q.rush_amount,
      'paid', (select coalesce(jsonb_agg(jsonb_build_object('amount', p.amount, 'date', p.checked_at, 'method', pm.provider, 'tid', p.tid)
                 order by p.checked_at), '[]'::jsonb)
               from public.order_payments p left join public.payment_methods pm on pm.id = p.method_id
               where p.order_id = o.id and p.status = 'received'),
      'balance', o.total - (select coalesce(sum(p.amount), 0) from public.order_payments p where p.order_id = o.id and p.status = 'received')
    ) end
  );
end
$$;

-- Accountant list by tab: to check, received or not received (latest 200).
drop function public.payments_to_check();
drop function app_private.payments_to_check();
create function app_private.payments_list(p_status text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if app_private.active_role() not in ('accountant', 'owner') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_status not in ('submitted', 'received', 'rejected') then raise exception 'invalid_status' using errcode = '22023'; end if;
  return coalesce((
    select jsonb_agg(item order by (item ->> 'submitted_at') desc) from (
      select jsonb_build_object(
        'id', p.id, 'order_id', o.id, 'code', o.code, 'amount', p.amount, 'currency', o.currency, 'advance_pct', o.advance_pct,
        'tid', p.tid, 'proof_path', p.proof_path, 'submitted_at', p.submitted_at, 'checked_at', p.checked_at, 'note', p.note,
        'method', m.provider, 'method_kind', m.kind, 'method_number', m.account_number,
        'client', l.contact_name, 'project', coalesce(nullif(b.project_name, ''), o.code)) as item
      from public.order_payments p
      join public.orders o on o.id = p.order_id
      join public.leads l on l.id = o.lead_id
      left join public.lead_briefs b on b.lead_id = o.lead_id
      left join public.payment_methods m on m.id = p.method_id
      where p.status = p_status
      order by p.submitted_at desc
      limit 200
    ) list
  ), '[]'::jsonb);
end
$$;

---------------------------------------------------------------------------------------------
-- API entry points and permissions
---------------------------------------------------------------------------------------------

create function public.save_payment_method(
  p_id uuid, p_kind text, p_provider text, p_title text, p_number text, p_currency text, p_auto boolean, p_qr text, p_enabled boolean)
returns uuid language sql set search_path = ''
as $$ select app_private.save_payment_method(p_id, p_kind, p_provider, p_title, p_number, p_currency, p_auto, p_qr, p_enabled) $$;
create function public.delete_payment_method(p_id uuid) returns void
language sql set search_path = '' as $$ select app_private.delete_payment_method(p_id) $$;
create function public.save_work_hours(p_start integer, p_end integer, p_days integer) returns void
language sql set search_path = '' as $$ select app_private.save_work_hours(p_start, p_end, p_days) $$;
create function public.submit_advance(p_order uuid, p_method uuid, p_tid text, p_path text) returns uuid
language sql set search_path = '' as $$ select app_private.submit_advance(p_order, p_method, p_tid, p_path) $$;
create function public.attach_proof(p_payment uuid, p_path text) returns void
language sql set search_path = '' as $$ select app_private.attach_proof(p_payment, p_path) $$;
create function public.payments_list(p_status text) returns jsonb
language sql stable set search_path = '' as $$ select app_private.payments_list(p_status) $$;

revoke all on function
  app_private.save_payment_method(uuid, text, text, text, text, text, boolean, text, boolean),
  app_private.delete_payment_method(uuid), app_private.save_work_hours(integer, integer, integer),
  app_private.submit_advance(uuid, uuid, text, text), app_private.attach_proof(uuid, text), app_private.payments_list(text)
from public, anon, authenticated;
grant execute on function
  app_private.save_payment_method(uuid, text, text, text, text, text, boolean, text, boolean),
  app_private.delete_payment_method(uuid), app_private.save_work_hours(integer, integer, integer),
  app_private.submit_advance(uuid, uuid, text, text), app_private.attach_proof(uuid, text), app_private.payments_list(text)
to authenticated;
revoke all on function
  public.save_payment_method(uuid, text, text, text, text, text, boolean, text, boolean),
  public.delete_payment_method(uuid), public.save_work_hours(integer, integer, integer),
  public.submit_advance(uuid, uuid, text, text), public.attach_proof(uuid, text), public.payments_list(text)
from public, anon;
grant execute on function
  public.save_payment_method(uuid, text, text, text, text, text, boolean, text, boolean),
  public.delete_payment_method(uuid), public.save_work_hours(integer, integer, integer),
  public.submit_advance(uuid, uuid, text, text), public.attach_proof(uuid, text), public.payments_list(text)
to authenticated;

revoke all on public.payment_methods from anon, authenticated;
revoke all on sequence public.invoice_seq from anon, authenticated;
grant select on public.payment_methods to authenticated;
alter table public.payment_methods enable row level security;
-- Owner and Accountant read methods directly; clients get the ones they may use through order_status().
create policy payment_methods_read on public.payment_methods for select to authenticated
using ((select app_private.active_role()) in ('owner', 'accountant'));

---------------------------------------------------------------------------------------------
-- QR images: a public-read bucket is not needed; signed links for clients of an open order.
---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-qr', 'payment-qr', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy payment_qr_owner_write on storage.objects for insert to authenticated
with check (bucket_id = 'payment-qr' and (select app_private.active_role()) = 'owner' and name ~ '^qr/[A-Za-z0-9._-]{1,200}$');
-- Anyone signed in who may pay (a client with an order), plus Owner and Accountant, can open a QR.
create policy payment_qr_read on storage.objects for select to authenticated
using (
  bucket_id = 'payment-qr'
  and (
    (select app_private.active_role()) in ('owner', 'accountant')
    or exists (select 1 from public.orders o join public.leads l on l.id = o.lead_id
               where l.client_id = (select auth.uid()) and o.status <> 'started')
  )
);
