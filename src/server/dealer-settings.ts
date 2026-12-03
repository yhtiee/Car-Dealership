import { eq } from "drizzle-orm";
import {
	DEFAULT_HISTORY_REPORT_CONFIG,
	type DealerHistoryReportConfig,
	type HistoryReportProvider,
} from "#/lib/history-report";
import { getDb, withDbRetry } from "#/server/db";
import { dealerSettingsTable } from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";

const SETTINGS_CACHE_TTL_MS = 2_000;
let cachedDealerConfig: {
	data: DealerHistoryReportConfig;
	expiresAt: number;
} | null = null;

export function invalidateDealerSettingsCache(): void {
	cachedDealerConfig = null;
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
