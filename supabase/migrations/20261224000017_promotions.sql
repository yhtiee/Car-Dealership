-- Auto Royal: vehicle promotions, 2026-12-16.
--  1. Structured promotions: discount type and amount, optional start date, and
--     "feature on homepage while it runs". The stored price stays the regular price;
--     the promotional price is computed when the vehicle is read.
--  2. Admin notifications (e.g. "promotion ended"), shown on the admin dashboard.

-- 1. Vehicles ---------------------------------------------------------------
alter table public.vehicles
	add column if not exists promo_type text not null default 'other',
	add column if not exists promo_amount integer,
	add column if not exists promo_starts_at timestamptz,
	add column if not exists promo_featured boolean not null default false;

do $$
begin
	if not exists (
		select 1 from pg_constraint where conname = 'vehicles_promo_type_check'
	) then
		alter table public.vehicles
			add constraint vehicles_promo_type_check
			check (promo_type in ('amount', 'percent', 'other'));
	end if;
end $$;

create index if not exists vehicles_promo_expires_idx
	on public.vehicles (promo_expires_at)
	where promo_expires_at is not null;

-- 2. Admin notifications ----------------------------------------------------
create table if not exists public.admin_notifications (
	id uuid primary key default gen_random_uuid(),
	kind text not null,
	title text not null,
	body text not null default '',
	vehicle_id integer references public.vehicles(id) on delete set null,
	metadata jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now(),
	dismissed_at timestamptz
);

create index if not exists admin_notifications_open_idx
	on public.admin_notifications (created_at desc)
	where dismissed_at is null;

alter table public.admin_notifications enable row level security;
