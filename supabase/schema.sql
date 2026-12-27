-- =============================================================================
-- V-CONTROL (NM) — Standalone Tally-Prime-Native Postgres Schema (Supabase)
-- Completely separate from V-CONTROL ELECTRIC.
-- Run this in a BRAND-NEW Supabase project dedicated to V-CONTROL (NM).
-- =============================================================================

-- Staff profiles & role claims (use app_metadata.role in JWT for RLS checks)
create table if not exists public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('owner', 'accounts', 'sales', 'store')),
  pin_hash text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.staff_profiles enable row level security;

create policy "staff read own profile or owner reads all"
on public.staff_profiles for select
to authenticated
using (
  (select auth.uid()) = id
  or (auth.jwt() -> 'app_metadata' ->> 'role') = 'owner'
);

-- Dealers (Tally Prime Sundry Debtors)
create table if not exists public.dealers (
  id uuid primary key default gen_random_uuid(),
  tally_ledger_name text not null unique,
  parent_group text not null default 'Sundry Debtors',
  city text not null default 'Karnataka',
  phone text,
  gstin text,
  opening_balance numeric(14,2) not null default 0,
  closing_balance numeric(14,2) not null default 0,
  due_amount numeric(14,2) not null default 0,
  credit_limit numeric(14,2) not null default 300000,
  credit_days integer not null default 30,
  overdue_days integer not null default 0,
  risk_tier text not null default 'Healthy' check (risk_tier in ('Critical','High','Watch','Healthy')),
  updated_at timestamptz not null default now()
);
alter table public.dealers enable row level security;

create policy "authenticated staff read dealers"
on public.dealers for select
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales'));

create policy "owner and accounts write dealers"
on public.dealers for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'));

-- Stock Items (Tally Prime STOCKITEM + multi-godown BATCHALLOCATIONS.LIST)
create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  tally_stock_name text not null unique,
  sku text,
  category text not null default 'Electrical Goods',
  hsn text,
  base_unit text not null default 'Nos',
  rate numeric(12,2) not null default 0,
  closing_qty numeric(12,3) not null default 0,
  reorder_level numeric(12,3) not null default 20,
  primary_godown text not null default 'Main Godown',
  godown_batches jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.stock_items enable row level security;

create policy "authenticated staff read stock"
on public.stock_items for select
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'));

create policy "owner and store manage stock"
on public.stock_items for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','store','accounts'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','store','accounts'));

-- Tally Vouchers & Import Audit Log
create table if not exists public.tally_vouchers (
  id uuid primary key default gen_random_uuid(),
  voucher_no text not null,
  vch_type text not null,
  vch_date date not null,
  party_ledger text not null,
  amount numeric(14,2) not null default 0,
  items jsonb not null default '[]'::jsonb,
  narration text,
  source_format text not null,
  created_at timestamptz not null default now(),
  unique (voucher_no, vch_type, vch_date)
);
alter table public.tally_vouchers enable row level security;

create policy "owner and accounts manage tally vouchers"
on public.tally_vouchers for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'));

create table if not exists public.tally_imports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  detected_format text not null,
  ledgers_count integer not null default 0,
  stock_items_count integer not null default 0,
  vouchers_count integer not null default 0,
  warnings jsonb not null default '[]'::jsonb,
  imported_by uuid references auth.users(id),
  imported_at timestamptz not null default now()
);
alter table public.tally_imports enable row level security;

create policy "owner accounts store view tally imports"
on public.tally_imports for select
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','store'));

create policy "owner and accounts log tally imports"
on public.tally_imports for insert
to authenticated
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'));

-- 5-Stage Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  dealer_id uuid references public.dealers(id),
  dealer_name text not null,
  items jsonb not null default '[]'::jsonb,
  amount numeric(14,2) not null default 0,
  stage text not null default 'Order Placed'
    check (stage in ('Order Placed','Billed (Tally)','Packed','Dispatch Ready','Delivered')),
  tally_voucher_no text,
  assigned_to uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders enable row level security;

create policy "staff manage orders"
on public.orders for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'));

-- WhatsApp Business Messages (STRICTLY Owner & Accounts only!)
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid references public.dealers(id),
  direction text not null check (direction in ('inbound','outbound')),
  body text not null,
  receipt_status text not null default 'sent' check (receipt_status in ('sent','delivered','read','unread')),
  wa_message_id text unique,
  sent_at timestamptz not null default now()
);
alter table public.whatsapp_messages enable row level security;

create policy "owner and accounts only whatsapp"
on public.whatsapp_messages for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'));

-- Employees: TA / DA / Boarding Allowance & Route Visits
create table if not exists public.employee_visits (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references auth.users(id),
  visit_date date not null default current_date,
  from_place text not null,
  via_place text,
  to_place text not null,
  distance_km numeric(8,2) not null default 0,
  ta_rate numeric(6,2) not null default 4.50,
  da_amount numeric(10,2) not null default 0,
  overnight_stay boolean not null default false,
  boarding_amount numeric(10,2) not null default 0,
  dealers_visited jsonb not null default '[]'::jsonb,
  status text not null default 'Pending Approval' check (status in ('Pending Approval','Approved','Rejected')),
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.employee_visits enable row level security;

create policy "employee sees own visits owner and accounts see all"
on public.employee_visits for select
to authenticated
using (
  (select auth.uid()) = employee_id
  or (auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts')
);

create policy "employee creates own visits"
on public.employee_visits for insert
to authenticated
with check ((select auth.uid()) = employee_id);

create policy "owner and accounts approve visits"
on public.employee_visits for update
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts'));

-- Service Tickets
create table if not exists public.service_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_no text not null unique,
  dealer_name text not null,
  issue text not null,
  priority text not null default 'Medium' check (priority in ('High','Medium','Low')),
  status text not null default 'Open' check (status in ('Open','In Progress','Resolved')),
  assigned_to uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
alter table public.service_tickets enable row level security;

create policy "staff manage service tickets"
on public.service_tickets for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'));

-- Electricians Directory (strictly separate from Dealers)
create table if not exists public.electricians (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  area text not null,
  phone text,
  specialty text,
  loyalty_points integer not null default 0,
  status text not null default 'Active',
  created_at timestamptz not null default now()
);
alter table public.electricians enable row level security;

create policy "staff view electricians"
on public.electricians for select
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales'));

create policy "owner and sales manage electricians"
on public.electricians for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','sales'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','sales'));

-- Planner Calendar
create table if not exists public.planner_events (
  id uuid primary key default gen_random_uuid(),
  event_date date not null,
  event_time time,
  event_type text not null,
  title text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.planner_events enable row level security;

create policy "staff manage planner events"
on public.planner_events for all
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'))
with check ((auth.jwt() -> 'app_metadata' ->> 'role') in ('owner','accounts','sales','store'));

-- Daily Kannada Audio Briefings (08:00 AM IST → auto-clear 11:59 PM IST)
create table if not exists public.daily_briefings (
  id uuid primary key default gen_random_uuid(),
  briefing_date date not null unique default current_date,
  script_kn text not null,
  script_en text not null,
  audio_url text,
  generated_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.daily_briefings enable row level security;

create policy "owner reads daily briefings"
on public.daily_briefings for select
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');
