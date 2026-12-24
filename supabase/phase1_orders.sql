-- UniConnect Phase 1: stock, cart, orders, seller penalties, contact-info blocking in chat.
-- Safe to run more than once. It only ADDS things (plus one new column on products).
-- It does not touch your existing data, policies or tables other than adding products.stock_quantity.

-- 0) Helper: is the current user an admin?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- 1) Stock on products (existing listings get 1 so they stay buyable)
alter table public.products add column if not exists stock_quantity integer not null default 1;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'products_stock_nonneg') then
    alter table public.products add constraint products_stock_nonneg check (stock_quantity >= 0);
  end if;
end $$;

-- 2) Settings the admin can change (penalty rules)
create table if not exists public.platform_settings (
  key text primary key,
  value integer not null,
  description text
);
insert into public.platform_settings (key, value, description) values
  ('stock_warn_after', 1, 'Unjustified out-of-stock rejections before a warning is issued'),
  ('stock_restrict_after', 3, 'Unjustified out-of-stock rejections before the seller is temporarily restricted'),
  ('stock_restrict_days', 3, 'Days a restriction lasts')
on conflict (key) do nothing;

-- 3) Cart
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0 and quantity <= 99),
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

-- 4) Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  buyer_id uuid not null references auth.users(id),
  seller_id uuid not null references auth.users(id),
  status text not null default 'pending_acceptance'
    check (status in ('pending_acceptance','accepted','rejected','preparing','ready_for_pickup','out_for_delivery','delivered','completed','cancelled','disputed')),
  delivery_method text not null check (delivery_method in ('seller_delivery','pickup')),
  delivery_location text not null,
  contact_phone text not null,
  instructions text,
  subtotal numeric not null,
  delivery_fee numeric not null default 0,
  total numeric not null,
  currency text not null default 'UGX',
  rejection_kind text,
  rejection_reason text,
  stock_reserved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_idx on public.orders (seller_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  title text not null,
  unit_price numeric not null,
  quantity integer not null check (quantity > 0)
);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);

-- 5) Seller performance and penalties
create table if not exists public.seller_stats (
  seller_id uuid primary key references auth.users(id) on delete cascade,
  stock_rejections integer not null default 0,
  warnings integer not null default 0,
  restricted_until timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.seller_penalties (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  kind text not null check (kind in ('warning','restriction','cleared')),
  note text,
  created_at timestamptz not null default now()
);

-- 6) Contact-sharing violations (written by the server only)
create table if not exists public.contact_violations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid,
  reason text,
  created_at timestamptz not null default now()
);

-- 7) Row Level Security
alter table public.platform_settings enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.seller_stats enable row level security;
alter table public.seller_penalties enable row level security;
alter table public.contact_violations enable row level security;

drop policy if exists settings_read on public.platform_settings;
create policy settings_read on public.platform_settings for select to authenticated using (true);
drop policy if exists settings_admin_write on public.platform_settings;
create policy settings_admin_write on public.platform_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists cart_own on public.cart_items;
create policy cart_own on public.cart_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists orders_parties_read on public.orders;
create policy orders_parties_read on public.orders for select to authenticated using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_admin())));

drop policy if exists order_history_read on public.order_status_history;
create policy order_history_read on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid() or public.is_admin())));

drop policy if exists seller_stats_read on public.seller_stats;
create policy seller_stats_read on public.seller_stats for select to authenticated using (seller_id = auth.uid() or public.is_admin());
drop policy if exists seller_penalties_read on public.seller_penalties;
create policy seller_penalties_read on public.seller_penalties for select to authenticated using (seller_id = auth.uid() or public.is_admin());
drop policy if exists contact_violations_admin on public.contact_violations;
create policy contact_violations_admin on public.contact_violations for select to authenticated using (public.is_admin());

grant select on public.platform_settings to authenticated;
grant update on public.platform_settings to authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;
grant select on public.orders, public.order_items, public.order_status_history, public.seller_stats, public.seller_penalties, public.contact_violations to authenticated;
grant all on public.platform_settings, public.cart_items, public.orders, public.order_items, public.order_status_history, public.seller_stats, public.seller_penalties, public.contact_violations to service_role;

-- 8) Notifications helper (never lets a notification problem block an order)
create or replace function public.notify_user(p_user uuid, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, title, body, link) values (p_user, p_title, p_body, p_link);
exception when others then
  raise warning 'notify_user failed: %', sqlerrm;
end $$;

create or replace function public.log_order_status(p_order uuid, p_status text, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into public.order_status_history (order_id, status, note, changed_by) values (p_order, p_status, p_note, auth.uid());
$$;

create or replace function public.setting_int(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce((select value from public.platform_settings where key = p_key), p_default)
$$;

-- 9) Place an order: ALL checks and prices are decided here on the server
create or replace function public.place_order(p_items jsonb, p_method text, p_location text, p_phone text, p_instructions text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  it record; prod record; ord_id uuid; ref text; seller uuid;
  sellers uuid[] := '{}'; result jsonb := '[]'::jsonb; sub numeric; cur text;
  restricted timestamptz;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_method not in ('seller_delivery','pickup') then raise exception 'Choose a delivery method.'; end if;
  if length(trim(coalesce(p_location,''))) < 3 then raise exception 'Enter a delivery location.'; end if;
  if length(regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')) < 9 then raise exception 'Enter a valid contact phone number.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;

  -- validate every line first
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

  -- one order per seller (separate fulfilment)
  foreach seller in array sellers loop
    sub := 0;
    loop
      ref := 'UC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
      exit when not exists (select 1 from public.orders where reference = ref);
    end loop;
    select currency into cur from public.products where seller_id = seller and id in (select (e->>'product_id')::uuid from jsonb_array_elements(p_items) e) limit 1;
    insert into public.orders (reference, buyer_id, seller_id, delivery_method, delivery_location, contact_phone, instructions, subtotal, total, currency)
      values (ref, me, seller, p_method, trim(p_location), trim(p_phone), nullif(trim(coalesce(p_instructions,'')),''), 0, 0, coalesce(cur,'UGX'))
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

-- 10) Seller accepts or rejects
create or replace function public.seller_decide_order(p_order uuid, p_accept boolean, p_reason_kind text, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); o record; li record; prod record;
  cnt int; warn_after int; restrict_after int; restrict_days int;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found or o.seller_id <> me then raise exception 'Order not found.'; end if;
  if o.status <> 'pending_acceptance' then raise exception 'This order has already been handled.'; end if;

  if p_accept then
    for li in select * from public.order_items where order_id = p_order loop
      select * into prod from public.products where id = li.product_id for update;
      if not found or prod.stock_quantity < li.quantity then
        raise exception 'Not enough stock for "%". Reject the order instead.', li.title;
      end if;
    end loop;
    for li in select * from public.order_items where order_id = p_order loop
      update public.products set stock_quantity = stock_quantity - li.quantity,
        status = case when stock_quantity - li.quantity <= 0 and status = 'active' then 'sold' else status end
        where id = li.product_id;
    end loop;
    update public.orders set status = 'accepted', stock_reserved = true, updated_at = now() where id = p_order;
    perform public.log_order_status(p_order, 'accepted', null);
    perform public.notify_user(o.buyer_id, 'Order ' || o.reference || ' accepted', 'The seller accepted your order.', '/orders/' || p_order);
    return;
  end if;

  if p_reason_kind not in ('out_of_stock','buyer_request','technical','other') then raise exception 'Choose a reason.'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Please write a short reason.'; end if;
  update public.orders set status = 'rejected', rejection_kind = p_reason_kind, rejection_reason = trim(p_reason), updated_at = now() where id = p_order;
  perform public.log_order_status(p_order, 'rejected', p_reason_kind || ': ' || trim(p_reason));
  perform public.notify_user(o.buyer_id, 'Order ' || o.reference || ' rejected', 'The seller could not fulfil your order: ' || trim(p_reason), '/orders/' || p_order);

  -- Only an unjustified "advertised product was not available" counts against the seller.
  if p_reason_kind = 'out_of_stock' then
    update public.products set stock_quantity = 0, status = 'sold'
      where id in (select product_id from public.order_items where order_id = p_order) and status = 'active';
    insert into public.seller_stats (seller_id, stock_rejections) values (me, 1)
      on conflict (seller_id) do update set stock_rejections = public.seller_stats.stock_rejections + 1, updated_at = now();
    select stock_rejections into cnt from public.seller_stats where seller_id = me;
    warn_after := public.setting_int('stock_warn_after', 1);
    restrict_after := public.setting_int('stock_restrict_after', 3);
    restrict_days := public.setting_int('stock_restrict_days', 3);
    if cnt >= restrict_after then
      update public.seller_stats set restricted_until = now() + make_interval(days => restrict_days), updated_at = now() where seller_id = me;
      insert into public.seller_penalties (seller_id, order_id, kind, note) values (me, p_order, 'restriction', 'Repeated out-of-stock rejections (' || cnt || ')');
      perform public.notify_user(me, 'Account restricted', 'Repeated out-of-stock rejections. New orders are paused for ' || restrict_days || ' days.', '/seller/orders');
    elsif cnt >= warn_after then
      update public.seller_stats set warnings = warnings + 1, updated_at = now() where seller_id = me;
      insert into public.seller_penalties (seller_id, order_id, kind, note) values (me, p_order, 'warning', 'Out-of-stock rejection (' || cnt || ')');
      perform public.notify_user(me, 'Warning: item out of stock', 'Please keep your stock accurate. Repeated cases lead to restrictions.', '/seller/orders');
    end if;
  end if;
end $$;

-- 11) Controlled status changes (no arbitrary jumps)
create or replace function public.advance_order(p_order uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); o record; li record; ok boolean := false; who text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found.'; end if;

  if o.seller_id = me then
    who := 'seller';
    ok := (o.status = 'accepted' and p_status in ('preparing','ready_for_pickup'))
       or (o.status = 'preparing' and p_status = 'ready_for_pickup')
       or (o.status = 'ready_for_pickup' and p_status = 'out_for_delivery' and o.delivery_method = 'seller_delivery')
       or (o.status = 'ready_for_pickup' and p_status = 'delivered' and o.delivery_method = 'pickup')
       or (o.status = 'out_for_delivery' and p_status = 'delivered');
  end if;
  if not ok and o.buyer_id = me then
    who := 'buyer';
    ok := (o.status = 'delivered' and p_status = 'completed')
       or (o.status in ('pending_acceptance','accepted') and p_status = 'cancelled')
       or (o.status in ('delivered','out_for_delivery','ready_for_pickup') and p_status = 'disputed');
  end if;
  if not ok and public.is_admin() then
    who := 'admin';
    ok := p_status in ('cancelled','disputed','completed') and o.status not in ('completed','cancelled','rejected');
  end if;
  if not ok then raise exception 'That change is not allowed for this order.'; end if;

  if p_status = 'cancelled' and o.stock_reserved then
    for li in select * from public.order_items where order_id = p_order loop
      update public.products set stock_quantity = stock_quantity + li.quantity,
        status = case when status = 'sold' then 'active' else status end where id = li.product_id;
    end loop;
    update public.orders set stock_reserved = false where id = p_order;
  end if;

  update public.orders set status = p_status, updated_at = now() where id = p_order;
  perform public.log_order_status(p_order, p_status, 'by ' || who);
  perform public.notify_user(case when who = 'seller' then o.buyer_id else o.seller_id end,
    'Order ' || o.reference || ': ' || replace(p_status, '_', ' '), 'The order status changed.',
    case when who = 'seller' then '/orders/' || p_order else '/seller/orders' end);
end $$;

-- 12) Admin override of penalties
create or replace function public.admin_clear_penalty(p_seller uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  update public.seller_stats set stock_rejections = 0, warnings = 0, restricted_until = null, updated_at = now() where seller_id = p_seller;
  insert into public.seller_penalties (seller_id, kind, note) values (p_seller, 'cleared', 'Cleared by an administrator');
  perform public.notify_user(p_seller, 'Penalties cleared', 'An administrator cleared your penalties.', '/seller/orders');
end $$;

grant execute on function public.place_order(jsonb, text, text, text, text) to authenticated;
grant execute on function public.seller_decide_order(uuid, boolean, text, text) to authenticated;
grant execute on function public.advance_order(uuid, text) to authenticated;
grant execute on function public.admin_clear_penalty(uuid) to authenticated;
grant execute on function public.setting_int(text, integer) to authenticated;
revoke execute on function public.notify_user(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.log_order_status(uuid, text, text) from public, anon, authenticated;

-- 13) Chat protection: block phone numbers, emails, links and chat apps on the server
create or replace function public.contains_contact_info(p_text text) returns boolean
language plpgsql immutable as $$
declare t text := lower(coalesce(p_text, ''));
begin
  if t = '' then return false; end if;
  -- spoken digits -> digits
  t := regexp_replace(t, '\mzero\M|\moh\M', '0', 'g');
  t := regexp_replace(t, '\mone\M', '1', 'g');
  t := regexp_replace(t, '\mtwo\M', '2', 'g');
  t := regexp_replace(t, '\mthree\M', '3', 'g');
  t := regexp_replace(t, '\mfour\M', '4', 'g');
  t := regexp_replace(t, '\mfive\M', '5', 'g');
  t := regexp_replace(t, '\msix\M', '6', 'g');
  t := regexp_replace(t, '\mseven\M', '7', 'g');
  t := regexp_replace(t, '\meight\M', '8', 'g');
  t := regexp_replace(t, '\mnine\M', '9', 'g');
  if t ~ '[a-z0-9._%+-]+\s?(@|\(at\)|\[at\])\s?[a-z0-9-]+\s?(\.|\(dot\)|\[dot\])\s?[a-z]{2,}' then return true; end if;
  if t ~ '(https?://|www\.)' then return true; end if;
  if t ~ '[a-z0-9-]+\.(com|net|org|co|ug|me|io|app|xyz|info)(/|\M)' then return true; end if;
  if t ~ '(whatsapp|whats app|wa\.me|telegram|t\.me|signal app|imo app|instagram|facebook|snapchat|tiktok)' then return true; end if;
  if t ~ '(^|[^a-z0-9])@[a-z0-9_.]{3,}' then return true; end if;
  -- a run of digits and separators holding 9 or more digits (phone number)
  if exists (
    select 1 from regexp_matches(t, '(\+?[0-9][0-9 ._()/-]{7,}[0-9])', 'g') m
    where length(regexp_replace(m[1], '[^0-9]', '', 'g')) >= 9
  ) then return true; end if;
  return false;
end $$;

create or replace function public.block_contact_info() returns trigger
language plpgsql as $$
begin
  if public.contains_contact_info(new.body) then
    raise exception 'contact_info_blocked' using errcode = 'P0001';
  end if;
  return new;
end $$;

do $$ begin
  if to_regclass('public.messages') is not null then
    drop trigger if exists messages_block_contact on public.messages;
    create trigger messages_block_contact before insert on public.messages
      for each row execute function public.block_contact_info();
  end if;
end $$;
