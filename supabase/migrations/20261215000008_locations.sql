-- Phase 3 / Milestone 1: platform foundations + multiple dealership locations (PRD FX-02).
-- Idempotent: migrate.ts re-runs every file on every run.

-- ---------------------------------------------------------------------------
-- 1. Background job runs (cron history + overlap protection via advisory locks)
-- ---------------------------------------------------------------------------
create table if not exists public.job_runs (
	id uuid primary key default gen_random_uuid(),
	job_name text not null,
	-- running | success | failed | skipped
	status text not null default 'running',
	trigger text not null default 'cron',
	summary jsonb not null default '{}'::jsonb,
	error text,
	started_at timestamptz not null default now(),
	finished_at timestamptz
);
create index if not exists idx_job_runs_name_started
	on public.job_runs (job_name, started_at desc);
alter table public.job_runs enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Dealership locations
-- ---------------------------------------------------------------------------
create table if not exists public.locations (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique,
	-- Short store code: Google Vehicle Listings store_code, feeds, DMS mapping.
	code text not null unique,
	name text not null,
	legal_name text not null default '',
	is_primary boolean not null default false,
	is_active boolean not null default true,
	-- Lets the dealer prepare a new lot before it appears on the website.
	is_public boolean not null default true,
	phone text not null default '',
	tel text not null default '',
	sms text not null default '',
	email text not null default '',
	street text not null default '',
	suite text not null default '',
	city text not null default '',
	region text not null default '',
	postal_code text not null default '',
	country text not null default 'US',
	lat double precision,
	lng double precision,
	maps_place_id text not null default '',
	time_zone text not null default 'America/Los_Angeles',
	-- 7 entries, 0 = Sunday: [open, close] in 24h local time, or null when closed.
	hours jsonb not null default '[null,[10,16],[10,16],[10,16],[10,16],[10,16],[10,16]]'::jsonb,
	dealer_licence text not null default '',
	doc_fee_max text not null default '',
	-- Lead alerts for this lot. Empty = global LEAD_NOTIFY_EMAILS / owner email.
	lead_notify_emails text[] not null default '{}',
	seo_title text not null default '',
	seo_description text not null default '',
	about_copy text not null default '',
	sort_order integer not null default 0,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
-- At most one primary location.
create unique index if not exists uq_locations_primary
	on public.locations (is_primary) where is_primary;
create index if not exists idx_locations_active
	on public.locations (is_active, is_public, sort_order);
alter table public.locations enable row level security;

-- Seed the existing Everett flagship (matches src/lib/site.ts) once.
insert into public.locations (
	slug, code, name, legal_name, is_primary, phone, tel, sms, email,
	street, suite, city, region, postal_code, country, lat, lng,
	dealer_licence, doc_fee_max
)
select
	'everett-wa', 'EVR', 'Auto Royal Everett', 'Auto Royal LLC', true,
	'(425) 366-4623', '+14253664623', '+14253664623', 'contact@autoroyalautosales.com',
	'318 SE Everett Mall Way', 'Suite 101', 'Everett', 'WA', '98208', 'US', 47.9096, -122.2268,
	'17836', ''
where not exists (select 1 from public.locations);

-- ---------------------------------------------------------------------------
-- 3. location_id on vehicles, leads, audit logs, dealer settings
-- ---------------------------------------------------------------------------
alter table public.vehicles
	add column if not exists location_id uuid references public.locations (id);
update public.vehicles
	set location_id = (select id from public.locations where is_primary limit 1)
	where location_id is null;
alter table public.vehicles alter column location_id set not null;
create index if not exists idx_vehicles_location
	on public.vehicles (location_id, status, published, archived);

alter table public.leads
	add column if not exists location_id uuid references public.locations (id) on delete set null;
update public.leads l
	set location_id = coalesce(
		(select v.location_id from public.vehicles v where v.id = l.vehicle_id),
		(select id from public.locations where is_primary limit 1)
	)
	where l.location_id is null;
create index if not exists idx_leads_location
	on public.leads (location_id, status, created_at desc);

alter table public.audit_logs
	add column if not exists location_id uuid references public.locations (id) on delete set null;
alter table public.audit_logs
	add column if not exists actor_user_id uuid references public.admin_users (id) on delete set null;
create index if not exists idx_audit_logs_location
	on public.audit_logs (location_id, created_at desc);

-- Optional per-location overrides of dealer settings ('default' row stays global).
alter table public.dealer_settings
	add column if not exists location_id uuid unique references public.locations (id) on delete cascade;

-- ---------------------------------------------------------------------------
-- 4. Safety nets: rows inserted without a location go to the primary lot
--    (raw SQL, old backups, seed scripts). App code sets location_id explicitly.
-- ---------------------------------------------------------------------------
create or replace function public.default_vehicle_location()
returns trigger language plpgsql as $$
begin
	if new.location_id is null then
		select id into new.location_id from public.locations where is_primary limit 1;
	end if;
	return new;
end;
$$;

drop trigger if exists trg_vehicles_default_location on public.vehicles;
create trigger trg_vehicles_default_location
	before insert on public.vehicles
	for each row execute function public.default_vehicle_location();

create or replace function public.default_lead_location()
returns trigger language plpgsql as $$
begin
	if new.location_id is null and new.vehicle_id is not null then
		select location_id into new.location_id from public.vehicles where id = new.vehicle_id;
	end if;
	if new.location_id is null then
		select id into new.location_id from public.locations where is_primary limit 1;
	end if;
	return new;
end;
$$;

drop trigger if exists trg_leads_default_location on public.leads;
create trigger trg_leads_default_location
	before insert on public.leads
	for each row execute function public.default_lead_location();
