-- =====================================================================
-- UniConnect Phase 4: automatic rider matching (nearest online rider),
-- simpler rider sign-up (no area questions), offer timeout.
-- Safe to run more than once. Run AFTER phase1, phase2 and phase3.
-- =====================================================================

insert into public.platform_settings (key, value, description) values
  ('rider_match_radius_km', 5, 'Only riders within this many km of the pickup point are offered a delivery'),
  ('rider_offer_seconds', 90, 'Seconds a rider has to accept an offer before it goes to the next rider')
on conflict (key) do nothing;

-- Riders no longer type the areas they work in: their live location decides.
alter table public.riders alter column residential_area drop not null;
alter table public.riders alter column operating_area drop not null;

drop function if exists public.register_rider(text, text, text, text, text, text, text);
create or replace function public.register_rider(p_name text, p_phone text, p_vehicle text, p_emergency text, p_id_number text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); code text; tries int := 0;
begin
  if me is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.riders where id = me) then raise exception 'You already registered as a rider.'; end if;
  if length(trim(coalesce(p_name,''))) < 3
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
  insert into public.riders (id, rider_code, full_name, phone, vehicle, emergency_contact, id_number)
    values (me, code, trim(p_name), trim(p_phone), nullif(trim(coalesce(p_vehicle,'')),''), trim(p_emergency), trim(p_id_number));
  return code;
end $$;
grant execute on function public.register_rider(text, text, text, text, text) to authenticated;

-- Straight-line distance in km between two GPS points
create or replace function public.geo_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(sqrt(least(1, power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

-- Offer a ready order to the NEAREST eligible rider (internal, not callable by users)
create or replace function public.auto_assign_rider(p_order uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare o record; r record; d uuid; fee numeric; pct int; radius int;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.delivery_method <> 'uniconnect' or o.status <> 'ready_for_pickup' or o.payment_status <> 'verified'
     or o.pickup_location is null or o.pickup_lat is null or o.pickup_lng is null then return null; end if;
  if exists (select 1 from public.deliveries where order_id = p_order and status in ('assigned','accepted','collected')) then return null; end if;
  radius := public.setting_int('rider_match_radius_km', 5);
  select rd.* into r from public.riders rd
   where rd.status = 'verified' and rd.is_online
     and rd.last_lat is not null and rd.last_lng is not null and rd.last_located_at > now() - interval '10 minutes'
     and not exists (select 1 from public.deliveries a where a.rider_id = rd.id and a.status in ('assigned','accepted','collected'))
     and not exists (select 1 from public.deliveries x where x.order_id = p_order and x.rider_id = rd.id and x.status = 'rejected')
     and public.geo_km(rd.last_lat, rd.last_lng, o.pickup_lat, o.pickup_lng) <= radius
   order by public.geo_km(rd.last_lat, rd.last_lng, o.pickup_lat, o.pickup_lng) asc
   limit 1 for update of rd skip locked;
  if not found then return null; end if;
  pct := public.setting_int('rider_earning_percent', 80);
  fee := round(o.delivery_fee * pct / 100.0);
  insert into public.deliveries (order_id, rider_id, fee) values (p_order, r.id, fee) returning id into d;
  insert into public.delivery_codes (delivery_id, pickup_otp, delivery_otp)
    values (d, lpad((floor(random() * 900000) + 100000)::int::text, 6, '0'), lpad((floor(random() * 900000) + 100000)::int::text, 6, '0'));
  update public.orders set status = 'rider_assigned', updated_at = now() where id = p_order;
  perform public.log_order_status(p_order, 'rider_assigned', 'Nearest rider ' || r.rider_code || ' (automatic)');
  perform public.notify_user(r.id, 'New delivery ' || o.reference, 'Open your rider page to accept it.', '/rider');
  perform public.notify_user(o.seller_id, 'Rider found for ' || o.reference, 'Your pickup code is on the Seller orders page. Give it to the rider after handing over the item.', '/seller/orders');
  perform public.notify_user(o.buyer_id, 'Rider found for ' || o.reference, 'Your delivery code is on the order page. Give it to the rider when you receive the item.', '/orders/' || p_order);
  return d;
end $$;
revoke execute on function public.auto_assign_rider(uuid) from public, anon, authenticated;

-- Offers nobody answered in time go to the next nearest rider
create or replace function public.expire_rider_offers()
returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  for d in
    select id, order_id from public.deliveries
     where status = 'assigned' and assigned_at < now() - make_interval(secs => public.setting_int('rider_offer_seconds', 90))
     for update skip locked
  loop
    update public.deliveries set status = 'rejected', reject_reason = 'No response' where id = d.id;
    update public.orders set status = 'ready_for_pickup', updated_at = now() where id = d.order_id and status = 'rider_assigned';
    perform public.auto_assign_rider(d.order_id);
  end loop;
end $$;
revoke execute on function public.expire_rider_offers() from public, anon, authenticated;

-- Orders that were waiting for a rider get offered when one comes online nearby
create or replace function public.match_waiting_orders()
returns void language plpgsql security definer set search_path = public as $$
declare o record;
begin
  for o in select id from public.orders
            where delivery_method = 'uniconnect' and status = 'ready_for_pickup' and payment_status = 'verified'
            order by updated_at limit 20
  loop
    perform public.auto_assign_rider(o.id);
  end loop;
end $$;
revoke execute on function public.match_waiting_orders() from public, anon, authenticated;

-- As soon as an order is ready AND paid AND has a pickup point, find a rider
create or replace function public.orders_auto_assign() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.auto_assign_rider(new.id);
  return null;
end $$;
drop trigger if exists orders_auto_assign on public.orders;
create trigger orders_auto_assign after update on public.orders for each row
  when (new.delivery_method = 'uniconnect' and new.status = 'ready_for_pickup' and new.payment_status = 'verified'
        and (old.status is distinct from new.status or old.payment_status is distinct from new.payment_status
             or old.pickup_lat is distinct from new.pickup_lat or old.pickup_lng is distinct from new.pickup_lng))
  execute function public.orders_auto_assign();

-- Online switch: also looks for waiting orders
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

-- Location update: store it, then expire stale offers and match waiting orders
create or replace function public.rider_update_location(p_lat double precision, p_lng double precision, p_accuracy double precision)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then raise exception 'Invalid location.'; end if;
  select * into r from public.riders where id = auth.uid();
  if not found or r.status <> 'verified' then raise exception 'Not an active rider.'; end if;
  if not r.is_online and not exists (select 1 from public.deliveries where rider_id = auth.uid() and status in ('accepted','collected')) then return; end if;
  update public.riders set last_lat = p_lat, last_lng = p_lng, last_accuracy = p_accuracy, last_located_at = now() where id = auth.uid();
  if r.is_online then
    perform public.expire_rider_offers();
    perform public.match_waiting_orders();
  end if;
end $$;

-- Answering an offer: no reason needed. A decline goes straight to the next nearest rider.
create or replace function public.rider_respond_delivery(p_delivery uuid, p_accept boolean, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare d record; o record;
begin
  select * into d from public.deliveries where id = p_delivery for update;
  if not found or d.rider_id <> auth.uid() then raise exception 'Delivery not found.'; end if;
  if d.status <> 'assigned' then raise exception 'This offer is no longer available.'; end if;
  select * into o from public.orders where id = d.order_id;
  if p_accept then
    update public.deliveries set status = 'accepted', accepted_at = now() where id = p_delivery;
    perform public.notify_user(o.seller_id, 'Rider accepted ' || o.reference, 'The rider is on the way to collect the item.', '/seller/orders');
  else
    update public.deliveries set status = 'rejected', reject_reason = coalesce(nullif(trim(coalesce(p_reason,'')), ''), 'Declined') where id = p_delivery;
    update public.orders set status = 'ready_for_pickup', updated_at = now() where id = d.order_id;
    perform public.log_order_status(d.order_id, 'ready_for_pickup', 'Rider declined, looking for the next rider');
    perform public.auto_assign_rider(d.order_id);
  end if;
end $$;
grant execute on function public.rider_respond_delivery(uuid, boolean, text) to authenticated;

-- The rider's list, now with offer deadline and distance to pickup
create or replace function public.rider_deliveries()
returns jsonb language plpgsql security definer set search_path = public as $$
declare me record;
begin
  perform public.expire_rider_offers();
  select last_lat, last_lng into me from public.riders where id = auth.uid();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'status', d.status, 'fee', d.fee, 'reference', o.reference,
      'item_count', (select coalesce(sum(quantity),0) from public.order_items where order_id = o.id),
      'pickup_location', o.pickup_location, 'pickup_lat', o.pickup_lat, 'pickup_lng', o.pickup_lng,
      'dropoff_location', o.delivery_location, 'dropoff_lat', o.dropoff_lat, 'dropoff_lng', o.dropoff_lng,
      'instructions', o.instructions, 'assigned_at', d.assigned_at, 'delivered_at', d.delivered_at,
      'offer_expires_at', d.assigned_at + make_interval(secs => public.setting_int('rider_offer_seconds', 90)),
      'distance_km', case when me.last_lat is not null and o.pickup_lat is not null
                          then round(public.geo_km(me.last_lat, me.last_lng, o.pickup_lat, o.pickup_lng)::numeric, 1) end
    ) order by d.assigned_at desc)
    from public.deliveries d join public.orders o on o.id = d.order_id
    where d.rider_id = auth.uid() and d.status <> 'rejected'
  ), '[]'::jsonb);
end $$;
grant execute on function public.rider_deliveries() to authenticated;
