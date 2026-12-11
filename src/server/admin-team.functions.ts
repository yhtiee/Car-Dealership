import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "#/lib/admin/password-policy";
import {
	ADMIN_ROLES,
	type AdminRole,
	ALL_PERMISSIONS,
	normaliseRole,
	type Permission,
	ROLE_LABELS,
} from "#/lib/admin/permissions";
import { site } from "#/lib/site";
import {
	generateOpaqueToken,
	hashPassword,
	sha256,
} from "#/server/auth/crypto";
import { sendStaffInviteEmail } from "#/server/auth/email";
import {
	createAdminSessionCookie,
	recordAuditLog,
	requirePermission,
	revokeAllUserSessions,
	verifySensitiveActionStepUp,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import {
	adminInvitationsTable,
	adminUserLocationsTable,
	adminUsersTable,
} from "#/server/db/schema";
import { getAllDealerLocations } from "#/server/locations";

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

const roleSchema = z.enum(ADMIN_ROLES);
const permissionSchema = z.enum(ALL_PERMISSIONS);
const overridesSchema = z
	.object({
		grant: z.array(permissionSchema).optional(),
		revoke: z.array(permissionSchema).optional(),
	})
	.default({});

export interface StaffMemberSummary {
	id: string;
	name: string;
	email: string;
	role: AdminRole;
	status: "active" | "suspended";
	title: string;
	phone: string;
	allLocations: boolean;
	locationIds: string[];
	permissionOverrides: { grant?: Permission[]; revoke?: Permission[] };
	twoFactorEnabled: boolean;
	lastLoginAt: string | null;
	createdAt: string;
}

export interface PendingInviteSummary {
	id: string;
	name: string;
	email: string;
	role: AdminRole;
	title: string;
	allLocations: boolean;
	locationIds: string[];
	expiresAt: string;
	createdAt: string;
}

export interface AssignableStaffOption {
	id: string;
	name: string;
	email: string;
	role: AdminRole;
}

/** Admin (CRM): lightweight list of active staff for lead assignment dropdowns. */
export const adminListAssignableStaffFn = createServerFn({
	method: "GET",
}).handler(async (): Promise<AssignableStaffOption[]> => {
	await requirePermission("leads.read_all");
	const db = getDb();
	const rows = await withDbRetry(() =>
		db
			.select({
				id: adminUsersTable.id,
				name: adminUsersTable.name,
				email: adminUsersTable.email,
				role: adminUsersTable.role,
			})
			.from(adminUsersTable)
			.where(eq(adminUsersTable.status, "active"))
			.orderBy(asc(adminUsersTable.name)),
	);
	return rows.map((r) => ({
		id: r.id,
		name: r.name,
		email: r.email,
		role: normaliseRole(r.role),
	}));
});

/** Admin (Owner): full team roster, pending invitations and active locations. */
export const adminListTeamFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("team.manage");
		const db = getDb();
		const now = new Date();
		const [users, userLocs, invites, locations] = await withDbRetry(() =>
			Promise.all([
				db
					.select()
					.from(adminUsersTable)
					.orderBy(asc(adminUsersTable.createdAt)),
				db.select().from(adminUserLocationsTable),
				db
					.select()
					.from(adminInvitationsTable)
					.where(
						and(
							isNull(adminInvitationsTable.acceptedAt),
							isNull(adminInvitationsTable.revokedAt),
							gt(adminInvitationsTable.expiresAt, now),
						),
					)
					.orderBy(desc(adminInvitationsTable.createdAt)),
				getAllDealerLocations(),
			]),
		);

		const locMap = new Map<string, string[]>();
		for (const row of userLocs) {
			const list = locMap.get(row.userId) ?? [];
			list.push(row.locationId);
			locMap.set(row.userId, list);
		}

		const members: StaffMemberSummary[] = users.map((u) => {
			const role = normaliseRole(u.role);
			return {
				id: u.id,
				name: u.name,
				email: u.email,
				role,
				status: u.status === "suspended" ? "suspended" : "active",
				title: u.title ?? "",
				phone: u.phone ?? "",
				allLocations: role === "owner" ? true : u.allLocations,
				locationIds: locMap.get(u.id) ?? [],
				permissionOverrides: {
					grant: (u.permissionOverrides?.grant ?? []) as Permission[],
					revoke: (u.permissionOverrides?.revoke ?? []) as Permission[],
				},
				twoFactorEnabled: u.twoFactorEnabled,
				lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
				createdAt: u.createdAt.toISOString(),
			};
		});

		const invitations: PendingInviteSummary[] = invites.map((inv) => ({
			id: inv.id,
			name: inv.name,
			email: inv.email,
			role: normaliseRole(inv.role),
			title: inv.title ?? "",
			allLocations: inv.allLocations,
			locationIds: inv.locationIds ?? [],
			expiresAt: inv.expiresAt.toISOString(),
			createdAt: inv.createdAt.toISOString(),
		}));

		return {
			members,
			invitations,
			locations: locations.filter((l) => l.isActive),
		};
	},
);

/** Admin (Owner): invite a new employee by email (single-use 48h token). */
export const adminInviteStaffFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: z.string().trim().min(2, "Enter the staff member's name").max(100),
			email: z.string().trim().email("Enter a valid email address"),
			role: roleSchema,
			title: z.string().trim().max(80).default(""),
			allLocations: z.boolean().default(true),
			locationIds: z.array(z.string().uuid()).default([]),
			permissionOverrides: overridesSchema.optional(),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("team.manage");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Verification required before inviting staff.");
		}
		const cleanEmail = data.email.toLowerCase();
		if (
			data.role !== "owner" &&
			!data.allLocations &&
			data.locationIds.length === 0
		) {
			throw new Error(
				"Select at least one location or grant access to all lots.",
			);
		}

		const db = getDb();
		const existingUser = await db
			.select({ id: adminUsersTable.id })
			.from(adminUsersTable)
			.where(eq(adminUsersTable.email, cleanEmail))
			.limit(1);
		if (existingUser.length > 0) {
			throw new Error("An account with that email already exists.");
		}

		const rawToken = generateOpaqueToken(32);
		const tokenHash = sha256(rawToken);
		const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

		// Revoke any prior pending invites for the same email.
		await db
			.update(adminInvitationsTable)
			.set({ revokedAt: new Date() })
			.where(
				and(
					eq(adminInvitationsTable.email, cleanEmail),
					isNull(adminInvitationsTable.acceptedAt),
					isNull(adminInvitationsTable.revokedAt),
				),
			);

		const [invite] = await db
			.insert(adminInvitationsTable)
			.values({
				email: cleanEmail,
				name: data.name,
				role: data.role,
				title: data.title,
				allLocations: data.role === "owner" ? true : data.allLocations,
				locationIds:
					data.role === "owner" || data.allLocations ? [] : data.locationIds,
				permissionOverrides: data.permissionOverrides ?? {},
				tokenHash,
				invitedBy: auth.user.id,
				expiresAt,
			})
			.returning({ id: adminInvitationsTable.id });

		const acceptUrl = `${site.url.replace(/\/$/, "")}/admin/accept-invite?token=${encodeURIComponent(rawToken)}`;
		const emailRes = await sendStaffInviteEmail({
			to: cleanEmail,
			inviteeName: data.name,
			inviterName: auth.user.name,
			roleLabel: ROLE_LABELS[data.role],
			acceptUrl,
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "staff_invited",
			summary: `Invited ${data.name} (${cleanEmail}) as ${ROLE_LABELS[data.role]}`,
		});

		return {
			ok: true as const,
			inviteId: invite.id,
			emailSent: emailRes.ok,
			emailError: emailRes.ok ? undefined : emailRes.error,
			// Returned once so the owner can also copy the invite link directly if needed.
			acceptPath: `/admin/accept-invite?token=${encodeURIComponent(rawToken)}`,
		};
	});

/** Admin (Owner): revoke a pending invitation. */
export const adminRevokeInviteFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("team.manage");
		const db = getDb();
		const [revoked] = await db
			.update(adminInvitationsTable)
			.set({ revokedAt: new Date() })
			.where(
				and(
					eq(adminInvitationsTable.id, data.id),
					isNull(adminInvitationsTable.acceptedAt),
				),
			)
			.returning({ email: adminInvitationsTable.email });
		if (revoked) {
			await recordAuditLog({
				actorEmail: auth.user.email,
				actorUserId: auth.user.id,
				action: "staff_invite_revoked",
				summary: `Revoked staff invitation for ${revoked.email}`,
			});
		}
		return { ok: true as const };
	});

/** Admin (Owner): update a staff member's role, title, location scope, or permission overrides. */
export const adminUpdateStaffFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			userId: z.string().uuid(),
			name: z.string().trim().min(2).max(100),
			role: roleSchema,
			title: z.string().trim().max(80).default(""),
			phone: z.string().trim().max(40).default(""),
			allLocations: z.boolean().default(true),
			locationIds: z.array(z.string().uuid()).default([]),
			permissionOverrides: overridesSchema.optional(),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("team.manage");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Verification required before updating staff roles.");
		}
		if (
			data.role !== "owner" &&
			!data.allLocations &&
			data.locationIds.length === 0
		) {
			throw new Error(
				"Select at least one location or grant access to all lots.",
			);
		}

		const updated = await getDb().transaction(async (db) => {
			const [target] = await db
				.select()
				.from(adminUsersTable)
				.where(eq(adminUsersTable.id, data.userId))
				.limit(1);
			if (!target) throw new Error("Staff member not found.");

			if (normaliseRole(target.role) === "owner" && data.role !== "owner") {
				const activeOwners = await db
					.select({ id: adminUsersTable.id })
					.from(adminUsersTable)
					.where(
						and(
							eq(adminUsersTable.role, "owner"),
							eq(adminUsersTable.status, "active"),
						),
					);
				if (activeOwners.length <= 1) {
					throw new Error("Cannot demote the last active Owner account.");
				}
			}

			const effectiveAll = data.role === "owner" ? true : data.allLocations;
			await db
				.update(adminUsersTable)
				.set({
					name: data.name,
					role: data.role,
					title: data.title,
					phone: data.phone,
					allLocations: effectiveAll,
					permissionOverrides: data.permissionOverrides ?? {},
					updatedAt: new Date(),
				})
				.where(eq(adminUsersTable.id, target.id));

			await db
				.delete(adminUserLocationsTable)
				.where(eq(adminUserLocationsTable.userId, target.id));
			if (!effectiveAll && data.locationIds.length > 0) {
				await db.insert(adminUserLocationsTable).values(
					data.locationIds.map((locationId) => ({
						userId: target.id,
						locationId,
					})),
				);
			}
			return { email: target.email };
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "staff_updated",
			summary: `Updated ${data.name} (${updated.email}) → ${ROLE_LABELS[data.role]}`,
		});

		return { ok: true as const };
	});

/** Admin (Owner): deactivate (immediately revoking sessions) or reactivate a staff member. */
export const adminSetStaffStatusFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			userId: z.string().uuid(),
			status: z.enum(["active", "suspended"]),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("team.manage");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Verification required before changing staff status.");
		}
		if (data.userId === auth.user.id && data.status === "suspended") {
			throw new Error("You cannot deactivate your own account.");
		}

		const db = getDb();
		const [target] = await db
			.select()
			.from(adminUsersTable)
			.where(eq(adminUsersTable.id, data.userId))
			.limit(1);
		if (!target) throw new Error("Staff member not found.");

		if (data.status === "suspended" && normaliseRole(target.role) === "owner") {
			const activeOwners = await db
				.select({ id: adminUsersTable.id })
				.from(adminUsersTable)
				.where(
					and(
						eq(adminUsersTable.role, "owner"),
						eq(adminUsersTable.status, "active"),
					),
				);
			if (activeOwners.length <= 1) {
				throw new Error("Cannot deactivate the last active Owner account.");
			}
		}

		await db
			.update(adminUsersTable)
			.set({
				status: data.status,
				deactivatedAt: data.status === "suspended" ? new Date() : null,
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, target.id));

		if (data.status === "suspended") {
			await revokeAllUserSessions(target.id);
		}

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action:
				data.status === "suspended" ? "staff_deactivated" : "staff_reactivated",
			summary: `${data.status === "suspended" ? "Deactivated" : "Reactivated"} staff account ${target.name} (${target.email})`,
		});

		return { ok: true as const };
	});

/** Public: validate an invitation token before showing the password-setup form. */
export const getStaffInviteFn = createServerFn({ method: "GET" })
	.validator(z.object({ token: z.string().min(10).max(200) }))
	.handler(async ({ data }) => {
		const db = getDb();
		const [inv] = await db
			.select()
			.from(adminInvitationsTable)
			.where(eq(adminInvitationsTable.tokenHash, sha256(data.token.trim())))
			.limit(1);

		if (
			!inv ||
			inv.acceptedAt ||
			inv.revokedAt ||
			inv.expiresAt.getTime() < Date.now()
		) {
			return { valid: false as const };
		}
		return {
			valid: true as const,
			name: inv.name,
			email: inv.email,
			role: normaliseRole(inv.role),
			roleLabel: ROLE_LABELS[normaliseRole(inv.role)],
		};
	});

/** Public: accept an invitation, create the staff account, and sign in. */
export const acceptStaffInviteFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			token: z.string().min(10).max(200),
			name: z.string().trim().min(2).max(100).optional(),
			password: z.string().min(1),
		}),
	)
	.handler(async ({ data }) => {
		if (data.password.length < MIN_PASSWORD_LENGTH) {
			return {
				ok: false as const,
				error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
			};
		}

		const now = new Date();
		const tokenHash = sha256(data.token.trim());
		const created = await getDb().transaction(async (db) => {
			const [inv] = await db
				.select()
				.from(adminInvitationsTable)
				.where(eq(adminInvitationsTable.tokenHash, tokenHash))
				.limit(1);
			if (
				!inv ||
				inv.acceptedAt ||
				inv.revokedAt ||
				inv.expiresAt.getTime() < now.getTime()
			) {
				return { error: "This invitation link is invalid or has expired." };
			}

			const existing = await db
				.select({ id: adminUsersTable.id })
				.from(adminUsersTable)
				.where(eq(adminUsersTable.email, inv.email.toLowerCase()))
				.limit(1);
			if (existing.length > 0) {
				return { error: "An account with this email already exists." };
			}

			const role = normaliseRole(inv.role);
			const [user] = await db
				.insert(adminUsersTable)
				.values({
					name: data.name?.trim() || inv.name,
					email: inv.email.toLowerCase(),
					role,
					status: "active",
					title: inv.title ?? "",
					allLocations: role === "owner" ? true : inv.allLocations,
					permissionOverrides: inv.permissionOverrides ?? {},
					invitedBy: inv.invitedBy,
					passwordHash: hashPassword(data.password),
					twoFactorEnabled: false,
					twoFactorEmail: inv.email.toLowerCase(),
					sessionTimeoutMinutes: 30,
				})
				.returning();

			if (!user.allLocations && inv.locationIds.length > 0) {
				await db.insert(adminUserLocationsTable).values(
					inv.locationIds.map((locationId) => ({
						userId: user.id,
						locationId,
					})),
				);
			}

			await db
				.update(adminInvitationsTable)
				.set({ acceptedAt: now })
				.where(eq(adminInvitationsTable.id, inv.id));

			return { user };
		});

		if ("error" in created) {
			return { ok: false as const, error: created.error };
		}

		await createAdminSessionCookie(created.user, true);
		await recordAuditLog({
			actorEmail: created.user.email,
			actorUserId: created.user.id,
			action: "login",
			summary: `Accepted staff invitation and signed in (${ROLE_LABELS[normaliseRole(created.user.role)]})`,
		});
		return { ok: true as const };
	});
