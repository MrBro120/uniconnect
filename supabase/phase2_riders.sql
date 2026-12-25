-- UniConnect Phase 2: riders, delivery assignment, pickup/delivery codes, GPS location, earnings ledger.
-- Run AFTER phase1_orders.sql. Safe to run more than once.

-- 1) Orders: allow UniConnect delivery, rider statuses, payment status, map points
alter table public.orders drop constraint if exists orders_delivery_method_check;
alter table public.orders add constraint orders_delivery_method_check check (delivery_method in ('seller_delivery','pickup','uniconnect'));
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in ('pending_acceptance','accepted','rejected','preparing','ready_for_pickup','rider_assigned','out_for_delivery','delivered','completed','cancelled','disputed'));
alter table public.orders add column if not exists payment_status text not null default 'unpaid';
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('unpaid','verified','refunded'));
alter table public.orders add column if not exists pickup_location text;
alter table public.orders add column if not exists pickup_lat double precision;
alter table public.orders add column if not exists pickup_lng double precision;
alter table public.orders add column if not exists dropoff_lat double precision;
alter table public.orders add column if not exists dropoff_lng double precision;

-- Nobody using the app can mark an order paid. Only the database owner or a future payment webhook (service role) can.
revoke update on public.orders from authenticated, anon;

insert into public.platform_settings (key, value, description) values
  ('uniconnect_delivery_fee', 5000, 'Delivery fee charged to the buyer for UniConnect rider delivery (UGX)'),
  ('rider_earning_percent', 80, 'Percent of the delivery fee the rider earns')
on conflict (key) do nothing;

-- 2) Riders
create table if not exists public.riders (
  id uuid primary key references auth.users(id) on delete cascade,
  rider_code text not null unique check (rider_code ~ '^[0-9]{6}$'),
  full_name text not null,
  phone text not null,
  residential_area text not null,
  operating_area text not null,
  vehicle text,
  emergency_contact text not null,
  id_number text not null,
  status text not null default 'pending' check (status in ('pending','verified','suspended')),
  is_online boolean not null default false,
  last_lat double precision,
  last_lng double precision,
  last_accuracy double precision,
  last_located_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  rider_id uuid not null references public.riders(id),
  status text not null default 'assigned' check (status in ('assigned','accepted','collected','delivered','rejected','cancelled')),
  fee numeric not null default 0,
  reject_reason text,
  rating integer check (rating between 1 and 5),
  assigned_at timestamptz not null default now(),
  accepted_at timestamptz,
  collected_at timestamptz,
  delivered_at timestamptz
);
create unique index if not exists deliveries_one_active_per_order on public.deliveries (order_id) where status in ('assigned','accepted','collected');
create index if not exists deliveries_rider_idx on public.deliveries (rider_id, assigned_at desc);

create table if not exists public.delivery_codes (
  delivery_id uuid primary key references public.deliveries(id) on delete cascade,
  pickup_otp text not null,
  delivery_otp text not null,
  failed_attempts integer not null default 0
);

create table if not exists public.rider_earnings (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.riders(id) on delete cascade,
  delivery_id uuid references public.deliveries(id) on delete set null,
  kind text not null check (kind in ('delivery','bonus','adjustment','payout')),
  amount numeric not null,
  status text not null default 'pending' check (status in ('pending','available','paid')),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists rider_earnings_idx on public.rider_earnings (rider_id, created_at desc);

alter table public.riders enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_codes enable row level security;
alter table public.rider_earnings enable row level security;

drop policy if exists riders_own_read on public.riders;
create policy riders_own_read on public.riders for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists deliveries_read on public.deliveries;
create policy deliveries_read on public.deliveries for select to authenticated using (rider_id = auth.uid() or public.is_admin());
drop policy if exists earnings_read on public.rider_earnings;
create policy earnings_read on public.rider_earnings for select to authenticated using (rider_id = auth.uid() or public.is_admin());
-- delivery_codes: no policies on purpose. Codes are only handed out by the functions below.

grant select on public.riders, public.deliveries, public.rider_earnings to authenticated;
grant all on public.riders, public.deliveries, public.delivery_codes, public.rider_earnings to service_role;

-- 3) Rider registration with a unique 6-digit Rider ID
create or replace function public.register_rider(p_name text, p_phone text, p_residential text, p_operating text, p_vehicle text, p_emergency text, p_id_number text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); code text; tries int := 0;
begin
  if me is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.riders where id = me) then raise exception 'You already registered as a rider.'; end if;
  if length(trim(coalesce(p_name,''))) < 3 or length(trim(coalesce(p_residential,''))) < 2 or length(trim(coalesce(p_operating,''))) < 2
     or length(trim(coalesce(p_emergency,''))) < 7 or length(trim(coalesce(p_id_number,''))) < 5
     or length(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')) < 9 then
    raise exception 'Please fill in every required field correctly.';
  end if;
  loop
    code := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from public.riders where rider_code = code);
    tries := tries + 1;
    if tries > 50 then raise exception 'Could not create a Rider ID. Try again.'; end if;
  end loop;
  insert into public.riders (id, rider_code, full_name, phone, residential_area, operating_area, vehicle, emergency_contact, id_number)
    values (me, code, trim(p_name), trim(p_phone), trim(p_residential), trim(p_operating), nullif(trim(coalesce(p_vehicle,'')),''), trim(p_emergency), trim(p_id_number));
  return code;
end $$;

create or replace function public.admin_set_rider_status(p_rider uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_status not in ('verified','suspended','pending') then raise exception 'Invalid status.'; end if;
  update public.riders set status = p_status, is_online = case when p_status = 'verified' then is_online else false end where id = p_rider;
  perform public.notify_user(p_rider, 'Rider account ' || p_status, case when p_status = 'verified' then 'You can now go online and receive deliveries.' else 'Your rider account status changed.' end, '/rider');
end $$;

create or replace function public.rider_set_online(p_online boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from public.riders where id = auth.uid();
  if not found then raise exception 'You are not registered as a rider.'; end if;
  if r.status <> 'verified' then raise exception 'Your account must be verified by an admin first.'; end if;
  update public.riders set is_online = p_online,
    last_lat = case when p_online then last_lat else null end,
    last_lng = case when p_online then last_lng else null end,
    last_accuracy = case when p_online then last_accuracy else null end,
    last_located_at = case when p_online then last_located_at else null end
    where id = auth.uid();
end $$;

-- Location is only stored while the rider is online or on an active delivery.
create or replace function public.rider_update_location(p_lat double precision, p_lng double precision, p_accuracy double precision)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Invalid location.'; end if;
  select * into r from public.riders where id = auth.uid();
  if not found or r.status <> 'verified' then raise exception 'Not an active rider.'; end if;
  if not r.is_online and not exists (select 1 from public.deliveries where rider_id = auth.uid() and status in ('accepted','collected')) then return; end if;
  update public.riders set last_lat = p_lat, last_lng = p_lng, last_accuracy = p_accuracy, last_located_at = now() where id = auth.uid();
end $$;

-- 4) Seller sets where the rider should collect the item
create or replace function public.seller_set_pickup(p_order uuid, p_location text, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.seller_id <> auth.uid() then raise exception 'Order not found.'; end if;
  if o.delivery_method <> 'uniconnect' then raise exception 'This order does not use UniConnect delivery.'; end if;
  if o.status not in ('accepted','preparing','ready_for_pickup') then raise exception 'The pickup place can no longer be changed.'; end if;
  if length(trim(coalesce(p_location,''))) < 3 then raise exception 'Enter the pickup address.'; end if;
  update public.orders set pickup_location = trim(p_location), pickup_lat = p_lat, pickup_lng = p_lng, updated_at = now() where id = p_order;
end $$;

-- 5) Admin assigns a rider (only verified, online, free riders, and only for PAID orders)
create or replace function public.admin_assign_rider(p_order uuid, p_rider uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o record; r record; d uuid; pct int; fee numeric;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.delivery_method <> 'uniconnect' then raise exception 'This is not a UniConnect delivery order.'; end if;
  if o.status <> 'ready_for_pickup' then raise exception 'The seller must mark the order ready for pickup first.'; end if;
  if o.payment_status <> 'verified' then raise exception 'Payment has not been verified for this order.'; end if;
  if o.pickup_location is null then raise exception 'The seller has not given a pickup address yet.'; end if;
  select * into r from public.riders where id = p_rider for update;
  if not found or r.status <> 'verified' or not r.is_online then raise exception 'That rider is not verified and online.'; end if;
  if exists (select 1 from public.deliveries where rider_id = p_rider and status in ('assigned','accepted','collected')) then
    raise exception 'That rider already has an active delivery.';
  end if;
  pct := public.setting_int('rider_earning_percent', 80);
  fee := round(o.delivery_fee * pct / 100.0);
  insert into public.deliveries (order_id, rider_id, fee) values (p_order, p_rider, fee) returning id into d;
  insert into public.delivery_codes (delivery_id, pickup_otp, delivery_otp)
    values (d, lpad((floor(random() * 900000) + 100000)::int::text, 6, '0'), lpad((floor(random() * 900000) + 100000)::int::text, 6, '0'));
  update public.orders set status = 'rider_assigned', updated_at = now() where id = p_order;
  perform public.log_order_status(p_order, 'rider_assigned', 'Rider ' || r.rider_code);
  perform public.notify_user(p_rider, 'New delivery ' || o.reference, 'Open your rider dashboard to accept or reject.', '/rider');
  perform public.notify_user(o.seller_id, 'Rider assigned to ' || o.reference, 'Your pickup code is on the Seller orders page. Give it to the rider after handing over the item.', '/seller/orders');
  perform public.notify_user(o.buyer_id, 'Rider assigned to ' || o.reference, 'Your delivery code is on the order page. Give it to the rider when you receive the item.', '/orders/' || p_order);
  return d;
end $$;

create or replace function public.rider_respond_delivery(p_delivery uuid, p_accept boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare d record; o record;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  if not found or d.rider_id <> auth.uid() then raise exception 'Delivery not found.'; end if;
  if d.status <> 'assigned' then raise exception 'This delivery was already answered.'; end if;
  select * into o from public.orders where id = d.order_id;
  if p_accept then
    update public.deliveries set status = 'accepted', accepted_at = now() where id = p_delivery;
    perform public.notify_user(o.seller_id, 'Rider accepted ' || o.reference, 'The rider is on the way to collect the item.', '/seller/orders');
  else
    if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Please give a short reason.'; end if;
    update public.deliveries set status = 'rejected', reject_reason = trim(p_reason) where id = p_delivery;
    update public.orders set status = 'ready_for_pickup', updated_at = now() where id = d.order_id;
    perform public.log_order_status(d.order_id, 'ready_for_pickup', 'Rider declined, awaiting reassignment');
    perform public.notify_user(o.seller_id, 'Rider declined ' || o.reference, 'An admin will assign another rider.', '/seller/orders');
  end if;
end $$;

-- Wrong codes are counted and answered with a message (not an error) so the count is really saved.
create or replace function public.rider_check_code(p_delivery uuid, p_kind text, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from public.delivery_codes where delivery_id = p_delivery for update;
  if c.failed_attempts >= 5 then return 'locked'; end if;
  if (case when p_kind = 'pickup' then c.pickup_otp else c.delivery_otp end) <> trim(coalesce(p_code,'')) then
    update public.delivery_codes set failed_attempts = failed_attempts + 1 where delivery_id = p_delivery;
    return 'wrong';
  end if;
  update public.delivery_codes set failed_attempts = 0 where delivery_id = p_delivery;
  return 'ok';
end $$;
revoke execute on function public.rider_check_code(uuid, text, text) from public, anon, authenticated;

create or replace function public.rider_verify_pickup(p_delivery uuid, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare d record; o record; res text;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  if not found or d.rider_id <> auth.uid() then raise exception 'Delivery not found.'; end if;
  if d.status <> 'accepted' then raise exception 'Accept the delivery first.'; end if;
  res := public.rider_check_code(p_delivery, 'pickup', p_code);
  if res <> 'ok' then return res; end if;
  update public.deliveries set status = 'collected', collected_at = now() where id = p_delivery;
  update public.orders set status = 'out_for_delivery', updated_at = now() where id = d.order_id returning * into o;
  perform public.log_order_status(d.order_id, 'out_for_delivery', 'Pickup code verified');
  perform public.notify_user(o.buyer_id, 'Your order is on the way', 'The rider collected ' || o.reference || '.', '/orders/' || d.order_id);
  return 'ok';
end $$;

create or replace function public.finish_delivery(p_delivery uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare d record; o record;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  update public.deliveries set status = 'delivered', delivered_at = now() where id = p_delivery;
  update public.orders set status = 'delivered', updated_at = now() where id = d.order_id returning * into o;
  perform public.log_order_status(d.order_id, 'delivered', p_note);
  insert into public.rider_earnings (rider_id, delivery_id, kind, amount, status, note) values (d.rider_id, p_delivery, 'delivery', d.fee, 'pending', o.reference);
  perform public.notify_user(o.buyer_id, 'Delivered: ' || o.reference, 'Please confirm that you received your item.', '/orders/' || d.order_id);
end $$;
revoke execute on function public.finish_delivery(uuid, text) from public, anon, authenticated;

create or replace function public.rider_verify_delivery(p_delivery uuid, p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare d record; res text;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  if not found or d.rider_id <> auth.uid() then raise exception 'Delivery not found.'; end if;
  if d.status <> 'collected' then raise exception 'Collect the item from the seller first.'; end if;
  res := public.rider_check_code(p_delivery, 'delivery', p_code);
  if res <> 'ok' then return res; end if;
  perform public.finish_delivery(p_delivery, 'Delivery code verified');
  return 'ok';
end $$;

-- Admin alternative for exceptional cases (wrong code lock, phone dead, etc.)
create or replace function public.admin_override_verify(p_delivery uuid, p_step text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if length(trim(coalesce(p_note,''))) < 5 then raise exception 'Write a reason for the override.'; end if;
  select * into d from public.deliveries where id = p_delivery for update;
  if not found then raise exception 'Delivery not found.'; end if;
  if p_step = 'pickup' and d.status in ('assigned','accepted') then
    update public.deliveries set status = 'collected', collected_at = now(), accepted_at = coalesce(accepted_at, now()) where id = p_delivery;
    update public.orders set status = 'out_for_delivery', updated_at = now() where id = d.order_id;
    perform public.log_order_status(d.order_id, 'out_for_delivery', 'Admin override: ' || trim(p_note));
  elsif p_step = 'delivery' and d.status = 'collected' then
    perform public.finish_delivery(p_delivery, 'Admin override: ' || trim(p_note));
  else
    raise exception 'That step cannot be verified now.';
  end if;
end $$;

-- Buyer rates the rider after receiving
create or replace function public.rate_rider(p_order uuid, p_stars integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  update public.deliveries d set rating = p_stars
    from public.orders o where d.order_id = o.id and o.id = p_order and o.buyer_id = auth.uid() and d.status = 'delivered' and d.rating is null;
  if not found then raise exception 'You cannot rate this delivery.'; end if;
end $$;

-- Earnings become available once the buyer confirms receipt
create or replace function public.release_rider_earnings() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'completed' and old.status <> 'completed' then
    update public.rider_earnings set status = 'available'
      where status = 'pending' and delivery_id in (select id from public.deliveries where order_id = new.id);
  end if;
  return new;
end $$;
drop trigger if exists orders_release_earnings on public.orders;
create trigger orders_release_earnings after update of status on public.orders for each row execute function public.release_rider_earnings();

-- Admin ledger entries (bonus, adjustment, payout). Riders can never edit their earnings.
create or replace function public.admin_ledger_entry(p_rider uuid, p_kind text, p_amount numeric, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_kind not in ('bonus','adjustment','payout') then raise exception 'Invalid kind.'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'Enter an amount.'; end if;
  insert into public.rider_earnings (rider_id, kind, amount, status, note)
    values (p_rider, p_kind, case when p_kind = 'payout' then -abs(p_amount) else p_amount end, case when p_kind = 'payout' then 'paid' else 'available' end, p_note);
end $$;

-- 6) What each person may see about a delivery (codes only go to the right person)
create or replace function public.order_delivery_info(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o record; d record; r record; c record; res jsonb;
begin
  select * into o from public.orders where id = p_order;
  if not found or (o.buyer_id <> me and o.seller_id <> me and not public.is_admin()) then return null; end if;
  select * into d from public.deliveries where order_id = p_order and status in ('assigned','accepted','collected','delivered') order by assigned_at desc limit 1;
  if not found then return null; end if;
  select * into r from public.riders where id = d.rider_id;
  select * into c from public.delivery_codes where delivery_id = d.id;
  res := jsonb_build_object(
    'delivery_id', d.id, 'status', d.status, 'rating', d.rating,
    'rider_code', r.rider_code, 'rider_name', split_part(r.full_name, ' ', 1),
    'pickup_otp', case when o.seller_id = me and d.status in ('assigned','accepted') then c.pickup_otp end,
    'delivery_otp', case when o.buyer_id = me and d.status in ('accepted','collected') then c.delivery_otp end
  );
  if d.status in ('accepted','collected') and r.last_located_at is not null then
    res := res || jsonb_build_object('lat', r.last_lat, 'lng', r.last_lng, 'located_at', r.last_located_at, 'accuracy', r.last_accuracy);
  end if;
  return res;
end $$;

-- The rider's own list: no phone numbers, only what is needed to deliver
create or replace function public.rider_deliveries()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'status', d.status, 'fee', d.fee, 'reference', o.reference,
      'item_count', (select coalesce(sum(quantity),0) from public.order_items where order_id = o.id),
      'pickup_location', o.pickup_location, 'pickup_lat', o.pickup_lat, 'pickup_lng', o.pickup_lng,
      'dropoff_location', o.delivery_location, 'dropoff_lat', o.dropoff_lat, 'dropoff_lng', o.dropoff_lng,
      'instructions', o.instructions, 'assigned_at', d.assigned_at, 'delivered_at', d.delivered_at
    ) order by d.assigned_at desc)
    from public.deliveries d join public.orders o on o.id = d.order_id
    where d.rider_id = auth.uid() and d.status <> 'rejected'
  ), '[]'::jsonb);
end $$;

-- 7) New place_order: supports UniConnect delivery, fee and map point
drop function if exists public.place_order(jsonb, text, text, text, text);
create or replace function public.place_order(p_items jsonb, p_method text, p_location text, p_phone text, p_instructions text, p_lat double precision default null, p_lng double precision default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  it record; prod record; ord_id uuid; ref text; seller uuid;
  sellers uuid[] := '{}'; result jsonb := '[]'::jsonb; sub numeric; cur text; fee numeric;
  restricted timestamptz;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_method not in ('seller_delivery','pickup','uniconnect') then raise exception 'Choose a delivery method.'; end if;
  if length(trim(coalesce(p_location,''))) < 3 then raise exception 'Enter a delivery location.'; end if;
  if length(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')) < 9 then raise exception 'Enter a valid contact phone number.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;
  if p_lat is not null and (p_lat not between -90 and 90 or p_lng is null or p_lng not between -180 and 180) then raise exception 'Invalid map location.'; end if;
  fee := case when p_method = 'uniconnect' then public.setting_int('uniconnect_delivery_fee', 5000) else 0 end;

  for it in select (e->>'product_id')::uuid as product_id, greatest((e->>'quantity')::int, 0) as qty from jsonb_array_elements(p_items) e loop
    select * into prod from public.products where id = it.product_id;
    if not found or prod.status <> 'active' then raise exception 'An item in your cart is no longer available.'; end if;
    if prod.seller_id = me then raise exception 'You cannot order your own item (%).', prod.title; end if;
    if it.qty < 1 then raise exception 'Invalid quantity.'; end if;
    if it.qty > prod.stock_quantity then raise exception 'Only % left of "%".', prod.stock_quantity, prod.title; end if;
    select restricted_until into restricted from public.seller_stats where seller_id = prod.seller_id;
    if restricted is not null and restricted > now() then raise exception 'The seller of "%" is temporarily unavailable for new orders.', prod.title; end if;
    if not (prod.seller_id = any(sellers)) then sellers := sellers || prod.seller_id; end if;
  end loop;

  foreach seller in array sellers loop
    sub := 0;
    loop
      ref := 'UC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
      exit when not exists (select 1 from public.orders where reference = ref);
    end loop;
    select currency into cur from public.products where seller_id = seller and id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e) limit 1;
    insert into public.orders (reference, buyer_id, seller_id, delivery_method, delivery_location, contact_phone, instructions, subtotal, delivery_fee, total, currency, dropoff_lat, dropoff_lng)
      values (ref, me, seller, p_method, trim(p_location), trim(p_phone), nullif(trim(coalesce(p_instructions,'')),''), 0, fee, 0, coalesce(cur,'UGX'), p_lat, p_lng)
      returning id into ord_id;
    for it in select (e->>'product_id')::uuid as product_id, (e->>'quantity')::int as qty from jsonb_array_elements(p_items) e loop
      select * into prod from public.products where id = it.product_id;
      if prod.seller_id = seller then
        insert into public.order_items (order_id, product_id, title, unit_price, quantity) values (ord_id, prod.id, prod.title, prod.price, it.qty);
        sub := sub + prod.price * it.qty;
      end if;
    end loop;
    update public.orders set subtotal = sub, total = sub + delivery_fee where id = ord_id;
    perform public.log_order_status(ord_id, 'pending_acceptance', 'Order placed');
    perform public.notify_user(seller, 'New order ' || ref, 'You have a new order to accept or reject.', '/seller/orders');
    result := result || jsonb_build_array(jsonb_build_object('order_id', ord_id, 'reference', ref, 'seller_id', seller));
  end loop;

  delete from public.cart_items where user_id = me and product_id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e);
  return result;
end $$;

grant execute on function public.register_rider(text, text, text, text, text, text, text) to authenticated;
grant execute on function public.admin_set_rider_status(uuid, text) to authenticated;
grant execute on function public.rider_set_online(boolean) to authenticated;
grant execute on function public.rider_update_location(double precision, double precision, double precision) to authenticated;
grant execute on function public.seller_set_pickup(uuid, text, double precision, double precision) to authenticated;
grant execute on function public.admin_assign_rider(uuid, uuid) to authenticated;
grant execute on function public.rider_respond_delivery(uuid, boolean, text) to authenticated;
grant execute on function public.rider_verify_pickup(uuid, text) to authenticated;
grant execute on function public.rider_verify_delivery(uuid, text) to authenticated;
grant execute on function public.admin_override_verify(uuid, text, text) to authenticated;
grant execute on function public.rate_rider(uuid, integer) to authenticated;
grant execute on function public.admin_ledger_entry(uuid, text, numeric, text) to authenticated;
grant execute on function public.order_delivery_info(uuid) to authenticated;
grant execute on function public.rider_deliveries() to authenticated;
grant execute on function public.place_order(jsonb, text, text, text, text, double precision, double precision) to authenticated;
