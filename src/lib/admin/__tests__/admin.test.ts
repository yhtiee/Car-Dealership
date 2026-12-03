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
