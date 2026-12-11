import {
	deleteCookie,
	getCookie,
	getRequestHeader,
	setCookie,
} from "@tanstack/react-start/server";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import {
	type AdminRole,
	canAccessLocation,
	hasPermission,
	normaliseRole,
	type Permission,
	resolvePermissions,
} from "#/lib/admin/permissions";
import { getDb, withDbRetry } from "#/server/db";
import {
	adminOtpChallengesTable,
	adminSessionsTable,
	adminUserLocationsTable,
	adminUsersTable,
	auditLogsTable,
} from "#/server/db/schema";
import type { AuditAction } from "#/types/admin";
import { generateOpaqueToken, sha256 } from "./crypto";

export const ADMIN_SESSION_COOKIE = "ar_admin_session";
const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

export interface AuthenticatedAdmin {
	sessionId: string;
	trustedDevice: boolean;
	authenticatedAt: string;
	lastActivityAt: string;
	user: {
		id: string;
		name: string;
		email: string;
		role: AdminRole;
		title: string;
		phone: string;
		allLocations: boolean;
		locationIds: string[];
		permissions: Permission[];
		twoFactorEnabled: boolean;
		twoFactorEmail: string;
		sessionTimeoutMinutes: number;
		backupCodesRemaining: number;
		updatedAt: string;
	};
}

function parseSessionCookie(
	raw: string | undefined,
): { sessionId: string; token: string } | null {
	if (!raw) return null;
	const dot = raw.indexOf(".");
	if (dot <= 0) return null;
	const sessionId = raw.slice(0, dot);
	const token = raw.slice(dot + 1);
	if (!sessionId || !token) return null;
	return { sessionId, token };
}

export async function createAdminSessionCookie(
	user: {
		id: string;
		sessionTimeoutMinutes: number;
	},
	trustedDevice: boolean,
): Promise<{ sessionId: string; expiresAt: Date }> {
	const db = getDb();
	const rawToken = generateOpaqueToken(32);
	const tokenHash = sha256(rawToken);
	const now = new Date();
	const ttlMs = trustedDevice
		? THIRTY_DAYS_SECONDS * 1000
		: Math.max(user.sessionTimeoutMinutes, 30) * 60 * 1000 * 4;
	const expiresAt = new Date(now.getTime() + ttlMs);

	const userAgent = getRequestHeader("user-agent") ?? null;
	const ipAddress =
		getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

	const [created] = await db
		.insert(adminSessionsTable)
		.values({
			userId: user.id,
			tokenHash,
			trustedDevice,
			userAgent,
			ipAddress,
			lastActivityAt: now,
			expiresAt,
		})
		.returning({ id: adminSessionsTable.id });

	await db
		.update(adminUsersTable)
		.set({ lastLoginAt: now, failedAttempts: 0, lockedUntil: null })
		.where(eq(adminUsersTable.id, user.id));

	setCookie(ADMIN_SESSION_COOKIE, `${created.id}.${rawToken}`, {
		httpOnly: true,
		sameSite: "lax",
		secure: process.env.NODE_ENV === "production",
		path: "/",
		maxAge: trustedDevice ? THIRTY_DAYS_SECONDS : 12 * 60 * 60,
	});

	return { sessionId: created.id, expiresAt };
}

export async function getOptionalAdminSession(): Promise<AuthenticatedAdmin | null> {
	const raw = getCookie(ADMIN_SESSION_COOKIE);
	const parsed = parseSessionCookie(raw);
	if (!parsed) return null;

	const tokenHash = sha256(parsed.token);
	const rows = await withDbRetry(() =>
		getDb()
			.select({
				session: adminSessionsTable,
				user: adminUsersTable,
			})
			.from(adminSessionsTable)
			.innerJoin(
				adminUsersTable,
				eq(adminSessionsTable.userId, adminUsersTable.id),
			)
			.where(
				and(
					eq(adminSessionsTable.id, parsed.sessionId),
					eq(adminSessionsTable.tokenHash, tokenHash),
				),
			)
			.limit(1),
	);
	const db = getDb();

	if (rows.length === 0) return null;
	const { session, user } = rows[0];

	if (user.status !== "active") {
		await db
			.delete(adminSessionsTable)
			.where(eq(adminSessionsTable.id, session.id));
		deleteCookie(ADMIN_SESSION_COOKIE, { path: "/" });
		return null;
	}

	const nowMs = Date.now();
	if (session.expiresAt.getTime() < nowMs) {
		await db
			.delete(adminSessionsTable)
			.where(eq(adminSessionsTable.id, session.id));
		deleteCookie(ADMIN_SESSION_COOKIE, { path: "/" });
		return null;
	}

	const idleLimitMs =
		(session.trustedDevice ? 30 * 24 * 60 : user.sessionTimeoutMinutes) *
		60_000;
	if (nowMs - session.lastActivityAt.getTime() > idleLimitMs) {
		await db
			.delete(adminSessionsTable)
			.where(eq(adminSessionsTable.id, session.id));
		deleteCookie(ADMIN_SESSION_COOKIE, { path: "/" });
		return null;
	}

	// Slide activity timestamp at most once per minute
	if (nowMs - session.lastActivityAt.getTime() > 60_000) {
		await db
			.update(adminSessionsTable)
			.set({ lastActivityAt: new Date(nowMs) })
			.where(eq(adminSessionsTable.id, session.id));
	}

	const role = normaliseRole(user.role);
	const allLocations = role === "owner" ? true : user.allLocations;
	const locationIds = allLocations
		? []
		: (
				await db
					.select({ locationId: adminUserLocationsTable.locationId })
					.from(adminUserLocationsTable)
					.where(eq(adminUserLocationsTable.userId, user.id))
			).map((r) => r.locationId);
	const permissions = resolvePermissions(role, user.permissionOverrides);

	return {
		sessionId: session.id,
		trustedDevice: session.trustedDevice,
		authenticatedAt: session.createdAt.toISOString(),
		lastActivityAt: session.lastActivityAt.toISOString(),
		user: {
			id: user.id,
			name: user.name,
			email: user.email,
			role,
			title: user.title ?? "",
			phone: user.phone ?? "",
			allLocations,
			locationIds,
			permissions,
			twoFactorEnabled: user.twoFactorEnabled,
			twoFactorEmail: user.twoFactorEmail,
			sessionTimeoutMinutes: user.sessionTimeoutMinutes,
			backupCodesRemaining: Array.isArray(user.backupCodeHashes)
				? user.backupCodeHashes.length
				: 0,
			updatedAt: user.updatedAt.toISOString(),
		},
	};
}

export async function requireAdminSession(): Promise<AuthenticatedAdmin> {
	const auth = await getOptionalAdminSession();
	if (!auth) {
		throw new Error("Unauthorized: please sign in to Auto Royal Admin.");
	}
	return auth;
}

/**
 * Enforce an RBAC permission (and optional location scope) on the server.
 * Always use this on admin mutations and privileged reads (PRD FX-03, AD-07).
 */
export async function requirePermission(
	permission: Permission,
	opts?: { locationId?: string | null },
): Promise<AuthenticatedAdmin> {
	const auth = await requireAdminSession();
	if (!hasPermission(auth.user, permission)) {
		throw new Error(
			"Forbidden: your account does not have permission for this action.",
		);
	}
	if (opts?.locationId && !canAccessLocation(auth.user, opts.locationId)) {
		throw new Error(
			"Forbidden: your account does not have access to this location.",
		);
	}
	return auth;
}

/** Immediately sign out every active session for a user (used on deactivation). */
export async function revokeAllUserSessions(userId: string): Promise<void> {
	const db = getDb();
	await db
		.delete(adminSessionsTable)
		.where(eq(adminSessionsTable.userId, userId));
}

export async function revokeCurrentAdminSession(): Promise<string | null> {
	const raw = getCookie(ADMIN_SESSION_COOKIE);
	const parsed = parseSessionCookie(raw);
	let actorEmail: string | null = null;
	if (parsed) {
		const auth = await getOptionalAdminSession();
		actorEmail = auth?.user.email ?? null;
		const db = getDb();
		await db
			.delete(adminSessionsTable)
			.where(eq(adminSessionsTable.id, parsed.sessionId));
	}
	deleteCookie(ADMIN_SESSION_COOKIE, { path: "/" });
	return actorEmail;
}

/**
 * Verify and consume a short-lived server-side step-up Email 2FA token.
 * Returns the email address the code was verified at, or null if the token is invalid.
 */
export async function consumeStepUpToken(
	userId: string,
	stepUpToken: string | undefined,
): Promise<{ email: string } | null> {
	if (!stepUpToken?.trim()) return null;
	const db = getDb();
	const tokenHash = sha256(stepUpToken.trim());
	const now = new Date();
	const rows = await db
		.select({
			id: adminOtpChallengesTable.id,
			email: adminOtpChallengesTable.email,
		})
		.from(adminOtpChallengesTable)
		.where(
			and(
				eq(adminOtpChallengesTable.userId, userId),
				eq(adminOtpChallengesTable.purpose, "step_up"),
				eq(adminOtpChallengesTable.stepUpTokenHash, tokenHash),
				gt(adminOtpChallengesTable.stepUpExpiresAt, now),
				isNull(adminOtpChallengesTable.consumedAt),
			),
		)
		.limit(1);

	if (rows.length === 0) return null;
	// Conditional update so two concurrent requests cannot both consume one token.
	const consumed = await db
		.update(adminOtpChallengesTable)
		.set({ consumedAt: now })
		.where(
			and(
				eq(adminOtpChallengesTable.id, rows[0].id),
				isNull(adminOtpChallengesTable.consumedAt),
			),
		)
		.returning({ id: adminOtpChallengesTable.id });
	if (consumed.length === 0) return null;
	return { email: rows[0].email.toLowerCase() };
}

/**
 * For sensitive actions: when Email 2FA is on, require a step-up token that was
 * verified at the account's current 2FA email. Returns true when allowed.
 */
export async function verifySensitiveActionStepUp(
	auth: AuthenticatedAdmin,
	stepUpToken: string | undefined,
): Promise<boolean> {
	if (!auth.user.twoFactorEnabled) return true;
	const verified = await consumeStepUpToken(auth.user.id, stepUpToken);
	return Boolean(
		verified && verified.email === auth.user.twoFactorEmail.toLowerCase(),
	);
}

/** Sign out every other session for this user (after password or security changes). */
export async function revokeOtherAdminSessions(
	userId: string,
	keepSessionId: string,
): Promise<void> {
	const db = getDb();
	await db
		.delete(adminSessionsTable)
		.where(
			and(
				eq(adminSessionsTable.userId, userId),
				ne(adminSessionsTable.id, keepSessionId),
			),
		);
}

export async function recordAuditLog({
	actorEmail,
	actorUserId,
	locationId,
	action,
	vehicleId,
	vehicleTitle,
	summary,
	metadata = {},
}: {
	actorEmail: string;
	actorUserId?: string;
	locationId?: string;
	action: AuditAction;
	vehicleId?: number;
	vehicleTitle?: string;
	summary: string;
	metadata?: Record<string, unknown>;
}): Promise<void> {
	const db = getDb();
	await db.insert(auditLogsTable).values({
		actorEmail,
		actorUserId: actorUserId ?? null,
		locationId: locationId ?? null,
		action,
		vehicleId: vehicleId ?? null,
		vehicleTitle: vehicleTitle ?? null,
		summary,
		metadata,
	});
}
