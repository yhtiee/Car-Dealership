import { eq } from "drizzle-orm";
import {
	DEFAULT_HISTORY_REPORT_CONFIG,
	type DealerHistoryReportConfig,
	type HistoryReportProvider,
} from "#/lib/history-report";
import { DEFAULT_SPAM_SETTINGS, type DealerSpamSettings } from "#/lib/spam";
import { getDb, withDbRetry } from "#/server/db";
import { dealerSettingsTable } from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";
import { isTurnstileServerConfigured } from "#/server/leads/turnstile";

const SETTINGS_CACHE_TTL_MS = 60_000;
let cachedDealerConfig: {
	data: DealerHistoryReportConfig;
	expiresAt: number;
} | null = null;
let cachedSpamSettings: {
	data: DealerSpamSettings;
	expiresAt: number;
} | null = null;

export function invalidateDealerSettingsCache(): void {
	cachedDealerConfig = null;
	cachedSpamSettings = null;
}

function normaliseProvider(raw: string): HistoryReportProvider {
	if (
		raw === "carfax" ||
		raw === "autocheck" ||
		raw === "vinaudit" ||
		raw === "custom"
	) {
		return raw;
	}
	return "none";
}

export async function getDealerHistoryReportConfig(): Promise<DealerHistoryReportConfig> {
	if (!hasDatabaseUrl()) {
		return DEFAULT_HISTORY_REPORT_CONFIG;
	}
	const now = Date.now();
	if (cachedDealerConfig && cachedDealerConfig.expiresAt > now) {
		return cachedDealerConfig.data;
	}

	const db = getDb();
	const rows = await withDbRetry(() =>
		db
			.select()
			.from(dealerSettingsTable)
			.where(eq(dealerSettingsTable.id, "default"))
			.limit(1),
	);

	const row = rows[0];
	const config: DealerHistoryReportConfig = row
		? {
				enabled: row.historyReportEnabled,
				provider: normaliseProvider(row.historyReportProvider),
				providerName: row.historyReportProviderName,
				dealerId: row.historyReportDealerId,
				partnerCode: row.historyReportPartnerCode,
				urlTemplate: row.historyReportUrlTemplate,
				hasApiKey: Boolean(row.historyReportApiKey?.trim()),
				updatedAt: row.updatedAt.toISOString(),
			}
		: DEFAULT_HISTORY_REPORT_CONFIG;

	cachedDealerConfig = {
		data: config,
		expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS,
	};
	return config;
}

export async function getDealerSpamSettings(): Promise<DealerSpamSettings> {
	const turnstileConfigured = isTurnstileServerConfigured();
	if (!hasDatabaseUrl()) {
		return { ...DEFAULT_SPAM_SETTINGS, turnstileConfigured };
	}
	const now = Date.now();
	if (cachedSpamSettings && cachedSpamSettings.expiresAt > now) {
		return cachedSpamSettings.data;
	}

	const db = getDb();
	const rows = await withDbRetry(() =>
		db
			.select({
				spamProtectionEnabled: dealerSettingsTable.spamProtectionEnabled,
				spamFlagDisposableEmails: dealerSettingsTable.spamFlagDisposableEmails,
				spamRetentionDays: dealerSettingsTable.spamRetentionDays,
				updatedAt: dealerSettingsTable.updatedAt,
			})
			.from(dealerSettingsTable)
			.where(eq(dealerSettingsTable.id, "default"))
			.limit(1),
	);

	const row = rows[0];
	const settings: DealerSpamSettings = row
		? {
				enabled: row.spamProtectionEnabled,
				flagDisposableEmails: row.spamFlagDisposableEmails,
				retentionDays: row.spamRetentionDays,
				turnstileConfigured,
				updatedAt: row.updatedAt.toISOString(),
			}
		: { ...DEFAULT_SPAM_SETTINGS, turnstileConfigured };

	cachedSpamSettings = {
		data: settings,
		expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS,
	};
	return settings;
}
