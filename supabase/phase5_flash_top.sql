-- =====================================================================
-- UniConnect Phase 5: seller-priced Flash Sales (admin approves sellers)
-- and the Top Selling section (automatic + admin pins).
-- Safe to run more than once. Run AFTER flash_sales.sql and phase1_orders.sql.
-- =====================================================================

-- 1) Which sellers may run flash sales ----------------------------------
create table if not exists public.flash_sellers (
  seller_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','revoked')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null
);
alter table public.flash_sellers enable row level security;
drop policy if exists flash_sellers_read on public.flash_sellers;
create policy flash_sellers_read on public.flash_sellers for select to authenticated
  using (seller_id = auth.uid() or public.is_admin());
revoke all on public.flash_sellers from anon, authenticated;
grant select on public.flash_sellers to authenticated;
grant all on public.flash_sellers to service_role;

-- A seller asks to join flash sales (an admin decides)
create or replace function public.request_flash_access()
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cur text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select status into cur from public.flash_sellers where seller_id = me;
  if cur is null then
    insert into public.flash_sellers (seller_id) values (me);
    cur := 'pending';
  end if;
  return cur;
end $$;
grant execute on function public.request_flash_access() to authenticated;

-- Admin: find sellers by name, phone number or seller ID
create or replace function public.admin_search_sellers(p_q text)
returns table (id uuid, full_name text, phone text, flash_status text)
language plpgsql security definer set search_path = public as $$
declare q text := trim(coalesce(p_q, '')); digits text := regexp_replace(coalesce(p_q, ''), '[^0-9]', '', 'g');
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if length(q) < 2 then return; end if;
  return query
    select p.id, p.full_name::text, p.phone::text, fs.status::text
      from public.profiles p left join public.flash_sellers fs on fs.seller_id = p.id
     where p.full_name ilike '%' || q || '%'
        or p.id::text ilike q || '%'
        or (length(digits) >= 4 and regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g') like '%' || digits || '%')
     order by p.full_name limit 20;
end $$;
grant execute on function public.admin_search_sellers(text) to authenticated;

-- Admin: approve / revoke a seller. Revoking also stops that seller's live sales.
create or replace function public.admin_set_flash_seller(p_seller uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_status not in ('approved','revoked','pending') then raise exception 'Invalid status.'; end if;
  if not exists (select 1 from auth.users where id = p_seller) then raise exception 'Seller not found.'; end if;
  insert into public.flash_sellers (seller_id, status, decided_at, decided_by)
    values (p_seller, p_status, now(), auth.uid())
    on conflict (seller_id) do update set status = excluded.status, decided_at = now(), decided_by = auth.uid();
  if p_status <> 'approved' then
    update public.flash_sales set is_active = false where created_by = p_seller and ends_at > now();
  end if;
  perform public.notify_user(p_seller,
    case p_status when 'approved' then 'You can now run Flash Sales' else 'Flash Sales access changed' end,
    case p_status when 'approved' then 'Open Seller orders, then Flash Sales, to promote your items at your own price.' else 'Your Flash Sales access is not active.' end,
    '/seller/flash');
end $$;
grant execute on function public.admin_set_flash_seller(uuid, text) to authenticated;

-- 2) Seller creates a flash sale for their OWN item, at their OWN price ---
create or replace function public.create_flash_sale(p_product uuid, p_price numeric, p_starts timestamptz, p_ends timestamptz)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pr record; new_id uuid; st timestamptz := coalesce(p_starts, now());
begin
  if me is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.flash_sellers where seller_id = me and status = 'approved') then
    raise exception 'An admin has not approved you for Flash Sales yet.';
  end if;
  select * into pr from public.products where id = p_product;
  if not found or pr.seller_id <> me then raise exception 'You can only promote your own items.'; end if;
  if pr.status <> 'active' then raise exception 'This item is not for sale right now.'; end if;
  if pr.stock_quantity is not null and pr.stock_quantity < 1 then raise exception 'This item is out of stock.'; end if;
  if p_price is null or p_price < 0 or p_price >= pr.price then raise exception 'Your flash price must be lower than the normal price (%).', pr.price; end if;
  if st < now() - interval '10 minutes' then raise exception 'The start time is in the past.'; end if;
  if p_ends is null or p_ends <= st then raise exception 'The end time must be after the start time.'; end if;
  if p_ends > st + interval '7 days' then raise exception 'A flash sale can run for 7 days at most.'; end if;
  if exists (select 1 from public.flash_sales where product_id = p_product and is_active and ends_at > now()) then
    raise exception 'This item already has a flash sale.';
  end if;
  insert into public.flash_sales (product_id, sale_price, starts_at, ends_at, is_active, created_by)
    values (p_product, p_price, st, p_ends, true, me) returning flash_sales.id into new_id;
  return new_id;
end $$;
grant execute on function public.create_flash_sale(uuid, numeric, timestamptz, timestamptz) to authenticated;

create or replace function public.end_flash_sale(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.flash_sales set is_active = false where id = p_id and (created_by = auth.uid() or public.is_admin());
  if not found then raise exception 'Flash sale not found.'; end if;
end $$;
grant execute on function public.end_flash_sale(uuid) to authenticated;

-- A seller can see their own campaigns (everyone sees live ones, admins see all)
drop policy if exists "flash_sales_read" on public.flash_sales;
create policy "flash_sales_read" on public.flash_sales for select to anon, authenticated
using (
  (is_active and starts_at <= now() and ends_at > now())
  or created_by = auth.uid()
  or public.is_admin()
);

-- The admin write policy no longer reads profiles directly (uses the safe helper instead)
drop policy if exists "flash_sales_admin_write" on public.flash_sales;
create policy "flash_sales_admin_write" on public.flash_sales for all to authenticated
using (public.is_admin()) with check (public.is_admin());

-- 3) Top Selling --------------------------------------------------------
create table if not exists public.top_selling_pins (
  product_id uuid primary key references public.products(id) on delete cascade,
  position integer not null default 0,
  pinned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.top_selling_pins enable row level security;
drop policy if exists pins_read on public.top_selling_pins;
create policy pins_read on public.top_selling_pins for select to anon, authenticated using (true);
drop policy if exists pins_admin_write on public.top_selling_pins;
create policy pins_admin_write on public.top_selling_pins for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.top_selling_pins to anon, authenticated;
grant insert, update, delete on public.top_selling_pins to authenticated;
grant all on public.top_selling_pins to service_role;

-- Admin-pinned items first, then items that sold the most in the last N days.
-- Only counts, never any buyer or order details, leave this function.
create or replace function public.top_selling(p_limit integer default 12, p_days integer default 30)
returns table (product_id uuid, units bigint, pinned boolean)
language sql stable security definer set search_path = public as $$
  with sold as (
    select oi.product_id, sum(oi.quantity)::bigint as units
      from public.order_items oi join public.orders o on o.id = oi.order_id
     where o.status in ('delivered','completed') and oi.product_id is not null
       and o.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
     group by oi.product_id
  )
  select p.id, coalesce(s.units, 0)::bigint, (pin.product_id is not null)
    from public.products p
    left join sold s on s.product_id = p.id
    left join public.top_selling_pins pin on pin.product_id = p.id
   where p.status = 'active' and (pin.product_id is not null or s.units > 0)
   order by (pin.product_id is null), pin.position, s.units desc nulls last, p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 12), 30))
$$;
grant execute on function public.top_selling(integer, integer) to anon, authenticated;
