-- Phase 3 / Milestone 4: In-app CRM email sending & delivery log (Track 5 §4.5.0).
-- Idempotent: migrate.ts re-runs every file on every run.

create table if not exists public.lead_emails (
	id uuid primary key default gen_random_uuid(),
	lead_id uuid not null references public.leads (id) on delete cascade,
	location_id uuid references public.locations (id) on delete set null,
	sent_by_user_id uuid references public.admin_users (id) on delete set null,
	sent_by_email text not null default '',
	to_email text not null,
	reply_to text not null default '',
	subject text not null,
	body_text text not null,
	body_html text not null,
	resend_message_id text not null default '',
	-- sent | delivered | bounced | complained | failed
	status text not null default 'sent',
	error text,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index if not exists idx_lead_emails_lead
	on public.lead_emails (lead_id, created_at desc);
create index if not exists idx_lead_emails_sender_rate
	on public.lead_emails (sent_by_user_id, created_at desc);
alter table public.lead_emails enable row level security;
