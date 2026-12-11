-- Website spam protection (PRD §12.3): quarantine flags on leads and dealer-level settings.
-- Idempotent: migrate.ts re-runs every file.

alter table public.leads
	add column if not exists is_spam boolean not null default false;
alter table public.leads
	add column if not exists spam_score integer not null default 0;
alter table public.leads
	add column if not exists spam_reasons jsonb not null default '[]'::jsonb;
alter table public.leads
	add column if not exists spam_reviewed_at timestamptz;
alter table public.leads
	add column if not exists spam_reviewed_by text not null default '';

create index if not exists idx_leads_is_spam
	on public.leads (is_spam, created_at desc);

alter table public.dealer_settings
	add column if not exists spam_protection_enabled boolean not null default true;
alter table public.dealer_settings
	add column if not exists spam_flag_disposable_emails boolean not null default true;
alter table public.dealer_settings
	add column if not exists spam_retention_days integer not null default 30;
