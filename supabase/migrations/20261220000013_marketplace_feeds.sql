-- Phase 3 / Milestone 5: automatic marketplace inventory feeds (PRD FX-05, SEO-10).
-- Idempotent: migrate.ts re-runs every file on every run.

create table if not exists public.marketplace_feeds (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique,
	name text not null,
	-- Free first: google_vehicle_listings | cargurus_free | public_csv | public_json
	-- Paid/partner options: meta_catalog | cars_com | autotrader | edmunds | truecar
	channel text not null,
	enabled boolean not null default false,
	delivery_mode text not null default 'pull_url',
	-- tsv | csv | json
	format text not null default 'csv',
	-- Optional bearer/query token hash; empty = open public feed URL.
	pull_token_hash text not null default '',
	rules jsonb not null default '{}'::jsonb,
	last_generated_at timestamptz,
	last_vehicle_count integer not null default 0,
	last_warning_count integer not null default 0,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
alter table public.marketplace_feeds enable row level security;

create table if not exists public.vehicle_feed_overrides (
	vehicle_id integer not null references public.vehicles (id) on delete cascade,
	feed_id uuid not null references public.marketplace_feeds (id) on delete cascade,
	excluded boolean not null default false,
	custom_price integer,
	custom_title text not null default '',
	updated_at timestamptz not null default now(),
	primary key (vehicle_id, feed_id)
);
alter table public.vehicle_feed_overrides enable row level security;

create table if not exists public.feed_run_logs (
	id uuid primary key default gen_random_uuid(),
	feed_id uuid not null references public.marketplace_feeds (id) on delete cascade,
	trigger text not null default 'pull',
	status text not null default 'success',
	total_candidates integer not null default 0,
	exported_count integer not null default 0,
	skipped_count integer not null default 0,
	validation_issues jsonb not null default '[]'::jsonb,
	duration_ms integer not null default 0,
	error_message text,
	created_at timestamptz not null default now()
);
create index if not exists idx_feed_run_logs_feed
	on public.feed_run_logs (feed_id, created_at desc);
alter table public.feed_run_logs enable row level security;
