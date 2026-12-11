-- Phase 3 / Milestone 3a: online vehicle reservations & refundable Stripe deposits (PRD FX-07).
-- Idempotent: migrate.ts re-runs every file on every run.

-- ---------------------------------------------------------------------------
-- 1. Reservation & deposit policies (global 'default' + optional per-location)
-- ---------------------------------------------------------------------------
create table if not exists public.reservation_policies (
	id text primary key default 'default',
	location_id uuid unique references public.locations (id) on delete cascade,
	enabled boolean not null default false,
	payment_provider text not null default 'stripe',
	-- fixed | percent
	deposit_type text not null default 'fixed',
	deposit_amount_cents integer not null default 50000,
	deposit_percent double precision,
	deposit_min_cents integer not null default 25000,
	deposit_max_cents integer not null default 250000,
	-- Confirmed decision: immediate charge + refundable
	capture_mode text not null default 'charge',
	hold_duration_hours integer not null default 48,
	checkout_lock_minutes integer not null default 15,
	refundable boolean not null default true,
	allow_call_for_price boolean not null default false,
	excluded_categories text[] not null default '{}',
	min_vehicle_price integer not null default 0,
	policy_summary text not null default 'Place a fully refundable deposit to hold this vehicle exclusively for 48 hours while you visit or finalize paperwork.',
	terms_markdown text not null default 'Your deposit holds this vehicle exclusively for the stated hold period and is applied toward the purchase price if you proceed. Deposits are fully refundable upon request before purchase completion.',
	terms_version text not null default '2026-12-v1',
	updated_by text not null default '',
	updated_at timestamptz not null default now()
);
alter table public.reservation_policies enable row level security;

insert into public.reservation_policies (id)
select 'default'
where not exists (select 1 from public.reservation_policies where id = 'default');

-- ---------------------------------------------------------------------------
-- 2. Vehicle reservations with hard database concurrency lock
-- ---------------------------------------------------------------------------
create table if not exists public.vehicle_reservations (
	id uuid primary key default gen_random_uuid(),
	reference text not null unique,
	access_token_hash text not null,
	vehicle_id integer not null references public.vehicles (id) on delete restrict,
	location_id uuid not null references public.locations (id) on delete restrict,
	lead_id uuid references public.leads (id) on delete set null,
	-- pending_payment | active | converted | refunded | released | expired | failed
	status text not null default 'pending_payment',
	customer_name text not null,
	customer_email text not null,
	customer_phone text not null,
	sms_consent boolean not null default false,
	provider text not null default 'stripe',
	provider_checkout_id text unique,
	provider_payment_id text unique,
	amount_cents integer not null,
	currency text not null default 'usd',
	capture_mode text not null default 'charge',
	paid_at timestamptz,
	refunded_cents integer not null default 0,
	refunded_at timestamptz,
	refund_reason text not null default '',
	checkout_expires_at timestamptz not null,
	hold_expires_at timestamptz,
	extended_count integer not null default 0,
	converted_at timestamptz,
	released_at timestamptz,
	terms_version text not null,
	terms_accepted_at timestamptz not null default now(),
	policy_snapshot jsonb not null default '{}'::jsonb,
	vehicle_snapshot jsonb not null default '{}'::jsonb,
	ip_hash text not null default '',
	managed_by_user_id uuid references public.admin_users (id) on delete set null,
	internal_notes text not null default '',
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

-- Prevents two buyers from ever holding or checking out the same vehicle simultaneously.
create unique index if not exists uq_vehicle_reservations_active_lock
	on public.vehicle_reservations (vehicle_id)
	where status in ('pending_payment', 'active');

create index if not exists idx_vehicle_reservations_status_exp
	on public.vehicle_reservations (status, checkout_expires_at, hold_expires_at);
create index if not exists idx_vehicle_reservations_location
	on public.vehicle_reservations (location_id, created_at desc);
alter table public.vehicle_reservations enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Payment webhook idempotency log
-- ---------------------------------------------------------------------------
create table if not exists public.payment_webhook_events (
	provider text not null,
	provider_event_id text not null,
	event_type text not null,
	processed_at timestamptz not null default now(),
	primary key (provider, provider_event_id)
);
alter table public.payment_webhook_events enable row level security;
