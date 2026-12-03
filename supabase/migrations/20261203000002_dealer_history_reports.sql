-- Auto Royal: CARFAX & Approved Vehicle History Report Provider Integration

CREATE TABLE IF NOT EXISTS dealer_settings (
	id TEXT PRIMARY KEY DEFAULT 'default',
	history_report_enabled BOOLEAN NOT NULL DEFAULT FALSE,
	history_report_provider TEXT NOT NULL DEFAULT 'none',
	history_report_provider_name TEXT NOT NULL DEFAULT '',
	history_report_dealer_id TEXT NOT NULL DEFAULT '',
	history_report_partner_code TEXT NOT NULL DEFAULT '',
	history_report_url_template TEXT NOT NULL DEFAULT '',
	history_report_api_key TEXT NOT NULL DEFAULT '',
	updated_by TEXT NOT NULL DEFAULT '',
	updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO dealer_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE vehicles
	ADD COLUMN IF NOT EXISTS history_report_url TEXT NOT NULL DEFAULT '';

ALTER TABLE dealer_settings ENABLE ROW LEVEL SECURITY;
