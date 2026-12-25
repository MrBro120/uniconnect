-- UniConnect Phase 3: blocking, voice/video call signalling, provider-independent payments, commissions, refunds, settlements.
-- Run AFTER phase1_orders.sql and phase2_riders.sql. Safe to run more than once.

-- ============ A) BLOCKING ============
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists blocks_own on public.user_blocks;
create policy blocks_own on public.user_blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;

create or replace function public.users_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- A blocked pair cannot message each other (checked in the database)
create or replace function public.block_blocked_messages() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.conversation_members m where m.conversation_id = new.conversation_id and m.user_id <> new.sender_id and public.users_blocked(m.user_id, new.sender_id)) then
    raise exception 'user_blocked' using errcode = 'P0001';
  end if;
  return new;
end $$;
do $$ begin
  if to_regclass('public.messages') is not null then
    drop trigger if exists messages_block_blocked on public.messages;
    create trigger messages_block_blocked before insert on public.messages for each row execute function public.block_blocked_messages();
  end if;
end $$;

-- ============ B) CALLS ============
create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('audio','video')),
  status text not null default 'ringing' check (status in ('ringing','accepted','rejected','ended','missed','cancelled')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  check (caller_id <> callee_id)
);
create index if not exists calls_caller_idx on public.calls (caller_id, created_at desc);
create index if not exists calls_callee_idx on public.calls (callee_id, created_at desc);

create table if not exists public.call_signals (
  id bigint generated always as identity primary key,
  call_id uuid not null references public.calls(id) on delete cascade,
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_call_idx on public.call_signals (call_id, id);

alter table public.calls enable row level security;
alter table public.call_signals enable row level security;
drop policy if exists calls_parties_read on public.calls;
create policy calls_parties_read on public.calls for select to authenticated using (caller_id = auth.uid() or callee_id = auth.uid() or public.is_admin());
drop policy if exists signals_read on public.call_signals;
create policy signals_read on public.call_signals for select to authenticated using (to_id = auth.uid());
drop policy if exists signals_insert on public.call_signals;
create policy signals_insert on public.call_signals for insert to authenticated with check (
  from_id = auth.uid()
  and exists (select 1 from public.calls c where c.id = call_id and c.status in ('ringing','accepted')
              and ((c.caller_id = auth.uid() and c.callee_id = to_id) or (c.callee_id = auth.uid() and c.caller_id = to_id)))
);
grant select on public.calls to authenticated;
grant select, insert on public.call_signals to authenticated;
grant all on public.calls, public.call_signals to service_role;

-- Live updates (needs the Supabase realtime publication; ignored if it does not exist)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.calls; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.call_signals; exception when duplicate_object then null; end;
  end if;
end $$;

-- Start a call: only between people who share a conversation, never when blocked
create or replace function public.start_call(p_callee uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid uuid; caller_name text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_callee = me then raise exception 'You cannot call yourself.'; end if;
  if p_kind not in ('audio','video') then raise exception 'Invalid call type.'; end if;
  if public.users_blocked(me, p_callee) then raise exception 'This call cannot be made.'; end if;
  if not exists (select 1 from public.conversation_members a join public.conversation_members b on a.conversation_id = b.conversation_id
                 where a.user_id = me and b.user_id = p_callee) then
    raise exception 'You can only call people you have a conversation with.';
  end if;
  -- old unanswered calls become missed
  update public.calls set status = 'missed', ended_at = now() where status = 'ringing' and created_at < now() - interval '60 seconds';
  if exists (select 1 from public.calls where status in ('ringing','accepted') and (caller_id in (me, p_callee) or callee_id in (me, p_callee))) then
    raise exception 'One of you is already in a call.';
  end if;
  insert into public.calls (caller_id, callee_id, kind) values (me, p_callee, p_kind) returning id into cid;
  select coalesce(full_name, 'Someone') into caller_name from public.profiles where id = me;
  return cid;
end $$;

create or replace function public.respond_call(p_call uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.calls where id = p_call for update;
  if not found or c.callee_id <> auth.uid() then raise exception 'Call not found.'; end if;
  if c.status <> 'ringing' then raise exception 'This call is no longer ringing.'; end if;
  if p_accept then
    update public.calls set status = 'accepted', answered_at = now() where id = p_call;
  else
    update public.calls set status = 'rejected', ended_at = now() where id = p_call;
  end if;
end $$;

-- Either side hangs up. A caller hanging up while it still rings = missed call (callee is notified).
create or replace function public.end_call(p_call uuid)
returns void language plpgsql security definer set search_path = public as $$
declare c record; me uuid := auth.uid(); nm text;
begin
  select * into c from public.calls where id = p_call for update;
  if not found or (c.caller_id <> me and c.callee_id <> me) then raise exception 'Call not found.'; end if;
  if c.status = 'accepted' then
    update public.calls set status = 'ended', ended_at = now() where id = p_call;
  elsif c.status = 'ringing' then
    if c.caller_id = me then
      update public.calls set status = 'missed', ended_at = now() where id = p_call;
      select coalesce(full_name, 'Someone') into nm from public.profiles where id = me;
      perform public.notify_user(c.callee_id, 'Missed ' || c.kind || ' call', nm || ' tried to call you.', '/calls');
    else
      update public.calls set status = 'rejected', ended_at = now() where id = p_call;
    end if;
  end if;
end $$;

grant execute on function public.start_call(uuid, text) to authenticated;
grant execute on function public.respond_call(uuid, boolean) to authenticated;
grant execute on function public.end_call(uuid) to authenticated;
grant execute on function public.users_blocked(uuid, uuid) to authenticated;

-- ============ C) PAYMENTS (provider independent) ============
create table if not exists public.commission_rates (
  kind text primary key check (kind in ('product','service','gig')),
  percent numeric not null check (percent >= 0 and percent <= 100)
);
insert into public.commission_rates (kind, percent) values ('product', 5), ('service', 5), ('gig', 5) on conflict (kind) do nothing;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  order_id uuid not null references public.orders(id),
  payer_id uuid not null references auth.users(id),
  amount numeric not null check (amount > 0),
  currency text not null default 'UGX',
  provider text,
  provider_ref text unique,
  status text not null default 'pending' check (status in ('pending','succeeded','failed','refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create unique index if not exists payments_one_open_per_order on public.payments (order_id) where status in ('pending','succeeded');

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  payment_reference text,
  outcome text,
  payload jsonb,
  result text,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id),
  amount numeric not null check (amount > 0),
  reason text not null,
  status text not null default 'recorded' check (status in ('recorded','processed')),
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_settlements (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id),
  seller_id uuid not null references auth.users(id),
  gross numeric not null,
  commission_percent numeric not null,
  commission numeric not null,
  net numeric not null,
  status text not null default 'pending' check (status in ('pending','paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.commission_rates enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.refunds enable row level security;
alter table public.seller_settlements enable row level security;

drop policy if exists rates_read on public.commission_rates;
create policy rates_read on public.commission_rates for select to authenticated using (true);
drop policy if exists rates_admin on public.commission_rates;
create policy rates_admin on public.commission_rates for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated using (payer_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.orders o where o.id = order_id and o.seller_id = auth.uid()));
drop policy if exists events_admin on public.payment_events;
create policy events_admin on public.payment_events for select to authenticated using (public.is_admin());
drop policy if exists refunds_read on public.refunds;
create policy refunds_read on public.refunds for select to authenticated using (public.is_admin() or exists (select 1 from public.payments p where p.id = payment_id and p.payer_id = auth.uid()));
drop policy if exists settlements_read on public.seller_settlements;
create policy settlements_read on public.seller_settlements for select to authenticated using (seller_id = auth.uid() or public.is_admin());

grant select on public.commission_rates, public.payments, public.payment_events, public.refunds, public.seller_settlements to authenticated;
grant update on public.commission_rates to authenticated;
grant all on public.commission_rates, public.payments, public.payment_events, public.refunds, public.seller_settlements to service_role;

-- Buyer asks to pay for an order. The amount always comes from the order, never from the browser.
create or replace function public.create_payment(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o record; p record; ref text;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.buyer_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.payment_status <> 'unpaid' then raise exception 'This order is already paid or refunded.'; end if;
  if o.status not in ('accepted','preparing','ready_for_pickup') then raise exception 'You can pay once the seller has accepted the order.'; end if;
  select * into p from public.payments where order_id = p_order and status = 'pending';
  if found then return jsonb_build_object('reference', p.reference, 'amount', p.amount, 'currency', p.currency); end if;
  loop
    ref := 'PAY-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10));
    exit when not exists (select 1 from public.payments where reference = ref);
  end loop;
  insert into public.payments (reference, order_id, payer_id, amount, currency) values (ref, p_order, o.buyer_id, o.total, o.currency);
  return jsonb_build_object('reference', ref, 'amount', o.total, 'currency', o.currency);
end $$;
grant execute on function public.create_payment(uuid) to authenticated;

-- Called ONLY by the server webhook (service role). Idempotent: the same provider event is never applied twice.
create or replace function public.record_payment_event(p_provider text, p_event_id text, p_reference text, p_provider_ref text, p_outcome text, p_amount numeric, p_currency text, p_payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare p record; o record; res text;
begin
  insert into public.payment_events (provider, event_id, payment_reference, outcome, payload) values (p_provider, p_event_id, p_reference, p_outcome, p_payload)
    on conflict (provider, event_id) do nothing;
  if not found then return 'duplicate'; end if;

  select * into p from public.payments where reference = p_reference for update;
  if not found then res := 'unknown_payment';
  elsif p.status <> 'pending' then res := 'already_' || p.status;
  elsif p_outcome = 'succeeded' then
    if p_amount is distinct from p.amount or upper(coalesce(p_currency,'')) <> upper(p.currency) then
      res := 'amount_mismatch';
    else
      update public.payments set status = 'succeeded', provider = p_provider, provider_ref = p_provider_ref, paid_at = now() where id = p.id;
      update public.orders set payment_status = 'verified', updated_at = now() where id = p.order_id returning * into o;
      perform public.log_order_status(p.order_id, o.status, 'Payment verified');
      perform public.notify_user(o.buyer_id, 'Payment received', 'Payment for ' || o.reference || ' was confirmed.', '/orders/' || o.id);
      perform public.notify_user(o.seller_id, 'Payment confirmed for ' || o.reference, 'The buyer has paid. You can prepare the order.', '/seller/orders');
      res := 'applied';
    end if;
  elsif p_outcome = 'failed' then
    update public.payments set status = 'failed', provider = p_provider where id = p.id;
    res := 'failed_recorded';
  else
    res := 'ignored';
  end if;
  update public.payment_events set result = res where provider = p_provider and event_id = p_event_id;
  return res;
end $$;
revoke execute on function public.record_payment_event(text, text, text, text, text, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_payment_event(text, text, text, text, text, numeric, text, jsonb) to service_role;

-- Admin records a refund decision (money movement itself is done through the provider later)
create or replace function public.admin_record_refund(p_payment uuid, p_amount numeric, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare p record; done numeric;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found or p.status <> 'succeeded' then raise exception 'Only a successful payment can be refunded.'; end if;
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'Write a reason.'; end if;
  select coalesce(sum(amount),0) into done from public.refunds where payment_id = p_payment;
  if p_amount is null or p_amount <= 0 or p_amount + done > p.amount then raise exception 'Refund amount is more than what was paid.'; end if;
  insert into public.refunds (payment_id, amount, reason, created_by) values (p_payment, p_amount, trim(p_reason), auth.uid());
  if p_amount + done = p.amount then
    update public.payments set status = 'refunded' where id = p_payment;
    update public.orders set payment_status = 'refunded', updated_at = now() where id = p.order_id;
  end if;
  perform public.notify_user(p.payer_id, 'Refund recorded', 'A refund of ' || p_amount || ' ' || p.currency || ' was recorded for your payment.', '/orders/' || p.order_id);
end $$;
grant execute on function public.admin_record_refund(uuid, numeric, text) to authenticated;

-- When a PAID order completes, the seller's share (after the commission) is recorded for settlement
create or replace function public.create_settlement() returns trigger
language plpgsql security definer set search_path = public as $$
declare pct numeric;
begin
  if new.status = 'completed' and old.status <> 'completed' and new.payment_status = 'verified' then
    select percent into pct from public.commission_rates where kind = 'product';
    pct := coalesce(pct, 5);
    insert into public.seller_settlements (order_id, seller_id, gross, commission_percent, commission, net)
      values (new.id, new.seller_id, new.subtotal, pct, round(new.subtotal * pct / 100), new.subtotal - round(new.subtotal * pct / 100))
      on conflict (order_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists orders_create_settlement on public.orders;
create trigger orders_create_settlement after update of status on public.orders for each row execute function public.create_settlement();

create or replace function public.admin_mark_settlement_paid(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.seller_settlements set status = 'paid', paid_at = now() where id = p_id and status = 'pending';
end $$;
grant execute on function public.admin_mark_settlement_paid(uuid) to authenticated;
