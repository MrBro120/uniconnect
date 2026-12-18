-- UniConnect: Flash Sales (run once in Supabase > SQL Editor)
-- Adds ONE new table. It does not change any existing table, policy or data.

create table if not exists public.flash_sales (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete cascade,
  sale_price  numeric not null check (sale_price >= 0),
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null,
  is_active   boolean not null default true,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint flash_sales_window check (ends_at > starts_at)
);

create index if not exists flash_sales_live_idx on public.flash_sales (is_active, starts_at, ends_at);

-- A discount must really be a discount.
create or replace function public.flash_sales_check_price() returns trigger
language plpgsql as $$
declare p numeric;
begin
  select price into p from public.products where id = new.product_id;
  if p is null then raise exception 'Product not found'; end if;
  if new.sale_price >= p then raise exception 'Sale price must be lower than the normal price (%).', p; end if;
  return new;
end $$;

drop trigger if exists flash_sales_check_price on public.flash_sales;
create trigger flash_sales_check_price before insert or update on public.flash_sales
  for each row execute function public.flash_sales_check_price();

alter table public.flash_sales enable row level security;

-- Everyone can see LIVE campaigns. Admins can see all of them.
drop policy if exists "flash_sales_read" on public.flash_sales;
create policy "flash_sales_read" on public.flash_sales for select to anon, authenticated
using (
  (is_active and starts_at <= now() and ends_at > now())
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
);

-- Only admins can create, change or delete campaigns.
drop policy if exists "flash_sales_admin_write" on public.flash_sales;
create policy "flash_sales_admin_write" on public.flash_sales for all to authenticated
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));

grant select on public.flash_sales to anon, authenticated;
grant insert, update, delete on public.flash_sales to authenticated;
