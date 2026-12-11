-- Phase 3 / Milestone 6: Dealer Management System (DMS) integration engine (PRD FX-04).
-- Idempotent: migrate.ts re-runs every file on every run.

create table if not exists public.dms_connections (
	id uuid primary key default gen_random_uuid(),
	name text not null,
	location_id uuid references public.locations (id) on delete set null,
	-- Free/easy first: csv_upload | csv_url | webhook_push
	-- Vendor options: dealercenter | frazer | vauto | homenet | dealertrack_dms | cdk | reynolds | tekion
	provider text not null default 'csv_upload',
	enabled boolean not null default false,
	sync_interval_minutes integer not null default 30,
	field_ownership jsonb not null default '{"pricing":"dms_wins","status":"dms_wins","merchandising":"ims_wins"}'::jsonb,
	stale_unit_policy text not null default 'ignore',
	auto_publish_new boolean not null default false,
	column_mapping jsonb not null default '{}'::jsonb,
	config jsonb not null default '{}'::jsonb,
	encrypted_credentials text not null default '',
	webhook_secret_hash text not null default '',
	last_sync_at timestamptz,
	last_sync_status text not null default '',
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
alter table public.dms_connections enable row level security;

create table if not exists public.dms_entity_mappings (
	id uuid primary key default gen_random_uuid(),
	connection_id uuid not null references public.dms_connections (id) on delete cascade,
	vehicle_id integer not null references public.vehicles (id) on delete cascade,
	external_vehicle_id text not null,
	vin text not null default '',
	stock text not null default '',
	last_seen_at timestamptz not null default now(),
	missed_runs integer not null default 0,
	last_payload_hash text not null default '',
	unique (connection_id, external_vehicle_id),
	unique (connection_id, vehicle_id)
);
alter table public.dms_entity_mappings enable row level security;

create table if not exists public.dms_sync_runs (
	id uuid primary key default gen_random_uuid(),
	connection_id uuid references public.dms_connections (id) on delete cascade,
	-- dry_run | live
	mode text not null default 'dry_run',
	-- manual | cron | webhook
	trigger text not null default 'manual',
	-- running | success | partial | failed
	status text not null default 'running',
	created_count integer not null default 0,
	updated_count integer not null default 0,
	unchanged_count integer not null default 0,
	marked_stale_count integer not null default 0,
	conflict_count integer not null default 0,
	error_count integer not null default 0,
	diff_summary jsonb not null default '[]'::jsonb,
	actor_email text not null default '',
	started_at timestamptz not null default now(),
	finished_at timestamptz
);
create index if not exists idx_dms_sync_runs_started
	on public.dms_sync_runs (started_at desc);
alter table public.dms_sync_runs enable row level security;
