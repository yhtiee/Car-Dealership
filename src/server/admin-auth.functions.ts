import { createServerFn } from "@tanstack/react-start";
import { and, count, eq, gte, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "#/lib/admin/password-policy";
import { getDb } from "#/server/db";
import { adminOtpChallengesTable, adminUsersTable } from "#/server/db/schema";
import {
	constantTimeHexEqual,
	generateOpaqueToken,
	generateRecoveryBackupCodes,
	generateSecureOtp,
	hashPassword,
	normaliseBackupCode,
	sha256,
	verifyPassword,
} from "./auth/crypto";
import { sendAdminOtpEmail } from "./auth/email";
import {
	consumeStepUpToken,
	createAdminSessionCookie,
	getOptionalAdminSession,
	recordAuditLog,
	requireAdminSession,
	revokeCurrentAdminSession,
	revokeOtherAdminSessions,
	verifySensitiveActionStepUp,
} from "./auth/session";
import { requestIpHash } from "./request-meta";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000;
/** Per-IP ceiling on failed sign-in attempts across emails (PRD SEC-03). */
const MAX_IP_LOGIN_FAILS = 20;
const IP_LOGIN_WINDOW_MS = 15 * 60_000;
const ipLoginFailures = new Map<string, number[]>();

function isIpLoginLimited(ipHash: string, now: number): boolean {
	if (!ipHash) return false;
	const recent = (ipLoginFailures.get(ipHash) ?? []).filter(
		(t) => now - t < IP_LOGIN_WINDOW_MS,
	);
	if (recent.length > 0) ipLoginFailures.set(ipHash, recent);
	else ipLoginFailures.delete(ipHash);
	return recent.length >= MAX_IP_LOGIN_FAILS;
}

function recordIpLoginFailure(ipHash: string, now: number): void {
	if (!ipHash) return;
	const recent = (ipLoginFailures.get(ipHash) ?? []).filter(
		(t) => now - t < IP_LOGIN_WINDOW_MS,
	);
	recent.push(now);
	ipLoginFailures.set(ipHash, recent);
	if (ipLoginFailures.size > 5000) ipLoginFailures.clear();
}
const OTP_TTL_MS = 5 * 60_000;
const STEP_UP_TOKEN_TTL_MS = 5 * 60_000;
/** A login challenge (password already checked) is usable for this long, incl. resends and backup codes. */
const LOGIN_CHALLENGE_MAX_AGE_MS = 15 * 60_000;
/** Max email codes per user and purpose in a rolling window (limits email floods and guessing). */
const OTP_RATE_WINDOW_MS = 15 * 60_000;
const MAX_LOGIN_CODES_PER_WINDOW = 5;
const MAX_STEP_UP_CODES_PER_WINDOW = 6;
const INVALID_CREDENTIALS = "Invalid email or password.";

/** Used to spend the same scrypt time on unknown emails, so timing doesn't reveal accounts. */
let dummyPasswordHash: string | null = null;
function getDummyPasswordHash(): string {
	dummyPasswordHash ??= hashPassword(generateOpaqueToken(16));
	return dummyPasswordHash;
}

function maskEmail(email: string): string {
	const [local, domain] = email.split("@");
	if (!local || !domain) return email;
	const prefix = local.slice(0, Math.min(2, local.length));
	return `${prefix}•••@${domain}`;
}

async function recentChallengeCount(
	userId: string,
	purpose: "login" | "step_up",
): Promise<number> {
	const db = getDb();
	const [row] = await db
		.select({ value: count() })
		.from(adminOtpChallengesTable)
		.where(
			and(
				eq(adminOtpChallengesTable.userId, userId),
				eq(adminOtpChallengesTable.purpose, purpose),
				gte(
					adminOtpChallengesTable.createdAt,
					new Date(Date.now() - OTP_RATE_WINDOW_MS),
				),
			),
		);
	return row?.value ?? 0;
}

/** Mark a challenge consumed only if nobody else consumed it first. Returns true if we won. */
async function consumeChallenge(id: string, now: Date): Promise<boolean> {
	const db = getDb();
	const rows = await db
		.update(adminOtpChallengesTable)
		.set({ consumedAt: now })
		.where(
			and(
				eq(adminOtpChallengesTable.id, id),
				isNull(adminOtpChallengesTable.consumedAt),
			),
		)
		.returning({ id: adminOtpChallengesTable.id });
	return rows.length > 0;
}

/** Remove one matching backup code. Returns true if the code was valid and is now spent. */
async function spendBackupCode(
	userId: string,
	backupHashes: string[],
	cleanedHash: string,
): Promise<boolean> {
	const idx = backupHashes.findIndex((h) =>
		constantTimeHexEqual(h, cleanedHash),
	);
	if (idx < 0) return false;
	const db = getDb();
	await db
		.update(adminUsersTable)
		.set({ backupCodeHashes: backupHashes.filter((_, i) => i !== idx) })
		.where(eq(adminUsersTable.id, userId));
	return true;
}

/** Check current admin session + owner profile (SSR & client safe). */
export const getAdminSessionFn = createServerFn({ method: "GET" }).handler(
	async () => {
		const auth = await getOptionalAdminSession();
		if (!auth) {
			return { authenticated: false as const, session: null, profile: null };
		}
		return {
			authenticated: true as const,
			session: {
				userId: auth.user.id,
				email: auth.user.email,
				name: auth.user.name,
				role: auth.user.role,
				permissions: auth.user.permissions,
				allLocations: auth.user.allLocations,
				locationIds: auth.user.locationIds,
				authenticatedAt: auth.authenticatedAt,
				lastActivityAt: auth.lastActivityAt,
				trustedDevice: auth.trustedDevice,
				sessionTimeoutMinutes: auth.user.sessionTimeoutMinutes,
			},
			profile: auth.user,
		};
	},
);

/** Step 1 Login: Email + Password. Signs in directly if 2FA is disabled, else emails 6-digit OTP via Resend. */
export const adminLoginStep1Fn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			email: z.string().trim().email(),
			password: z.string().min(1),
			trustedDevice: z.boolean().default(true),
		}),
	)
	.handler(async ({ data }) => {
		const db = getDb();
		const now = Date.now();
		const ipHash = requestIpHash();
		if (isIpLoginLimited(ipHash, now)) {
			return {
				ok: false as const,
				error:
					"Too many sign-in attempts. Please wait 15 minutes and try again.",
			};
		}

		const cleanEmail = data.email.toLowerCase();
		const rows = await db
			.select()
			.from(adminUsersTable)
			.where(eq(adminUsersTable.email, cleanEmail))
			.limit(1);

		if (rows.length === 0) {
			verifyPassword(data.password, getDummyPasswordHash());
			recordIpLoginFailure(ipHash, now);
			return { ok: false as const, error: INVALID_CREDENTIALS };
		}
		const user = rows[0];

		if (user.status !== "active") {
			return {
				ok: false as const,
				error:
					"This staff account has been deactivated. Contact the dealership owner.",
			};
		}

		if (user.lockedUntil && user.lockedUntil.getTime() > now) {
			const remainingMin = Math.ceil(
				(user.lockedUntil.getTime() - now) / 60_000,
			);
			return {
				ok: false as const,
				error: `Too many failed attempts. Try again in ${remainingMin} minute(s).`,
			};
		}

		if (!verifyPassword(data.password, user.passwordHash)) {
			recordIpLoginFailure(ipHash, now);
			const nextFailed = user.failedAttempts + 1;
			const lockedUntil =
				nextFailed >= MAX_FAILED_ATTEMPTS ? new Date(now + LOCKOUT_MS) : null;
			await db
				.update(adminUsersTable)
				.set({ failedAttempts: lockedUntil ? 0 : nextFailed, lockedUntil })
				.where(eq(adminUsersTable.id, user.id));
			return { ok: false as const, error: INVALID_CREDENTIALS };
		}

		// Clear any prior failed attempt count on valid password
		await db
			.update(adminUsersTable)
			.set({ failedAttempts: 0, lockedUntil: null })
			.where(eq(adminUsersTable.id, user.id));

		if (!user.twoFactorEnabled) {
			await createAdminSessionCookie(user, data.trustedDevice);
			await recordAuditLog({
				actorEmail: user.email,
				action: "login",
				summary: "Signed in to Auto Royal Admin",
			});
			return {
				ok: true as const,
				requiresTwoFactor: false as const,
			};
		}

		if (
			(await recentChallengeCount(user.id, "login")) >=
			MAX_LOGIN_CODES_PER_WINDOW
		) {
			return {
				ok: false as const,
				error:
					"Too many sign-in codes requested. Wait 15 minutes and try again.",
			};
		}

		// Email 2FA is enabled: generate & send 6-digit OTP via Resend
		const code = generateSecureOtp();
		const targetEmail = user.twoFactorEmail || user.email;
		const sendRes = await sendAdminOtpEmail({
			to: targetEmail,
			code,
			purpose: "login",
		});
		if (!sendRes.ok) {
			return {
				ok: false as const,
				error: `Could not send 2FA email: ${sendRes.error}`,
			};
		}

		const [challenge] = await db
			.insert(adminOtpChallengesTable)
			.values({
				userId: user.id,
				email: targetEmail,
				purpose: "login",
				codeHash: sha256(code),
				trustedDevice: data.trustedDevice,
				expiresAt: new Date(now + OTP_TTL_MS),
			})
			.returning({ id: adminOtpChallengesTable.id });

		return {
			ok: true as const,
			requiresTwoFactor: true as const,
			challengeId: challenge.id,
			maskedEmail: maskEmail(targetEmail),
		};
	});

/** Step 2 Login: Verify 6-digit Email 2FA code OR single-use backup code. */
export const adminVerifyLoginOtpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			challengeId: z.string().uuid(),
			code: z.string().trim().min(4).max(32),
		}),
	)
	.handler(async ({ data }) => {
		const db = getDb();
		const rows = await db
			.select({
				challenge: adminOtpChallengesTable,
				user: adminUsersTable,
			})
			.from(adminOtpChallengesTable)
			.innerJoin(
				adminUsersTable,
				eq(adminOtpChallengesTable.userId, adminUsersTable.id),
			)
			.where(
				and(
					eq(adminOtpChallengesTable.id, data.challengeId),
					eq(adminOtpChallengesTable.purpose, "login"),
				),
			)
			.limit(1);

		if (rows.length === 0) {
			return {
				ok: false as const,
				error: "Verification session not found. Please sign in again.",
			};
		}
		const { challenge, user } = rows[0];
		const now = new Date();

		if (challenge.consumedAt) {
			return {
				ok: false as const,
				error: "This code is no longer valid. Please sign in again.",
			};
		}
		if (
			now.getTime() - challenge.createdAt.getTime() >
			LOGIN_CHALLENGE_MAX_AGE_MS
		) {
			return {
				ok: false as const,
				error: "This sign-in attempt has expired. Please sign in again.",
			};
		}
		if (challenge.attempts >= 5) {
			return {
				ok: false as const,
				error: "Too many incorrect attempts. Request a new code.",
			};
		}

		const cleanedHash = sha256(normaliseBackupCode(data.code));
		const otpMatches =
			challenge.expiresAt.getTime() >= now.getTime() &&
			constantTimeHexEqual(challenge.codeHash, cleanedHash);

		let usedBackupCode = false;
		if (!otpMatches) {
			const backupHashes = Array.isArray(user.backupCodeHashes)
				? user.backupCodeHashes
				: [];
			usedBackupCode = await spendBackupCode(
				user.id,
				backupHashes,
				cleanedHash,
			);
			if (!usedBackupCode) {
				await db
					.update(adminOtpChallengesTable)
					.set({ attempts: challenge.attempts + 1 })
					.where(eq(adminOtpChallengesTable.id, challenge.id));
				return {
					ok: false as const,
					error:
						challenge.expiresAt.getTime() < now.getTime()
							? "This verification code has expired. Request a new code."
							: "Incorrect verification code. Check your email and try again.",
				};
			}
		}

		if (!(await consumeChallenge(challenge.id, now))) {
			return {
				ok: false as const,
				error: "This code is no longer valid. Please sign in again.",
			};
		}

		await createAdminSessionCookie(user, challenge.trustedDevice);
		await recordAuditLog({
			actorEmail: user.email,
			action: "login",
			summary: `Signed in via Email 2FA${usedBackupCode ? " (backup code)" : ""}`,
		});

		return { ok: true as const, usedBackupCode };
	});

/** Resend OTP for a pending login challenge (replaces the old challenge). */
export const adminResendLoginOtpFn = createServerFn({ method: "POST" })
	.validator(z.object({ challengeId: z.string().uuid() }))
	.handler(async ({ data }) => {
		const db = getDb();
		const rows = await db
			.select()
			.from(adminOtpChallengesTable)
			.where(
				and(
					eq(adminOtpChallengesTable.id, data.challengeId),
					eq(adminOtpChallengesTable.purpose, "login"),
				),
			)
			.limit(1);

		const prev = rows[0];
		const now = Date.now();
		if (
			!prev ||
			prev.consumedAt ||
			now - prev.createdAt.getTime() > LOGIN_CHALLENGE_MAX_AGE_MS
		) {
			return {
				ok: false as const,
				error: "This sign-in attempt has expired. Please sign in again.",
			};
		}
		if (
			(await recentChallengeCount(prev.userId, "login")) >=
			MAX_LOGIN_CODES_PER_WINDOW
		) {
			return {
				ok: false as const,
				error:
					"Too many sign-in codes requested. Wait 15 minutes and try again.",
			};
		}

		const code = generateSecureOtp();
		const sendRes = await sendAdminOtpEmail({
			to: prev.email,
			code,
			purpose: "login",
		});
		if (!sendRes.ok) {
			return { ok: false as const, error: sendRes.error };
		}

		// Retire the old challenge; the new one keeps the original start time so the
		// overall sign-in window can't be extended by resending.
		await consumeChallenge(prev.id, new Date(now));
		const [next] = await db
			.insert(adminOtpChallengesTable)
			.values({
				userId: prev.userId,
				email: prev.email,
				purpose: "login",
				codeHash: sha256(code),
				trustedDevice: prev.trustedDevice,
				expiresAt: new Date(now + OTP_TTL_MS),
				createdAt: prev.createdAt,
			})
			.returning({ id: adminOtpChallengesTable.id });

		return {
			ok: true as const,
			challengeId: next.id,
			maskedEmail: maskEmail(prev.email),
		};
	});

/** Sign out and revoke server-side session. */
export const adminLogoutFn = createServerFn({ method: "POST" }).handler(
	async () => {
		const actor = await revokeCurrentAdminSession();
		if (actor) {
			await recordAuditLog({
				actorEmail: actor,
				action: "logout",
				summary: `Signed out (${actor})`,
			});
		}
		return { ok: true as const };
	},
);

/**
 * Request a step-up Email 2FA code for sensitive actions.
 * While 2FA is on, the code always goes to the saved 2FA email (targetEmail is ignored),
 * so a hijacked session can't send codes to an address it controls.
 * targetEmail is only used while 2FA is off, to verify a new address before turning 2FA on.
 */
export const adminRequestStepUpOtpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			targetEmail: z.string().trim().email().optional(),
			actionLabel: z.string().max(120).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const email = (
			auth.user.twoFactorEnabled
				? auth.user.twoFactorEmail || auth.user.email
				: data.targetEmail || auth.user.twoFactorEmail || auth.user.email
		).toLowerCase();

		if (
			(await recentChallengeCount(auth.user.id, "step_up")) >=
			MAX_STEP_UP_CODES_PER_WINDOW
		) {
			return {
				ok: false as const,
				error:
					"Too many verification codes requested. Wait 15 minutes and try again.",
			};
		}

		const code = generateSecureOtp();
		const sendRes = await sendAdminOtpEmail({
			to: email,
			code,
			purpose: "step_up",
			actionLabel: data.actionLabel,
		});
		if (!sendRes.ok) {
			return {
				ok: false as const,
				error: `Could not send verification email: ${sendRes.error}`,
			};
		}

		const [challenge] = await db
			.insert(adminOtpChallengesTable)
			.values({
				userId: auth.user.id,
				email,
				purpose: "step_up",
				codeHash: sha256(code),
				expiresAt: new Date(Date.now() + OTP_TTL_MS),
			})
			.returning({ id: adminOtpChallengesTable.id });

		return {
			ok: true as const,
			challengeId: challenge.id,
			maskedEmail: maskEmail(email),
		};
	});

/** Verify step-up Email 2FA code and return a short-lived single-use stepUpToken. */
export const adminVerifyStepUpOtpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			challengeId: z.string().uuid(),
			code: z.string().trim().min(4).max(32),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();

		const rows = await db
			.select({
				challenge: adminOtpChallengesTable,
				user: adminUsersTable,
			})
			.from(adminOtpChallengesTable)
			.innerJoin(
				adminUsersTable,
				eq(adminOtpChallengesTable.userId, adminUsersTable.id),
			)
			.where(
				and(
					eq(adminOtpChallengesTable.id, data.challengeId),
					eq(adminOtpChallengesTable.userId, auth.user.id),
					eq(adminOtpChallengesTable.purpose, "step_up"),
				),
			)
			.limit(1);

		if (rows.length === 0) {
			return { ok: false as const, error: "Verification request expired." };
		}
		const { challenge, user } = rows[0];
		const now = new Date();

		if (challenge.consumedAt || challenge.stepUpTokenHash) {
			return { ok: false as const, error: "This code has already been used." };
		}
		if (challenge.attempts >= 5) {
			return { ok: false as const, error: "Too many attempts. Resend code." };
		}

		const cleanedHash = sha256(normaliseBackupCode(data.code));
		const otpMatches =
			challenge.expiresAt.getTime() >= now.getTime() &&
			constantTimeHexEqual(challenge.codeHash, cleanedHash);

		if (!otpMatches) {
			// Backup codes only stand in for the saved 2FA email, never for a new address.
			const backupAllowed =
				challenge.email.toLowerCase() ===
				(user.twoFactorEmail || user.email).toLowerCase();
			const backupHashes = Array.isArray(user.backupCodeHashes)
				? user.backupCodeHashes
				: [];
			const usedBackup =
				backupAllowed &&
				(await spendBackupCode(user.id, backupHashes, cleanedHash));
			if (!usedBackup) {
				await db
					.update(adminOtpChallengesTable)
					.set({ attempts: challenge.attempts + 1 })
					.where(eq(adminOtpChallengesTable.id, challenge.id));
				return {
					ok: false as const,
					error:
						challenge.expiresAt.getTime() < now.getTime()
							? "Verification code expired. Request a new code."
							: "Incorrect verification code.",
				};
			}
		}

		const stepUpToken = generateOpaqueToken(24);
		const issued = await db
			.update(adminOtpChallengesTable)
			.set({
				stepUpTokenHash: sha256(stepUpToken),
				stepUpExpiresAt: new Date(now.getTime() + STEP_UP_TOKEN_TTL_MS),
			})
			.where(
				and(
					eq(adminOtpChallengesTable.id, challenge.id),
					isNull(adminOtpChallengesTable.stepUpTokenHash),
				),
			)
			.returning({ id: adminOtpChallengesTable.id });
		if (issued.length === 0) {
			return { ok: false as const, error: "This code has already been used." };
		}

		return { ok: true as const, stepUpToken };
	});

/**
 * Update Owner Profile (name, login email, 2FA delivery email, session timeout).
 * Changing the login email needs the current password. While 2FA is on, the 2FA email
 * can only be changed by turning 2FA off and on again (which verifies the new address).
 */
export const adminUpdateOwnerProfileFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: z.string().trim().min(1).max(80).optional(),
			email: z.string().trim().email().optional(),
			currentPassword: z.string().optional(),
			twoFactorEmail: z.string().trim().email().optional(),
			sessionTimeoutMinutes: z.number().int().min(15).max(120).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();

		const [current] = await db
			.select()
			.from(adminUsersTable)
			.where(eq(adminUsersTable.id, auth.user.id))
			.limit(1);
		if (!current) throw new Error("Account not found.");

		const nextEmail = data.email?.toLowerCase() ?? current.email;
		const emailChanged = nextEmail !== current.email;
		if (emailChanged) {
			if (
				!data.currentPassword ||
				!verifyPassword(data.currentPassword, current.passwordHash)
			) {
				return {
					ok: false as const,
					error: "Enter your current password to change the sign-in email.",
				};
			}
			const [taken] = await db
				.select({ id: adminUsersTable.id })
				.from(adminUsersTable)
				.where(
					and(
						eq(adminUsersTable.email, nextEmail),
						ne(adminUsersTable.id, current.id),
					),
				)
				.limit(1);
			if (taken) {
				return {
					ok: false as const,
					error: "That email is already used by another admin account.",
				};
			}
		}

		const requestedMfaEmail = data.twoFactorEmail?.toLowerCase();
		if (
			current.twoFactorEnabled &&
			requestedMfaEmail &&
			requestedMfaEmail !== current.twoFactorEmail
		) {
			return {
				ok: false as const,
				error:
					"To change the 2FA email, turn Email 2FA off, then turn it on again with the new address.",
			};
		}
		const nextMfaEmail = current.twoFactorEnabled
			? current.twoFactorEmail
			: (requestedMfaEmail ??
				(current.twoFactorEmail === current.email
					? nextEmail
					: current.twoFactorEmail));

		const [updated] = await db
			.update(adminUsersTable)
			.set({
				name: data.name ?? current.name,
				email: nextEmail,
				twoFactorEmail: nextMfaEmail,
				sessionTimeoutMinutes:
					data.sessionTimeoutMinutes ?? current.sessionTimeoutMinutes,
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, current.id))
			.returning();

		if (emailChanged) {
			await revokeOtherAdminSessions(current.id, auth.sessionId);
		}

		await recordAuditLog({
			actorEmail: updated.email,
			action: "profile_updated",
			summary: emailChanged
				? `Changed sign-in email from ${current.email} to ${updated.email}`
				: `Updated owner profile (${updated.name})`,
		});

		return {
			ok: true as const,
			profile: {
				id: updated.id,
				name: updated.name,
				email: updated.email,
				role: "Owner" as const,
				twoFactorEnabled: updated.twoFactorEnabled,
				twoFactorEmail: updated.twoFactorEmail,
				sessionTimeoutMinutes: updated.sessionTimeoutMinutes,
				backupCodesRemaining: Array.isArray(updated.backupCodeHashes)
					? updated.backupCodeHashes.length
					: 0,
				updatedAt: updated.updatedAt.toISOString(),
			},
		};
	});

/** Change Owner Password (scrypt verified). Signs out every other session. */
export const adminChangePasswordFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			currentPassword: z.string().min(1),
			newPassword: z.string().min(MIN_PASSWORD_LENGTH),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();

		const [user] = await db
			.select()
			.from(adminUsersTable)
			.where(eq(adminUsersTable.id, auth.user.id))
			.limit(1);

		if (!user || !verifyPassword(data.currentPassword, user.passwordHash)) {
			return { ok: false as const, error: "Current password is incorrect." };
		}
		if (!/[A-Za-z]/.test(data.newPassword) || !/\d/.test(data.newPassword)) {
			return {
				ok: false as const,
				error: "Password must include at least one letter and one number.",
			};
		}
		if (data.newPassword === data.currentPassword) {
			return {
				ok: false as const,
				error: "New password must be different from your current password.",
			};
		}

		await db
			.update(adminUsersTable)
			.set({
				passwordHash: hashPassword(data.newPassword),
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, user.id));
		await revokeOtherAdminSessions(user.id, auth.sessionId);

		await recordAuditLog({
			actorEmail: user.email,
			action: "password_changed",
			summary: "Updated admin account password (other sessions signed out)",
		});

		return { ok: true as const };
	});

/**
 * Enable or Disable Email 2FA.
 * Enabling: the 2FA email becomes the address the step-up code was verified at.
 * Disabling: needs a code verified at the current 2FA email.
 */
export const adminSetTwoFactorFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			enabled: z.boolean(),
			stepUpToken: z.string().min(1),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		let nextMfaEmail = auth.user.twoFactorEmail;

		if (auth.user.twoFactorEnabled) {
			if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
				return {
					ok: false as const,
					error: "Email 2FA verification expired. Please verify again.",
				};
			}
		} else {
			const verified = await consumeStepUpToken(auth.user.id, data.stepUpToken);
			if (!verified) {
				return {
					ok: false as const,
					error: "Email 2FA verification expired. Please verify again.",
				};
			}
			nextMfaEmail = verified.email;
		}

		const db = getDb();
		const [updated] = await db
			.update(adminUsersTable)
			.set({
				twoFactorEnabled: data.enabled,
				twoFactorEmail: nextMfaEmail,
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, auth.user.id))
			.returning();

		await recordAuditLog({
			actorEmail: updated.email,
			action: "mfa_updated",
			summary: data.enabled
				? `Enabled Email 2FA (${updated.twoFactorEmail})`
				: "Disabled Email 2FA on owner account",
		});

		return {
			ok: true as const,
			twoFactorEnabled: updated.twoFactorEnabled,
			twoFactorEmail: updated.twoFactorEmail,
		};
	});

/** Regenerate 5 one-time recovery backup codes (plaintext returned once, SHA-256 hashes stored). */
export const adminRegenerateBackupCodesFn = createServerFn({ method: "POST" })
	.validator(z.object({ stepUpToken: z.string().optional() }))
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			return {
				ok: false as const,
				error: "Email 2FA confirmation required to regenerate backup codes.",
			};
		}

		const db = getDb();
		const plainCodes = generateRecoveryBackupCodes(5);
		const hashes = plainCodes.map((c) => sha256(normaliseBackupCode(c)));

		await db
			.update(adminUsersTable)
			.set({
				backupCodeHashes: hashes,
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, auth.user.id));

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "mfa_updated",
			summary: "Regenerated 5 recovery backup codes",
		});

		return {
			ok: true as const,
			codes: plainCodes,
		};
	});
