-- Messenger AI Assistant - Initial Schema with RLS
-- Apply this migration in Supabase SQL Editor or via `supabase db push`.

create extension if not exists "pgcrypto";

-- Helper: admin check based on Supabase auth.users / admin_users table
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'agent' check (role in ('admin', 'agent')),
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid()
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = auth.uid() and role = 'admin'
  );
$$;

-- 1. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  page_id text not null,
  psid text not null,
  display_name text,
  created_at timestamptz not null default now(),
  unique (page_id, psid)
);

-- 2. Conversations
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  status text not null default 'bot_active'
    check (status in ('bot_active', 'human_active', 'closed')),
  assigned_to uuid references auth.users(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_conversations_customer on public.conversations(customer_id);
create index if not exists idx_conversations_status_last on public.conversations(status, last_message_at desc);

-- 3. Messages
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  text text not null,
  meta_message_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (meta_message_id)
);

create index if not exists idx_messages_conversation_created on public.messages(conversation_id, created_at desc);

-- 4. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  price numeric(12, 2) not null default 0 check (price >= 0),
  currency text not null default 'VND',
  stock_status text not null default 'in_stock'
    check (stock_status in ('in_stock', 'low_stock', 'out_of_stock')),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_products_active on public.products(is_active);

-- 5. Knowledge Base (FAQ / Policies)
create table if not exists public.knowledge_base (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  category text not null default 'faq',
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_kb_active_category on public.knowledge_base(is_active, category);

-- 6. Bot Settings (singleton row id = 1)
create table if not exists public.bot_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  model text not null default 'gemini-3.5-flash-lite',
  system_prompt text not null default 'You are a customer-support assistant for a Facebook Page. Reply in Vietnamese by default. Use only the product, price, inventory, and policy data provided by the backend. Never invent prices, stock, discounts, delivery dates, payment status, or order status. Escalate complaints, disputes, and payment issues to a human agent.',
  max_reply_chars integer not null default 1200 check (max_reply_chars between 100 and 2000),
  updated_at timestamptz not null default now()
);

-- 7. Handoffs
create table if not exists public.handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_handoffs_status on public.handoffs(status, created_at desc);

-- 8. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);

-- Enable Row Level Security on ALL tables
alter table public.admin_users enable row level security;
alter table public.customers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.products enable row level security;
alter table public.knowledge_base enable row level security;
alter table public.bot_settings enable row level security;
alter table public.handoffs enable row level security;
alter table public.audit_logs enable row level security;

-- Note: Cloudflare Worker uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS.
-- Browser clients only access rows allowed by these policies.

-- admin_users policies
drop policy if exists "admin_users_select_self" on public.admin_users;
create policy "admin_users_select_self" on public.admin_users
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "admin_users_manage_admin" on public.admin_users;
create policy "admin_users_manage_admin" on public.admin_users
  for all using (public.is_admin()) with check (public.is_admin());

-- customers policies
drop policy if exists "customers_staff_select" on public.customers;
create policy "customers_staff_select" on public.customers
  for select using (public.is_staff());

-- conversations policies
drop policy if exists "conversations_staff_all" on public.conversations;
create policy "conversations_staff_all" on public.conversations
  for all using (public.is_staff()) with check (public.is_staff());

-- messages policies
drop policy if exists "messages_staff_select" on public.messages;
create policy "messages_staff_select" on public.messages
  for select using (public.is_staff());

drop policy if exists "messages_staff_insert" on public.messages;
create policy "messages_staff_insert" on public.messages
  for insert with check (public.is_staff());

-- products policies
drop policy if exists "products_staff_select" on public.products;
create policy "products_staff_select" on public.products
  for select using (public.is_staff());

drop policy if exists "products_admin_write" on public.products;
create policy "products_admin_write" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

-- knowledge_base policies
drop policy if exists "kb_staff_select" on public.knowledge_base;
create policy "kb_staff_select" on public.knowledge_base
  for select using (public.is_staff());

drop policy if exists "kb_admin_write" on public.knowledge_base;
create policy "kb_admin_write" on public.knowledge_base
  for all using (public.is_admin()) with check (public.is_admin());

-- bot_settings policies
drop policy if exists "bot_settings_staff_select" on public.bot_settings;
create policy "bot_settings_staff_select" on public.bot_settings
  for select using (public.is_staff());

drop policy if exists "bot_settings_admin_write" on public.bot_settings;
create policy "bot_settings_admin_write" on public.bot_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- handoffs policies
drop policy if exists "handoffs_staff_all" on public.handoffs;
create policy "handoffs_staff_all" on public.handoffs
  for all using (public.is_staff()) with check (public.is_staff());

-- audit_logs policies (append-only for staff, readable by admins)
drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
  for select using (public.is_admin());

drop policy if exists "audit_logs_staff_insert" on public.audit_logs;
create policy "audit_logs_staff_insert" on public.audit_logs
  for insert with check (public.is_staff());

-- Explicit grants for service_role (backend Worker) and authenticated (Dashboard via RLS)
grant usage on schema public to service_role, authenticated;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
