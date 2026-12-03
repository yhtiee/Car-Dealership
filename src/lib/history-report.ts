export type HistoryReportProvider =
	| "none"
	| "carfax"
	| "autocheck"
	| "vinaudit"
	| "custom";

export interface DealerHistoryReportConfig {
	enabled: boolean;
	provider: HistoryReportProvider;
	providerName: string;
	dealerId: string;
	partnerCode: string;
	urlTemplate: string;
	hasApiKey: boolean;
	updatedAt?: string;
}

export interface ResolvedVehicleHistoryReport {
	provider: HistoryReportProvider;
	providerLabel: string;
	title: string;
	subtitle: string;
	url: string;
	isAuthorizedDealerReport: boolean;
	source: "vehicle_override" | "dealer_provider" | "nhtsa_fallback";
}

export const DEFAULT_HISTORY_REPORT_CONFIG: DealerHistoryReportConfig = {
	enabled: false,
	provider: "none",
	providerName: "",
	dealerId: "",
	partnerCode: "",
	urlTemplate: "",
	hasApiKey: false,
};

export const HISTORY_PROVIDER_OPTIONS: {
	value: HistoryReportProvider;
	label: string;
	shortLabel: string;
	description: string;
	defaultTemplateHint: string;
}[] = [
	{
		value: "carfax",
		label: "CARFAX Dealer Advantage",
		shortLabel: "CARFAX",
		description:
			"Connect your CARFAX dealer account to link authorized free CARFAX reports directly from every vehicle listing.",
		defaultTemplateHint:
			"https://www.carfax.com/VehicleHistory/p/Report.cfx?partner={partner}&vin={vin}",
	},
	{
		value: "autocheck",
		label: "Experian AutoCheck",
		shortLabel: "AutoCheck",
		description:
			"Connect your AutoCheck Dealer Site ID so shoppers can open authorized AutoCheck reports by VIN.",
		defaultTemplateHint:
			"https://www.autocheck.com/vehiclehistory/?siteID={dealerId}&vin={vin}",
	},
	{
		value: "vinaudit",
		label: "VinAudit (NMVTIS Approved)",
		shortLabel: "VinAudit",
		description:
			"NMVTIS-approved vehicle history reports linked automatically using your VinAudit dealer account.",
		defaultTemplateHint:
			"https://www.vinaudit.com/vehicle-history-report?vin={vin}",
	},
	{
		value: "custom",
		label: "Other Approved Provider",
		shortLabel: "Custom",
		description:
			"Connect any approved NMVTIS or dealer vehicle history report provider with a custom URL template.",
		defaultTemplateHint:
			"https://reports.provider.com/vhr?dealer={dealerId}&vin={vin}",
	},
	{
		value: "none",
		label: "Not connected (NHTSA recall check only)",
		shortLabel: "NHTSA",
		description:
			"Links shoppers to the free federal NHTSA VIN recall lookup and lets them request a dealer report.",
		defaultTemplateHint: "https://www.nhtsa.gov/recalls?vin={vin}",
	},
];

export function isSafeHttpUrl(raw: string | undefined | null): boolean {
	if (!raw) return false;
	const trimmed = raw.trim();
	if (!trimmed) return false;
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === "https:" || parsed.protocol === "http:";
	} catch {
		return false;
	}
}

function interpolateTemplate(
	template: string,
	vars: {
		vin: string;
		stock: string;
		dealerId: string;
		partnerCode: string;
	},
): string | null {
	const raw = template
		.trim()
		.replace(/\{vin\}/gi, encodeURIComponent(vars.vin))
		.replace(/\{stock\}/gi, encodeURIComponent(vars.stock))
		.replace(/\{dealerId\}/gi, encodeURIComponent(vars.dealerId))
		.replace(/\{partner\}/gi, encodeURIComponent(vars.partnerCode));
	return isSafeHttpUrl(raw) ? raw : null;
}

function inferProviderFromUrl(
	url: string,
	fallbackConfig: DealerHistoryReportConfig,
): { provider: HistoryReportProvider; label: string } {
	try {
		const host = new URL(url).hostname.toLowerCase();
		if (host.includes("carfax.com")) {
			return { provider: "carfax", label: "CARFAX" };
		}
		if (host.includes("autocheck.com")) {
			return { provider: "autocheck", label: "AutoCheck" };
		}
		if (host.includes("vinaudit.com")) {
			return { provider: "vinaudit", label: "VinAudit" };
		}
	} catch {
		// Fall through
	}
	if (fallbackConfig.provider === "carfax") {
		return { provider: "carfax", label: "CARFAX" };
	}
	if (fallbackConfig.provider === "autocheck") {
		return { provider: "autocheck", label: "AutoCheck" };
	}
	if (fallbackConfig.provider === "vinaudit") {
		return { provider: "vinaudit", label: "VinAudit" };
	}
	if (fallbackConfig.provider === "custom" && fallbackConfig.providerName) {
		return { provider: "custom", label: fallbackConfig.providerName.trim() };
	}
	return { provider: "custom", label: "Authorized" };
}

export function resolveVehicleHistoryReport(
	vehicle: {
		vin: string;
		stock: string;
		historyReportUrl?: string | null;
	},
	config: DealerHistoryReportConfig = DEFAULT_HISTORY_REPORT_CONFIG,
): ResolvedVehicleHistoryReport {
	const cleanVin = vehicle.vin.trim().toUpperCase();
	const cleanStock = vehicle.stock.trim();

	// 1. Per-vehicle direct authorized report URL (e.g., CARFAX ar20 tokenized link or dealer PDF)
	const rawVehicleUrl = vehicle.historyReportUrl?.trim() ?? "";
	if (rawVehicleUrl && isSafeHttpUrl(rawVehicleUrl)) {
		const directUrl = rawVehicleUrl;
		const inferred = inferProviderFromUrl(directUrl, config);
		const label = inferred.label;
		return {
			provider: inferred.provider,
			providerLabel: label,
			title:
				label === "Authorized"
					? "Vehicle history report"
					: `${label} Vehicle History Report`,
			subtitle: cleanVin
				? `Authorized dealer report · VIN ${cleanVin}`
				: "Authorized dealer vehicle history report",
			url: directUrl,
			isAuthorizedDealerReport: true,
			source: "vehicle_override",
		};
	}

	// 2. Dealer-wide connected provider account (auto-generated from VIN)
	if (config.enabled && config.provider !== "none" && cleanVin) {
		const vars = {
			vin: cleanVin,
			stock: cleanStock,
			dealerId: config.dealerId.trim(),
			partnerCode: config.partnerCode.trim() || config.dealerId.trim(),
		};

		let resolvedUrl: string | null = null;
		let label = "Authorized";

		if (config.urlTemplate.trim()) {
			resolvedUrl = interpolateTemplate(config.urlTemplate, vars);
		}

		if (config.provider === "carfax") {
			label = "CARFAX";
			if (!resolvedUrl) {
				const params = new URLSearchParams();
				params.set("partner", vars.partnerCode || "DVW_1");
				params.set("vin", cleanVin);
				if (vars.dealerId && vars.dealerId !== vars.partnerCode) {
					params.set("dealerId", vars.dealerId);
				}
				resolvedUrl = `https://www.carfax.com/VehicleHistory/p/Report.cfx?${params.toString()}`;
			}
		} else if (config.provider === "autocheck") {
			label = "AutoCheck";
			if (!resolvedUrl) {
				const params = new URLSearchParams();
				if (vars.dealerId) params.set("siteID", vars.dealerId);
				params.set("vin", cleanVin);
				resolvedUrl = `https://www.autocheck.com/vehiclehistory/?${params.toString()}`;
			}
		} else if (config.provider === "vinaudit") {
			label = "VinAudit";
			if (!resolvedUrl) {
				const params = new URLSearchParams();
				params.set("vin", cleanVin);
				if (vars.dealerId) params.set("id", vars.dealerId);
				resolvedUrl = `https://www.vinaudit.com/vehicle-history-report?${params.toString()}`;
			}
		} else if (config.provider === "custom") {
			label = config.providerName.trim() || "Vehicle History";
		}

		if (resolvedUrl && isSafeHttpUrl(resolvedUrl)) {
			return {
				provider: config.provider,
				providerLabel: label,
				title:
					label === "Vehicle History"
						? "Vehicle history report"
						: `${label} Vehicle History Report`,
				subtitle: `Complimentary dealer-authorized report · VIN ${cleanVin}`,
				url: resolvedUrl,
				isAuthorizedDealerReport: true,
				source: "dealer_provider",
			};
		}
	}

	// 3. Fallback: Free federal NHTSA VIN & safety recall check
	return {
		provider: "none",
		providerLabel: "NHTSA",
		title: "Vehicle history report",
		subtitle: cleanVin
			? `Free NHTSA recall check · VIN ${cleanVin}`
			: "Free NHTSA safety & recall lookup",
		url: cleanVin
			? `https://www.nhtsa.gov/recalls?vin=${encodeURIComponent(cleanVin)}`
			: "https://www.nhtsa.gov/recalls",
		isAuthorizedDealerReport: false,
		source: "nhtsa_fallback",
	};
}
