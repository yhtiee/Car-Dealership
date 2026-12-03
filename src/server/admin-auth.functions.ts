import { createServerFn } from "@tanstack/react-start";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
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
} from "./auth/session";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000;
const OTP_TTL_MS = 5 * 60_000;
const STEP_UP_TOKEN_TTL_MS = 5 * 60_000;
const MIN_PASSWORD_LENGTH = 12;

function maskEmail(email: string): string {
	const [local, domain] = email.split("@");
	if (!local || !domain) return email;
	const prefix = local.slice(0, Math.min(2, local.length));
	return `${prefix}•••@${domain}`;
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
				email: auth.user.email,
				name: auth.user.name,
				role: auth.user.role,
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
		const cleanEmail = data.email.toLowerCase();
		const rows = await db
			.select()
			.from(adminUsersTable)
			.where(eq(adminUsersTable.email, cleanEmail))
			.limit(1);

		if (rows.length === 0) {
			return { ok: false as const, error: "Invalid email or password." };
		}
		const user = rows[0];
		const now = Date.now();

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
			const nextFailed = user.failedAttempts + 1;
			const lockedUntil =
				nextFailed >= MAX_FAILED_ATTEMPTS ? new Date(now + LOCKOUT_MS) : null;
			await db
				.update(adminUsersTable)
				.set({ failedAttempts: nextFailed, lockedUntil })
				.where(eq(adminUsersTable.id, user.id));

			if (lockedUntil) {
				return {
					ok: false as const,
					error:
						"Account temporarily locked for 15 minutes after repeated failed attempts.",
				};
			}
			const left = MAX_FAILED_ATTEMPTS - nextFailed;
			return {
				ok: false as const,
				error: `Invalid email or password (${left} ${left === 1 ? "attempt" : "attempts"} remaining).`,
			};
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
			return { ok: false as const, error: "This code has already been used." };
		}
		if (challenge.attempts >= 5) {
			return {
				ok: false as const,
				error: "Too many incorrect attempts. Request a new code.",
			};
		}

		const cleaned = normaliseBackupCode(data.code);
		const cleanedHash = sha256(cleaned);

		// Check single-use backup code first
		const backupHashes = Array.isArray(user.backupCodeHashes)
			? user.backupCodeHashes
			: [];
		const backupIdx = backupHashes.findIndex((h) =>
			constantTimeHexEqual(h, cleanedHash),
		);

		let usedBackupCode = false;
		if (backupIdx >= 0) {
			usedBackupCode = true;
			const remaining = backupHashes.filter((_, i) => i !== backupIdx);
			await db
				.update(adminUsersTable)
				.set({ backupCodeHashes: remaining })
				.where(eq(adminUsersTable.id, user.id));
		} else {
			if (challenge.expiresAt.getTime() < now.getTime()) {
				return {
					ok: false as const,
					error: "This verification code has expired. Request a new code.",
				};
			}
			if (!constantTimeHexEqual(challenge.codeHash, cleanedHash)) {
				await db
					.update(adminOtpChallengesTable)
					.set({ attempts: challenge.attempts + 1 })
					.where(eq(adminOtpChallengesTable.id, challenge.id));
				return {
					ok: false as const,
					error: "Incorrect verification code. Check your email and try again.",
				};
			}
		}

		await db
			.update(adminOtpChallengesTable)
			.set({ consumedAt: now })
			.where(eq(adminOtpChallengesTable.id, challenge.id));

		await createAdminSessionCookie(user, challenge.trustedDevice);
		await recordAuditLog({
			actorEmail: user.email,
			action: "login",
			summary: `Signed in via Email 2FA${usedBackupCode ? " (backup code)" : ""}`,
		});

		return { ok: true as const, usedBackupCode };
	});

/** Resend OTP for a pending login challenge. */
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

		if (rows.length === 0) {
			return { ok: false as const, error: "Challenge expired. Sign in again." };
		}
		const prev = rows[0];
		const code = generateSecureOtp();
		const sendRes = await sendAdminOtpEmail({
			to: prev.email,
			code,
			purpose: "login",
		});
		if (!sendRes.ok) {
			return { ok: false as const, error: sendRes.error };
		}

		const [next] = await db
			.insert(adminOtpChallengesTable)
			.values({
				userId: prev.userId,
				email: prev.email,
				purpose: "login",
				codeHash: sha256(code),
				trustedDevice: prev.trustedDevice,
				expiresAt: new Date(Date.now() + OTP_TTL_MS),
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

/** Request a step-up Email 2FA code for sensitive actions (or enabling 2FA). */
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
			data.targetEmail ||
			auth.user.twoFactorEmail ||
			auth.user.email
		).toLowerCase();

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
		const backupHashes = Array.isArray(user.backupCodeHashes)
			? user.backupCodeHashes
			: [];
		const backupIdx = backupHashes.findIndex((h) =>
			constantTimeHexEqual(h, cleanedHash),
		);

		if (backupIdx >= 0) {
			const remaining = backupHashes.filter((_, i) => i !== backupIdx);
			await db
				.update(adminUsersTable)
				.set({ backupCodeHashes: remaining })
				.where(eq(adminUsersTable.id, user.id));
		} else {
			if (challenge.expiresAt.getTime() < now.getTime()) {
				return {
					ok: false as const,
					error: "Verification code expired. Request a new code.",
				};
			}
			if (!constantTimeHexEqual(challenge.codeHash, cleanedHash)) {
				await db
					.update(adminOtpChallengesTable)
					.set({ attempts: challenge.attempts + 1 })
					.where(eq(adminOtpChallengesTable.id, challenge.id));
				return { ok: false as const, error: "Incorrect verification code." };
			}
		}

		const stepUpToken = generateOpaqueToken(24);
		await db
			.update(adminOtpChallengesTable)
			.set({
				stepUpTokenHash: sha256(stepUpToken),
				stepUpExpiresAt: new Date(now.getTime() + STEP_UP_TOKEN_TTL_MS),
			})
			.where(eq(adminOtpChallengesTable.id, challenge.id));

		return { ok: true as const, stepUpToken };
	});

/** Update Owner Profile (name, email, 2FA delivery email, session timeout). */
export const adminUpdateOwnerProfileFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: z.string().trim().min(1).max(80).optional(),
			email: z.string().trim().email().optional(),
			twoFactorEmail: z.string().trim().email().optional(),
			sessionTimeoutMinutes: z.number().int().min(15).max(120).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();

		const nextEmail = data.email?.toLowerCase() ?? auth.user.email;
		const nextMfaEmail =
			data.twoFactorEmail?.toLowerCase() ??
			(auth.user.twoFactorEmail === auth.user.email
				? nextEmail
				: auth.user.twoFactorEmail);

		const [updated] = await db
			.update(adminUsersTable)
			.set({
				name: data.name ?? auth.user.name,
				email: nextEmail,
				twoFactorEmail: nextMfaEmail,
				sessionTimeoutMinutes:
					data.sessionTimeoutMinutes ?? auth.user.sessionTimeoutMinutes,
				updatedAt: new Date(),
			})
			.where(eq(adminUsersTable.id, auth.user.id))
			.returning();

		await recordAuditLog({
			actorEmail: updated.email,
			action: "profile_updated",
			summary: `Updated owner profile (${updated.name}, ${updated.email})`,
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

/** Change Owner Password (scrypt verified). */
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

		await recordAuditLog({
			actorEmail: user.email,
			action: "password_changed",
			summary: "Updated admin account password",
		});

		return { ok: true as const };
	});

/** Enable or Disable Email 2FA (requires server-verified stepUpToken). */
export const adminSetTwoFactorFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			enabled: z.boolean(),
			twoFactorEmail: z.string().trim().email().optional(),
			stepUpToken: z.string().min(1),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const valid = await consumeStepUpToken(auth.user.id, data.stepUpToken);
		if (!valid) {
			return {
				ok: false as const,
				error: "Email 2FA verification expired. Please verify again.",
			};
		}

		const db = getDb();
		const nextEmail =
			data.twoFactorEmail?.toLowerCase() ?? auth.user.twoFactorEmail;

		const [updated] = await db
			.update(adminUsersTable)
			.set({
				twoFactorEnabled: data.enabled,
				twoFactorEmail: nextEmail,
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
		if (auth.user.twoFactorEnabled) {
			const valid = await consumeStepUpToken(auth.user.id, data.stepUpToken);
			if (!valid) {
				return {
					ok: false as const,
					error: "Email 2FA confirmation required to regenerate backup codes.",
				};
			}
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
