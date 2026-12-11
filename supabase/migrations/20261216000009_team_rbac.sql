-- Phase 3 / Milestone 2: additional dealership employee accounts & RBAC (PRD FX-03, AD-07).
-- Idempotent: migrate.ts re-runs every file on every run.

-- ---------------------------------------------------------------------------
-- 1. Extend admin_users with normalized roles, status, location scope & overrides
-- ---------------------------------------------------------------------------
update public.admin_users
	set role = lower(role)
	where role <> lower(role);

alter table public.admin_users
	alter column role set default 'owner';

alter table public.admin_users
	add column if not exists status text not null default 'active';
alter table public.admin_users
	add column if not exists all_locations boolean not null default true;
alter table public.admin_users
	add column if not exists permission_overrides jsonb not null default '{}'::jsonb;
alter table public.admin_users
	add column if not exists phone text not null default '';
alter table public.admin_users
	add column if not exists title text not null default '';
alter table public.admin_users
	add column if not exists deactivated_at timestamptz;
alter table public.admin_users
	add column if not exists invited_by uuid references public.admin_users (id) on delete set null;

create index if not exists idx_admin_users_status_role
	on public.admin_users (status, role);

-- ---------------------------------------------------------------------------
-- 2. Per-location access join table (used when admin_users.all_locations = false)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_user_locations (
	user_id uuid not null references public.admin_users (id) on delete cascade,
	location_id uuid not null references public.locations (id) on delete cascade,
	created_at timestamptz not null default now(),
	primary key (user_id, location_id)
);
create index if not exists idx_admin_user_locations_loc
	on public.admin_user_locations (location_id);
alter table public.admin_user_locations enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Staff invitations (single-use hashed token, 48h TTL)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_invitations (
	id uuid primary key default gen_random_uuid(),
	email text not null,
	name text not null,
	role text not null default 'sales',
	title text not null default '',
	all_locations boolean not null default true,
	location_ids uuid[] not null default '{}',
	permission_overrides jsonb not null default '{}'::jsonb,
	token_hash text not null unique,
	invited_by uuid references public.admin_users (id) on delete set null,
	expires_at timestamptz not null,
	accepted_at timestamptz,
	revoked_at timestamptz,
	created_at timestamptz not null default now()
);
create index if not exists idx_admin_invitations_email
	on public.admin_invitations (lower(email), created_at desc);
alter table public.admin_invitations enable row level security;

-- ---------------------------------------------------------------------------
-- 4. Lead assignment & activity actor user FK
-- ---------------------------------------------------------------------------
alter table public.leads
	add column if not exists assigned_to_user_id uuid references public.admin_users (id) on delete set null;
alter table public.leads
	add column if not exists assigned_at timestamptz;
create index if not exists idx_leads_assigned
	on public.leads (assigned_to_user_id, status) where assigned_to_user_id is not null;

alter table public.lead_activities
	add column if not exists actor_user_id uuid references public.admin_users (id) on delete set null;
