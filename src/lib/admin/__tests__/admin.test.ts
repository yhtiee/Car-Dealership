import { describe, expect, it } from "vitest";
import { computeAnalytics } from "#/lib/admin/analytics";
import {
	changeOwnerPassword,
	createOtpChallenge,
	DEMO_ADMIN_EMAIL,
	DEMO_ADMIN_PASSWORD,
	DEMO_BACKUP_CODES,
	validateNewPassword,
	verifyCredentials,
	verifyOtpCode,
} from "#/lib/admin/auth";
import {
	buildInventoryCsv,
	escapeCsvCell,
	parseBackupJson,
	serializeBackup,
} from "#/lib/admin/export";
import { computeHomeDataFromAdmin } from "#/lib/admin/home-sync";
import { createInitialAdminState } from "#/lib/admin/store";
import { decodeVin, SAMPLE_SCAN_VINS } from "#/lib/admin/vin-decoder";

describe("Admin Email 2FA auth", () => {
	it("accepts valid credentials and issues a 6-digit OTP challenge", () => {
		const res = verifyCredentials(DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD);
		expect(res.ok).toBe(true);

		const challenge = createOtpChallenge(DEMO_ADMIN_EMAIL, true, "login", 1000);
		expect(challenge.code).toMatch(/^\d{6}$/);

		expect(verifyOtpCode(challenge, challenge.code, 2000)).toEqual({
			ok: true,
			usedBackupCode: false,
		});
		expect(verifyOtpCode(challenge, "000000", 2000).ok).toBe(false);
		expect(
			verifyOtpCode(challenge, challenge.code, challenge.expiresAt + 1).ok,
		).toBe(false);
	});

	it("accepts one-time backup codes", () => {
		const challenge = createOtpChallenge(DEMO_ADMIN_EMAIL, false, "step_up");
		expect(verifyOtpCode(challenge, DEMO_BACKUP_CODES[0])).toEqual({
			ok: true,
			usedBackupCode: true,
		});
	});

	it("enforces strong password rules and validates current password on change", () => {
		expect(validateNewPassword("short1").ok).toBe(false);
		expect(validateNewPassword("onlyletterslongenough").ok).toBe(false);
		expect(validateNewPassword("RoyalSecure2026!").ok).toBe(true);
		expect(changeOwnerPassword("wrong-current", "RoyalSecure2026!").ok).toBe(
			false,
		);
		expect(
			changeOwnerPassword(DEMO_ADMIN_PASSWORD, "RoyalSecure2026!").ok,
		).toBe(true);
	});
});

describe("Simulated VIN decoder", () => {
	it("decodes known sample VINs accurately", async () => {
		const sample = SAMPLE_SCAN_VINS[0];
		const decoded = await decodeVin(sample.vin);
		expect(decoded).not.toBeNull();
		expect(decoded?.make).toBe(sample.specs.make);
		expect(decoded?.model).toBe(sample.specs.model);
		expect(decoded?.year).toBe(sample.specs.year);
		expect(decoded?.matchedSample).toBe(true);
	});

	it("decodes arbitrary valid 17-char VINs by WMI and rejects invalid ones", async () => {
		const bmw = await decodeVin("WBA53BJ09NCJ12345");
		expect(bmw?.make).toBe("BMW");
		expect(bmw?.year).toBe(2022);

		const invalid = await decodeVin("INVALID-VIN");
		expect(invalid).toBeNull();
	});
});

describe("Admin analytics & homepage sync", () => {
	it("computes live inventory valuation, aging, and health checks", () => {
		const { vehicles } = createInitialAdminState();
		const snap = computeAnalytics(vehicles, "30d");
		expect(snap.activeCount).toBeGreaterThan(0);
		expect(snap.totalActiveValue).toBeGreaterThan(0);
		expect(snap.activitySeries.length).toBe(5);
		expect(snap.categoryBreakdown.length).toBe(6);
	});

	it("excludes sold, draft, and archived vehicles from homepage sync", () => {
		const { vehicles } = createInitialAdminState();
		const target = vehicles.find(
			(v) =>
				v.published &&
				!v.archived &&
				v.status === "available" &&
				v.category === "suv",
		);
		expect(target).toBeDefined();
		if (!target) return;

		const before = computeHomeDataFromAdmin(vehicles);
		const markedSold = vehicles.map((v) =>
			v.id === target.id
				? { ...v, status: "sold" as const, featuredOrder: null }
				: v,
		);
		const after = computeHomeDataFromAdmin(markedSold);
		expect(after.total).toBe(before.total - 1);
		expect(after.featured.some((v) => v.id === target.id)).toBe(false);
	});
});

describe("CSV export & JSON backup round-trip", () => {
	it("escapes commas, quotes, and spreadsheet formula prefixes", () => {
		expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
		expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
	});

	it("exports scoped CSV and round-trips full JSON backup", () => {
		const state = createInitialAdminState();
		const { csv, rowCount } = buildInventoryCsv(
			state.vehicles,
			"active",
			"standard",
		);
		expect(csv.startsWith("\uFEFF")).toBe(true);
		expect(rowCount).toBeGreaterThan(0);

		const serialized = serializeBackup({
			schemaVersion: 1,
			exportedAt: new Date().toISOString(),
			exportedBy: DEMO_ADMIN_EMAIL,
			dealership: "Auto Royal LLC",
			vehicles: state.vehicles,
			auditLog: state.auditLog,
			backupHistory: state.backupHistory,
		});
		const parsed = parseBackupJson(serialized);
		expect(parsed.ok).toBe(true);
		if (parsed.ok) {
			expect(parsed.data.vehicles.length).toBe(state.vehicles.length);
		}
		expect(parseBackupJson('{"bad":true}').ok).toBe(false);
	});
});
