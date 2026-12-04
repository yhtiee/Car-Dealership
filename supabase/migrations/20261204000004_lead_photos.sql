-- Auto Royal: customer photos on sell / trade-in leads.
-- Photos live in a private Storage bucket; these rows only hold their paths.

alter table public.leads
	add column if not exists photos jsonb not null default '[]'::jsonb;

create table if not exists public.lead_photo_uploads (
	path text primary key,
	draft_id uuid not null,
	ip_hash text not null default '',
	lead_id uuid references public.leads(id) on delete set null,
	created_at timestamptz not null default now()
);

create index if not exists idx_lead_photo_uploads_draft
	on public.lead_photo_uploads (draft_id);
create index if not exists idx_lead_photo_uploads_ip_recent
	on public.lead_photo_uploads (ip_hash, created_at desc);

alter table public.lead_photo_uploads enable row level security;
