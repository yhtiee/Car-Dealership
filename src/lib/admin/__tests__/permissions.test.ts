import { describe, expect, it } from "vitest";
import {
	canAccessLocation,
	hasPermission,
	normaliseRole,
	resolvePermissions,
} from "../permissions";

describe("admin RBAC permissions", () => {
	it("normalises legacy 'Owner' role to 'owner'", () => {
		expect(normaliseRole("Owner")).toBe("owner");
		expect(normaliseRole("MANAGER")).toBe("manager");
		expect(normaliseRole("unknown")).toBe("sales");
	});

	it("enforces PRD AD-07 role boundaries", () => {
		const owner = {
			role: "owner" as const,
			permissions: resolvePermissions("owner"),
		};
		const manager = {
			role: "manager" as const,
			permissions: resolvePermissions("manager"),
		};
		const sales = {
			role: "sales" as const,
			permissions: resolvePermissions("sales"),
		};
		const photo = {
			role: "inventory_photo" as const,
			permissions: resolvePermissions("inventory_photo"),
		};

		expect(hasPermission(owner, "team.manage")).toBe(true);
		expect(hasPermission(owner, "locations.manage")).toBe(true);

		expect(hasPermission(manager, "inventory.write_pricing_status")).toBe(true);
		expect(hasPermission(manager, "leads.assign")).toBe(true);
		expect(hasPermission(manager, "team.manage")).toBe(false);
		expect(hasPermission(manager, "integrations.manage")).toBe(false);

		expect(hasPermission(sales, "leads.write")).toBe(true);
		expect(hasPermission(sales, "inventory.read")).toBe(true);
		expect(hasPermission(sales, "inventory.write_details")).toBe(false);
		expect(hasPermission(sales, "inventory.cost_view")).toBe(false);

		expect(hasPermission(photo, "inventory.write_details")).toBe(true);
		expect(hasPermission(photo, "inventory.write_pricing_status")).toBe(false);
		expect(hasPermission(photo, "inventory.delete_archive")).toBe(false);
		expect(hasPermission(photo, "leads.read_all")).toBe(false);
	});

	it("applies per-user grant and revoke overrides for non-owners", () => {
		const perms = resolvePermissions("sales", {
			grant: ["leads.assign"],
			revoke: ["analytics.read"],
		});
		expect(perms).toContain("leads.assign");
		expect(perms).not.toContain("analytics.read");
	});

	it("scopes location access correctly", () => {
		const scoped = {
			role: "sales" as const,
			allLocations: false,
			locationIds: ["loc-1"],
		};
		expect(canAccessLocation(scoped, "loc-1")).toBe(true);
		expect(canAccessLocation(scoped, "loc-2")).toBe(false);
		expect(
			canAccessLocation(
				{ role: "owner", allLocations: false, locationIds: [] },
				"loc-2",
			),
		).toBe(true);
	});
});
