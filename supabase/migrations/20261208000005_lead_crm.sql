-- CRM hand-off (PRD LD-07): when the lead was delivered to the CRM webhook / ADF inbox.
alter table public.leads
	add column if not exists crm_sent_at timestamptz;

-- Per-vehicle lead counts (PRD LD-06) use the existing idx_leads_vehicle.
-- An early draft of this file created a duplicate; remove it.
drop index if exists public.idx_leads_vehicle_id;
