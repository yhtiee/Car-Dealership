-- Auto Royal: client revision list (second review), 2026-12-15.
--  1. Per-vehicle warranty / FTC Buyers Guide and promotional offer fields.
--  2. Separate, optional marketing consents on leads (email / SMS) with proof of wording.
--  3. Automatic backup snapshots (compressed JSON kept in the database).
--  4. Documentary service fee cap on the primary location ($200, per the dealership).

-- 1. Vehicles ---------------------------------------------------------------
alter table public.vehicles
	add column if not exists warranty_type text not null default 'as_is',
	add column if not exists warranty_details text not null default '',
	add column if not exists buyers_guide_url text not null default '',
	add column if not exists promo_label text not null default '',
	add column if not exists promo_conditions text not null default '',
	add column if not exists promo_expires_at timestamptz;

-- 2. Lead consent -----------------------------------------------------------
alter table public.leads
	add column if not exists marketing_email_consent boolean not null default false,
	add column if not exists marketing_sms_consent boolean not null default false,
	add column if not exists consent_text jsonb not null default '{}'::jsonb,
	add column if not exists consent_captured_at timestamptz,
	add column if not exists marketing_opted_out_at timestamptz;

-- Opt-outs are per contact, not per lead: an unsubscribe applies to every lead with that email / phone.
create table if not exists public.marketing_opt_outs (
	id uuid primary key default gen_random_uuid(),
	channel text not null check (channel in ('email', 'sms')),
	address text not null,
	source text not null default '',
	created_at timestamptz not null default now(),
	unique (channel, address)
);
alter table public.marketing_opt_outs enable row level security;

-- 3. Automatic backups ------------------------------------------------------
create table if not exists public.backup_snapshots (
	id uuid primary key default gen_random_uuid(),
	trigger text not null default 'cron',
	filename text not null,
	record_counts jsonb not null default '{}'::jsonb,
	size_bytes integer not null default 0,
	payload_gzip bytea not null,
	created_at timestamptz not null default now()
);
create index if not exists idx_backup_snapshots_created
	on public.backup_snapshots (created_at desc);
alter table public.backup_snapshots enable row level security;

-- 4. Doc fee ----------------------------------------------------------------
update public.locations set doc_fee_max = '200' where doc_fee_max = '';
