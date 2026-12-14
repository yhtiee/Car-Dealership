/**
 * Role-based access control for Auto Royal Admin (PRD FX-03, AD-07).
 * Shared between server guards and browser UI (nav visibility, disabled buttons).
 * Always enforced on the server via `requirePermission()`.
 */

export const ADMIN_ROLES = [
	"owner",
	"manager",
	"sales",
	"inventory_photo",
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_USER_STATUSES = ["active", "suspended"] as const;
export type AdminUserStatus = (typeof ADMIN_USER_STATUSES)[number];

export const ROLE_LABELS: Record<AdminRole, string> = {
	owner: "Owner",
	manager: "Manager",
	sales: "Sales",
	inventory_photo: "Inventory & Photo",
};

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
	owner: "Full access to every lot, team member, integration and setting.",
	manager:
		"Manage inventory, pricing, leads, blog posts and exports without user or integration settings.",
	sales: "Work leads, appointments and customers; read-only inventory.",
	inventory_photo:
		"Add and edit vehicle details and photos; no pricing changes or deletions.",
};

export const ALL_PERMISSIONS = [
	"inventory.read",
	"inventory.write_details",
	"inventory.write_pricing_status",
	"inventory.delete_archive",
	"inventory.cost_view",
	"leads.read_all",
	"leads.write",
	"leads.assign",
	"leads.spam_manage",
	"reservations.read",
	"reservations.manage",
	"reservations.refund",
	"analytics.read",
	"backup.export",
	"backup.restore",
	"integrations.manage",
	"locations.manage",
	"team.manage",
	"blog.manage",
] as const;
export type Permission = (typeof ALL_PERMISSIONS)[number];

export interface PermissionOverrides {
	grant?: Permission[];
	revoke?: Permission[];
}

export const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
	owner: [...ALL_PERMISSIONS],
	manager: [
		"inventory.read",
		"inventory.write_details",
		"inventory.write_pricing_status",
		"inventory.delete_archive",
		"inventory.cost_view",
		"leads.read_all",
		"leads.write",
		"leads.assign",
		"leads.spam_manage",
		"reservations.read",
		"reservations.manage",
		"reservations.refund",
		"analytics.read",
		"backup.export",
		"blog.manage",
	],
	sales: [
		"inventory.read",
		"leads.read_all",
		"leads.write",
		"reservations.read",
		"analytics.read",
	],
	inventory_photo: ["inventory.read", "inventory.write_details"],
};

const VALID_PERMS = new Set<string>(ALL_PERMISSIONS);

export function normaliseRole(raw: string | null | undefined): AdminRole {
	const clean = (raw ?? "").trim().toLowerCase();
	if ((ADMIN_ROLES as readonly string[]).includes(clean)) {
		return clean as AdminRole;
	}
	return "sales";
}

export function resolvePermissions(
	role: AdminRole,
	overrides?: { grant?: string[]; revoke?: string[] } | null,
): Permission[] {
	// Owners always retain full access so the dealership can never lock itself out.
	if (role === "owner") return [...ALL_PERMISSIONS];
	const set = new Set<Permission>(ROLE_PERMISSIONS[role]);
	for (const p of overrides?.grant ?? []) {
		if (VALID_PERMS.has(p)) set.add(p as Permission);
	}
	for (const p of overrides?.revoke ?? []) {
		set.delete(p as Permission);
	}
	return [...set];
}

export interface PermissionSubject {
	role: AdminRole;
	permissions: readonly Permission[];
	allLocations: boolean;
	locationIds: readonly string[];
}

export function hasPermission(
	user: Pick<PermissionSubject, "role" | "permissions"> | null | undefined,
	perm: Permission,
): boolean {
	if (!user) return false;
	if (user.role === "owner") return true;
	return user.permissions.includes(perm);
}

export function canAccessLocation(
	user:
		| Pick<PermissionSubject, "role" | "allLocations" | "locationIds">
		| null
		| undefined,
	locationId: string | null | undefined,
): boolean {
	if (!user) return false;
	if (user.role === "owner" || user.allLocations) return true;
	if (!locationId) return true;
	return user.locationIds.includes(locationId);
}
