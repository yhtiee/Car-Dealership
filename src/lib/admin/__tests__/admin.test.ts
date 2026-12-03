import { describe, expect, it } from "vitest";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import { computeAnalytics } from "#/lib/admin/analytics";
import {
	buildInventoryCsv,
	escapeCsvCell,
	parseBackupJson,
	serializeBackup,
} from "#/lib/admin/export";
import { computeHomeDataFromAdmin } from "#/lib/admin/home-sync";
import { mapNhtsaResult, normaliseMakeName } from "#/lib/admin/nhtsa-mapper";
import {
	DEFAULT_HISTORY_REPORT_CONFIG,
	resolveVehicleHistoryReport,
} from "#/lib/history-report";
import {
	deriveMediaFunctionSecret,
	generateRecoveryBackupCodes,
	generateSecureOtp,
	hashPassword,
	verifyPassword,
} from "#/server/auth/crypto";
import type { AdminVehicle } from "#/types/admin";

function makeSampleAdminVehicles(): AdminVehicle[] {
	return SEED_VEHICLES.slice(0, 12).map((v) => ({
		...v,
		description: `${v.fullTitle} test description`,
		disclosures: [],
		customDisclosure: "",
		media: [],
		previousPrice: null,
		callForPrice: false,
		showPaymentEstimate: true,
		priceHistory: [],
		published: true,
		archived: false,
		soldAt: v.status === "sold" ? v.listedAt : null,
		soldPrice: v.status === "sold" ? v.price : null,
		acquisitionCost: null,
		acquisitionSource: "",
		internalNotes: "",
		updatedAt: v.listedAt,
	}));
}

describe("Server auth crypto", () => {
	it("hashes and verifies passwords with scrypt", () => {
		const hash = hashPassword("autoroyaladmin2026");
		expect(hash.startsWith("scrypt:")).toBe(true);
		expect(verifyPassword("autoroyaladmin2026", hash)).toBe(true);
		expect(verifyPassword("wrong-password", hash)).toBe(false);
	});

	it("generates 6-digit OTPs, formatted recovery codes, and deterministic Edge Function secret", () => {
		expect(generateSecureOtp()).toMatch(/^\d{6}$/);
		const codes = generateRecoveryBackupCodes(5);
		expect(codes).toHaveLength(5);
		for (const c of codes) {
			expect(c).toMatch(/^AR-\d{4}-\d{2}$/);
		}
		expect(deriveMediaFunctionSecret("test-secret")).toBe(
			deriveMediaFunctionSecret("test-secret"),
		);
	});
});

describe("NHTSA vPIC mapper", () => {
	it("normalizes make casing and maps SUV / Hybrid specs", () => {
		expect(normaliseMakeName("TOYOTA")).toBe("Toyota");
		expect(normaliseMakeName("MERCEDES-BENZ")).toBe("Mercedes-Benz");
		expect(normaliseMakeName("BMW")).toBe("BMW");

		const mapped = mapNhtsaResult("JTMRWRFV5MD000002", {
			ModelYear: "2021",
			Make: "TOYOTA",
			Model: "RAV4",
			Trim: "XSE",
			BodyClass: "Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)",
			DriveType: "AWD/All-Wheel Drive",
			FuelTypePrimary: "Gasoline",
			ElectrificationLevel: "Strong HEV (Hybrid Electric Vehicle)",
			TransmissionStyle: "Continuously Variable Transmission (CVT)",
			DisplacementL: "2.5",
			EngineCylinders: "4",
			EngineConfiguration: "In-Line",
			ErrorCode: "0",
		});

		expect(mapped).not.toBeNull();
		expect(mapped?.make).toBe("Toyota");
		expect(mapped?.model).toBe("RAV4");
		expect(mapped?.body).toBe("SUV");
		expect(mapped?.category).toBe("suv");
		expect(mapped?.drivetrain).toBe("AWD");
		expect(mapped?.fuel).toBe("Hybrid");
		expect(mapped?.gearbox).toBe("Automatic");
		expect(mapped?.engine).toContain("2.5L");
	});

	it("maps EVs and returns null for undecodable empty responses", () => {
		const ev = mapNhtsaResult("5YJYGDEE4MF000003", {
			ModelYear: "2021",
			Make: "TESLA",
			Model: "Model Y",
			BodyClass: "Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)",
			DriveType: "AWD/All-Wheel Drive",
			FuelTypePrimary: "Electric",
			ElectrificationLevel: "BEV (Battery Electric Vehicle)",
			ErrorCode: "0",
		});
		expect(ev?.fuel).toBe("Electric");
		expect(ev?.transmission).toBe("Single-speed direct drive");

		expect(mapNhtsaResult("11111111111111111", { ErrorCode: "1" })).toBeNull();
	});
});

describe("Admin analytics & homepage sync", () => {
	it("computes live inventory valuation, aging, and health checks", () => {
		const vehicles = makeSampleAdminVehicles();
		const snap = computeAnalytics(vehicles, "30d");
		expect(snap.activeCount).toBeGreaterThan(0);
		expect(snap.totalActiveValue).toBeGreaterThan(0);
		expect(snap.activitySeries.length).toBe(5);
		expect(snap.categoryBreakdown.length).toBe(6);
	});

	it("excludes sold, draft, and archived vehicles from homepage sync", () => {
		const vehicles = makeSampleAdminVehicles();
		const target = vehicles.find(
			(v) => v.published && !v.archived && v.status === "available",
		);
		expect(target).toBeDefined();
		if (!target) return;

		const markedSold = vehicles.map((v) =>
			v.id === target.id
				? { ...v, status: "sold" as const, featuredOrder: null }
				: v,
		);
		const after = computeHomeDataFromAdmin(markedSold);
		expect(after.featured.some((v) => v.id === target.id)).toBe(false);
	});
});

describe("CSV export & JSON backup round-trip", () => {
	it("escapes commas, quotes, and spreadsheet formula prefixes", () => {
		expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
		expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
	});

	it("exports scoped CSV and round-trips full JSON backup", () => {
		const vehicles = makeSampleAdminVehicles();
		const { csv, rowCount } = buildInventoryCsv(vehicles, "active", "standard");
		expect(csv.startsWith("\uFEFF")).toBe(true);
		expect(rowCount).toBeGreaterThan(0);

		const serialized = serializeBackup({
			schemaVersion: 1,
			exportedAt: new Date().toISOString(),
			exportedBy: "admin@autoroyal.com",
			dealership: "Auto Royal LLC",
			vehicles,
			auditLog: [],
			backupHistory: [],
		});
		const parsed = parseBackupJson(serialized);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.data.vehicles.length).toBe(vehicles.length);
		}
		expect(parseBackupJson('{"bad":true}').ok).toBe(false);
	});
});

describe("CARFAX & approved vehicle history report resolver", () => {
	it("builds authorized CARFAX dealer URLs when CARFAX is connected", () => {
		const report = resolveVehicleHistoryReport(
			{ vin: "1FTFW1E84MFA00001", stock: "STK1059" },
			{
				...DEFAULT_HISTORY_REPORT_CONFIG,
				enabled: true,
				provider: "carfax",
				dealerId: "789012",
				partnerCode: "AR_DEALER",
			},
		);
		expect(report.isAuthorizedDealerReport).toBe(true);
		expect(report.provider).toBe("carfax");
		expect(report.title).toBe("CARFAX Vehicle History Report");
		expect(report.url).toContain("carfax.com/VehicleHistory/p/Report.cfx");
		expect(report.url).toContain("partner=AR_DEALER");
		expect(report.url).toContain("vin=1FTFW1E84MFA00001");
	});

	it("supports AutoCheck, custom URL templates, and per-vehicle direct link overrides", () => {
		const autoCheck = resolveVehicleHistoryReport(
			{ vin: "5YJYGDEE4MF000003", stock: "STK1059" },
			{
				...DEFAULT_HISTORY_REPORT_CONFIG,
				enabled: true,
				provider: "autocheck",
				dealerId: "AC9901",
			},
		);
		expect(autoCheck.provider).toBe("autocheck");
		expect(autoCheck.url).toContain("siteID=AC9901");

		const custom = resolveVehicleHistoryReport(
			{ vin: "5YJYGDEE4MF000003", stock: "STK1059" },
			{
				...DEFAULT_HISTORY_REPORT_CONFIG,
				enabled: true,
				provider: "custom",
				providerName: "Bumper Pro",
				dealerId: "D42",
				urlTemplate:
					"https://reports.bumper.example/vhr?dealer={dealerId}&vin={vin}&stock={stock}",
			},
		);
		expect(custom.title).toBe("Bumper Pro Vehicle History Report");
		expect(custom.url).toBe(
			"https://reports.bumper.example/vhr?dealer=D42&vin=5YJYGDEE4MF000003&stock=STK1059",
		);

		const override = resolveVehicleHistoryReport(
			{
				vin: "5YJYGDEE4MF000003",
				stock: "STK1059",
				historyReportUrl:
					"https://www.carfax.com/VehicleHistory/ar20/custom-token-123",
			},
			DEFAULT_HISTORY_REPORT_CONFIG,
		);
		expect(override.isAuthorizedDealerReport).toBe(true);
		expect(override.source).toBe("vehicle_override");
		expect(override.provider).toBe("carfax");
		expect(override.url).toBe(
			"https://www.carfax.com/VehicleHistory/ar20/custom-token-123",
		);
	});

	it("rejects unsafe URLs and falls back to free NHTSA recall lookup when disconnected", () => {
		const fallback = resolveVehicleHistoryReport(
			{
				vin: "1FTFW1E84MFA00001",
				stock: "STK1059",
				historyReportUrl: "javascript:alert(1)",
			},
			DEFAULT_HISTORY_REPORT_CONFIG,
		);
		expect(fallback.isAuthorizedDealerReport).toBe(false);
		expect(fallback.source).toBe("nhtsa_fallback");
		expect(fallback.url).toBe(
			"https://www.nhtsa.gov/recalls?vin=1FTFW1E84MFA00001",
		);
	});
});
