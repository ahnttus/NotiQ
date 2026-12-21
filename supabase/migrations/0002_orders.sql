-- Messenger AI Assistant - Orders table with RLS & explicit grants
-- Run this migration in Supabase SQL Editor.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  shipping_address text not null,
  payment_method text not null default 'Cập nhật sau',
  items jsonb not null default '[]'::jsonb,
  total_amount numeric(12, 2) not null default 0 check (total_amount >= 0),
  currency text not null default 'VND',
  note text,
  status text not null default 'pending'
    check (status in ('pending', 'preparing', 'shipping', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_status_created on public.orders(status, created_at desc);
create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_code on public.orders(order_code);

alter table public.orders enable row level security;

drop policy if exists "orders_staff_all" on public.orders;
create policy "orders_staff_all" on public.orders
  for all using (public.is_staff()) with check (public.is_staff());

-- Explicit grants for both backend Worker (service_role) and Dashboard (authenticated via RLS)
grant usage on schema public to service_role, authenticated;
grant all privileges on table public.orders to service_role;
grant select, insert, update, delete on table public.orders to authenticated;
