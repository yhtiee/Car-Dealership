-- Built-in CRM (Admin → CRM): activity timeline, follow-ups, appointments, outcomes,
-- speed-to-lead and reply templates. Idempotent: migrate.ts re-runs every file.

create table if not exists public.lead_activities (
	id uuid primary key default gen_random_uuid(),
	lead_id uuid not null references public.leads (id) on delete cascade,
	-- note | call | text | email | status | appointment | follow_up | system
	kind text not null,
	-- reached | voicemail | no_answer | replied | sent (contact kinds only)
	outcome text not null default '',
	body text not null default '',
	actor_email text not null default '',
	created_at timestamptz not null default now()
);
create index if not exists idx_lead_activities_lead
	on public.lead_activities (lead_id, created_at desc);
-- Server-only table: no policies, so the public Supabase API can't read it.
alter table public.lead_activities enable row level security;

alter table public.leads add column if not exists next_follow_up_at timestamptz;
alter table public.leads add column if not exists follow_up_note text not null default '';
alter table public.leads add column if not exists appointment_at timestamptz;
-- scheduled | showed | no_show | cancelled ('' = none)
alter table public.leads add column if not exists appointment_status text not null default '';
alter table public.leads add column if not exists first_contacted_at timestamptz;
alter table public.leads add column if not exists lost_reason text not null default '';
alter table public.leads add column if not exists sold_vehicle_id integer
	references public.vehicles (id) on delete set null;
create index if not exists idx_leads_follow_up
	on public.leads (next_follow_up_at) where next_follow_up_at is not null;
create index if not exists idx_leads_appointment
	on public.leads (appointment_at) where appointment_at is not null;

alter table public.dealer_settings
	add column if not exists reply_templates jsonb not null default '[]'::jsonb;

-- Backfill once: existing internal notes become the first note on the timeline.
insert into public.lead_activities (lead_id, kind, body, created_at)
select l.id, 'note', l.internal_notes, l.updated_at
from public.leads l
where l.internal_notes <> ''
	and not exists (
		select 1 from public.lead_activities a
		where a.lead_id = l.id and a.kind = 'note' and a.body = l.internal_notes
	);

-- Every lead gets a "received" entry so the timeline starts at the enquiry.
insert into public.lead_activities (lead_id, kind, body, created_at)
select l.id, 'system', 'Enquiry received', l.created_at
from public.leads l
where not exists (
	select 1 from public.lead_activities a
	where a.lead_id = l.id and a.kind = 'system' and a.body = 'Enquiry received'
);

-- Leads already worked before the CRM existed count as contacted at their last update.
update public.leads
set first_contacted_at = updated_at
where first_contacted_at is null and status <> 'new';
