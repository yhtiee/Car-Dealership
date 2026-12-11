-- Phase 3 / Milestone 3b: multi-lender financing hub & FS-04 compliance gate (PRD FX-08, FIN-05..07, FS-01..05).
-- Idempotent: migrate.ts re-runs every file on every run.
-- NOTE: Never stores SSN, DOB, bank details, or income documents (PRD FS-01..03).

create table if not exists public.financing_providers (
	id uuid primary key default gen_random_uuid(),
	slug text not null unique,
	display_name text not null,
	-- hosted_redirect | embedded_iframe | soft_pull_widget | routeone | dealertrack | 700credit | cudl | capital_one | custom
	adapter_type text not null default 'hosted_redirect',
	-- full_application | soft_pull_prequal | credit_union | specialty_classic
	category text not null default 'full_application',
	enabled boolean not null default false,
	priority integer not null default 100,
	headline text not null default '',
	description text not null default '',
	cta_label text not null default 'Apply for Financing',
	disclosure_text text not null default '',
	-- Non-secret config: launchUrl, dealerCode, allowedIframeOrigin, sandboxMode, paramMap
	config jsonb not null default '{}'::jsonb,
	-- AES-256-GCM encrypted credentials (optional API/webhook secret)
	encrypted_credentials text not null default '',
	-- Targeting: locationIds, minPrice, maxPrice, minYear, maxMileage, allowedCategories, excludedTitleStatuses
	eligibility jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
create index if not exists idx_financing_providers_active
	on public.financing_providers (enabled, priority asc);
alter table public.financing_providers enable row level security;

-- Auditable 6-point PRD FS-04 compliance sign-off required before enabling any live provider.
create table if not exists public.financing_compliance_signoffs (
	id uuid primary key default gen_random_uuid(),
	provider_id uuid not null references public.financing_providers (id) on delete cascade,
	contract_signed boolean not null default false,
	security_posture_confirmed boolean not null default false,
	privacy_policy_updated boolean not null default false,
	disclosures_counsel_approved boolean not null default false,
	ftc_safeguards_reviewed boolean not null default false,
	sandbox_e2e_tested boolean not null default false,
	notes text not null default '',
	approved_by_user_id uuid not null references public.admin_users (id) on delete restrict,
	approved_by_email text not null,
	approved_at timestamptz not null default now(),
	revoked_at timestamptz
);
create index if not exists idx_financing_signoffs_provider
	on public.financing_compliance_signoffs (provider_id, approved_at desc);
alter table public.financing_compliance_signoffs enable row level security;

-- Zero-PII application handoff correlation log (no SSN/DOB/credit data).
create table if not exists public.financing_handoffs (
	id uuid primary key default gen_random_uuid(),
	handoff_token text not null unique,
	provider_id uuid not null references public.financing_providers (id) on delete cascade,
	vehicle_id integer references public.vehicles (id) on delete set null,
	location_id uuid references public.locations (id) on delete set null,
	lead_id uuid references public.leads (id) on delete set null,
	-- started | submitted | pre_qualified | declined | funded
	status text not null default 'started',
	external_reference_id text not null default '',
	estimated_down_payment integer,
	estimated_term_months integer,
	utm jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);
create index if not exists idx_financing_handoffs_provider
	on public.financing_handoffs (provider_id, created_at desc);
alter table public.financing_handoffs enable row level security;
