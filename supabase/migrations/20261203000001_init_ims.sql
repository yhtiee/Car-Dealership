-- Auto Royal Dealership Inventory Management System (IMS)
-- Initial Postgres 17 schema, indexes, and Row-Level Security policies.

create extension if not exists "pgcrypto";

-- 1. Vehicles
create table if not exists public.vehicles (
  id serial primary key,
  stock text not null unique,
  vin text not null default '',
  slug text not null unique,
  year integer not null,
  make text not null,
  model text not null,
  trim text not null default '',
  title text not null,
  full_title text not null,
  price integer not null default 0,
  previous_price integer,
  call_for_price boolean not null default false,
  show_payment_estimate boolean not null default true,
  mileage integer not null default 0,
  body text not null default 'SUV',
  category text not null default 'suv',
  drivetrain text not null default 'AWD',
  transmission text not null default 'Automatic',
  gearbox text not null default 'Automatic',
  fuel text not null default 'Gasoline',
  engine text not null default '',
  economy text not null default '—',
  exterior_color text not null default 'Unspecified',
  interior_color text not null default 'Unspecified',
  title_status text not null default 'Clean',
  status text not null default 'available',
  featured_order integer,
  published boolean not null default true,
  archived boolean not null default false,
  description text not null default '',
  highlights jsonb not null default '[]'::jsonb,
  disclosures jsonb not null default '[]'::jsonb,
  custom_disclosure text not null default '',
  features jsonb not null default '{}'::jsonb,
  classic_vin_override boolean not null default false,
  decoded_fields jsonb not null default '[]'::jsonb,
  decoder_raw jsonb,
  acquisition_cost integer,
  acquisition_source text not null default '',
  internal_notes text not null default '',
  listed_at timestamptz not null default now(),
  sold_at timestamptz,
  sold_price integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vehicles_listing_state
  on public.vehicles (archived, published, status);
create index if not exists idx_vehicles_featured_order
  on public.vehicles (featured_order)
  where featured_order is not null;
create index if not exists idx_vehicles_vin
  on public.vehicles (upper(vin))
  where vin <> '';
create index if not exists idx_vehicles_listed_at
  on public.vehicles (listed_at desc);

-- 2. Vehicle Media (ordered photos & videos)
create table if not exists public.vehicle_media (
  id uuid primary key default gen_random_uuid(),
  vehicle_id integer not null references public.vehicles(id) on delete cascade,
  kind text not null default 'photo',
  photo_key text,
  storage_path text,
  url text,
  external_video_url text,
  name text not null default '',
  mime_type text,
  size_bytes integer,
  width integer,
  height integer,
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_vehicle_media_vehicle_order
  on public.vehicle_media (vehicle_id, sort_order);

-- 3. Vehicle Price History
create table if not exists public.vehicle_price_history (
  id uuid primary key default gen_random_uuid(),
  vehicle_id integer not null references public.vehicles(id) on delete cascade,
  previous_price integer,
  new_price integer not null,
  changed_by text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_vehicle_price_history_vehicle
  on public.vehicle_price_history (vehicle_id, created_at desc);

-- 4. Admin Users
create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  role text not null default 'Owner',
  password_hash text not null,
  two_factor_enabled boolean not null default false,
  two_factor_email text not null,
  backup_code_hashes jsonb not null default '[]'::jsonb,
  session_timeout_minutes integer not null default 30,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. Admin Sessions (revocable server-side sessions)
create table if not exists public.admin_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.admin_users(id) on delete cascade,
  token_hash text not null unique,
  trusted_device boolean not null default false,
  user_agent text,
  ip_address text,
  last_activity_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_sessions_user
  on public.admin_sessions (user_id);

-- 6. Admin OTP Challenges (Email 2FA + step-up verification)
create table if not exists public.admin_otp_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.admin_users(id) on delete cascade,
  email text not null,
  purpose text not null,
  code_hash text not null,
  trusted_device boolean not null default false,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  step_up_token_hash text,
  step_up_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_otp_user_purpose
  on public.admin_otp_challenges (user_id, purpose, created_at desc);

-- 7. Audit Logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_email text not null,
  action text not null,
  vehicle_id integer references public.vehicles(id) on delete set null,
  vehicle_title text,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at
  on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_vehicle
  on public.audit_logs (vehicle_id, created_at desc);

-- 8. Backup & Export Records
create table if not exists public.backup_records (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  scope text not null,
  record_count integer not null default 0,
  actor_email text not null,
  filename text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_backup_records_created_at
  on public.backup_records (created_at desc);

-- 9. Vehicle Analytics Events (real views & inquiries)
create table if not exists public.vehicle_events (
  id bigserial primary key,
  vehicle_id integer not null references public.vehicles(id) on delete cascade,
  event_type text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_vehicle_events_time
  on public.vehicle_events (created_at desc);
create index if not exists idx_vehicle_events_vehicle
  on public.vehicle_events (vehicle_id, event_type, created_at desc);

-- Row-Level Security: Lock down all tables against direct anon/PostgREST access.
-- All application reads/writes go strictly through server-side Drizzle queries.
alter table public.vehicles enable row level security;
alter table public.vehicle_media enable row level security;
alter table public.vehicle_price_history enable row level security;
alter table public.admin_users enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_otp_challenges enable row level security;
alter table public.audit_logs enable row level security;
alter table public.backup_records enable row level security;
alter table public.vehicle_events enable row level security;
