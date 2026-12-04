-- Auto Royal: website leads (PRD §9). Admin-only: RLS on with no policies,
-- so the public Supabase API cannot read or write it; the app server connects directly.

create table if not exists public.leads (
	id uuid primary key default gen_random_uuid(),
	reference text not null unique,
	type text not null,
	status text not null default 'new',
	name text not null,
	email text not null,
	phone text not null,
	contact_preference text not null default 'call',
	message text not null default '',
	sms_consent boolean not null default false,
	vehicle_id integer references public.vehicles(id) on delete set null,
	vehicle_snapshot jsonb,
	details jsonb not null default '{}'::jsonb,
	source_url text not null default '',
	landing_url text not null default '',
	referrer text not null default '',
	utm jsonb not null default '{}'::jsonb,
	device_type text not null default 'unknown',
	user_agent text not null default '',
	ip_hash text not null default '',
	internal_notes text not null default '',
	notified_at timestamptz,
	notify_error text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index if not exists idx_leads_created_at on public.leads (created_at desc);
create index if not exists idx_leads_status on public.leads (status);
create index if not exists idx_leads_vehicle on public.leads (vehicle_id);
create index if not exists idx_leads_ip_recent on public.leads (ip_hash, created_at desc);

alter table public.leads enable row level security;

-- Expired admin sign-in codes pile up; index the lookups the rate limits use.
create index if not exists idx_admin_otp_user_purpose_created
	on public.admin_otp_challenges (user_id, purpose, created_at desc);
