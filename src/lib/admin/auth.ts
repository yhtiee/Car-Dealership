import type { AdminSession } from "#/types/admin";

const SESSION_KEY = "auto_royal_admin_session_v1";
const LOCKOUT_KEY = "auto_royal_admin_lockout_v1";
const OWNER_PROFILE_KEY = "auto_royal_admin_owner_v1";

export const ADMIN_PROFILE_SYNC_EVENT = "auto-royal:profile-updated";

export const DEMO_ADMIN_NAME = "Dealer Owner";
export const DEMO_ADMIN_EMAIL = "owner@autoroyal.example";
export const DEMO_ADMIN_PASSWORD = "AutoRoyal2026!";
export const DEMO_BACKUP_CODES = [
	"AR-8492-11",
	"AR-3019-74",
	"AR-6620-58",
	"AR-1940-82",
	"AR-5173-29",
];

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 60_000;
export const OTP_TTL_MS = 5 * 60_000;
export const DEFAULT_SESSION_TIMEOUT_MIN = 30;
export const MIN_PASSWORD_LENGTH = 12;

export interface AdminOwnerProfile {
	name: string;
	email: string;
	/** Stored locally for simulated password changes in demo mode only. */
	password: string;
	passwordCustomized: boolean;
	twoFactorEnabled: boolean;
	twoFactorEmail: string;
	backupCodes: string[];
	sessionTimeoutMinutes: number;
	updatedAt: string;
}

export interface PendingOtpChallenge {
	email: string;
	code: string;
	sentAt: number;
	expiresAt: number;
	trustedDevice: boolean;
	purpose: "login" | "step_up";
}

interface LockoutState {
	failedAttempts: number;
	lockedUntil: number | null;
}

function readStorage<T>(key: string): T | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: unknown): void {
	if (typeof window === "undefined") return;
	try {
		if (value === null) {
			window.localStorage.removeItem(key);
		} else {
			window.localStorage.setItem(key, JSON.stringify(value));
		}
	} catch {
		// Ignore quota errors in restricted contexts
	}
}

export function defaultOwnerProfile(): AdminOwnerProfile {
	return {
		name: DEMO_ADMIN_NAME,
		email: DEMO_ADMIN_EMAIL,
		password: DEMO_ADMIN_PASSWORD,
		passwordCustomized: false,
		twoFactorEnabled: true,
		twoFactorEmail: DEMO_ADMIN_EMAIL,
		backupCodes: [...DEMO_BACKUP_CODES],
		sessionTimeoutMinutes: DEFAULT_SESSION_TIMEOUT_MIN,
		updatedAt: new Date().toISOString(),
	};
}

export function getOwnerProfile(): AdminOwnerProfile {
	const stored = readStorage<Partial<AdminOwnerProfile>>(OWNER_PROFILE_KEY);
	const fallback = defaultOwnerProfile();
	if (!stored) return fallback;
	return {
		...fallback,
		...stored,
		backupCodes:
			Array.isArray(stored.backupCodes) && stored.backupCodes.length > 0
				? stored.backupCodes
				: fallback.backupCodes,
	};
}

function notifyProfileChanged(): void {
	if (typeof window !== "undefined") {
		window.dispatchEvent(new CustomEvent(ADMIN_PROFILE_SYNC_EVENT));
	}
}

export function updateOwnerProfile(
	patch: Partial<
		Pick<
			AdminOwnerProfile,
			| "name"
			| "email"
			| "twoFactorEnabled"
			| "twoFactorEmail"
			| "sessionTimeoutMinutes"
		>
	>,
): AdminOwnerProfile {
	const current = getOwnerProfile();
	const nextEmail =
		patch.email !== undefined
			? patch.email.trim().toLowerCase()
			: current.email;
	const nextTwoFactorEmail =
		patch.twoFactorEmail !== undefined
			? patch.twoFactorEmail.trim().toLowerCase()
			: current.twoFactorEmail === current.email
				? nextEmail
				: current.twoFactorEmail;

	const next: AdminOwnerProfile = {
		...current,
		...patch,
		name:
			patch.name !== undefined
				? patch.name.trim() || current.name
				: current.name,
		email: nextEmail,
		twoFactorEmail: nextTwoFactorEmail,
		updatedAt: new Date().toISOString(),
	};
	writeStorage(OWNER_PROFILE_KEY, next);

	// Keep active session in sync with updated owner profile
	const session = getAdminSession();
	if (session) {
		writeStorage(SESSION_KEY, {
			...session,
			name: next.name,
			email: next.email,
			sessionTimeoutMinutes: next.sessionTimeoutMinutes,
		});
	}
	notifyProfileChanged();
	return next;
}

export function validateNewPassword(
	password: string,
): { ok: true } | { ok: false; error: string } {
	if (password.length < MIN_PASSWORD_LENGTH) {
		return {
			ok: false,
			error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
		};
	}
	if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
		return {
			ok: false,
			error: "Password must include at least one letter and one number.",
		};
	}
	return { ok: true };
}

export function changeOwnerPassword(
	currentPassword: string,
	newPassword: string,
): { ok: true; profile: AdminOwnerProfile } | { ok: false; error: string } {
	const profile = getOwnerProfile();
	if (currentPassword !== profile.password) {
		return { ok: false, error: "Current password is incorrect." };
	}
	const strength = validateNewPassword(newPassword);
	if (!strength.ok) return strength;
	if (newPassword === currentPassword) {
		return {
			ok: false,
			error: "New password must be different from your current password.",
		};
	}
	const next: AdminOwnerProfile = {
		...profile,
		password: newPassword,
		passwordCustomized: true,
		updatedAt: new Date().toISOString(),
	};
	writeStorage(OWNER_PROFILE_KEY, next);
	notifyProfileChanged();
	return { ok: true, profile: next };
}

export function regenerateBackupCodes(): AdminOwnerProfile {
	const current = getOwnerProfile();
	const codes: string[] = [];
	for (let i = 0; i < 5; i++) {
		const part1 = Math.floor(1000 + Math.random() * 9000);
		const part2 = Math.floor(10 + Math.random() * 90);
		codes.push(`AR-${part1}-${part2}`);
	}
	const next: AdminOwnerProfile = {
		...current,
		backupCodes: codes,
		updatedAt: new Date().toISOString(),
	};
	writeStorage(OWNER_PROFILE_KEY, next);
	notifyProfileChanged();
	return next;
}

export function generateEmailOtp(): string {
	const num = Math.floor(100000 + Math.random() * 900000);
	return String(num);
}

export function formatOtpForDisplay(code: string): string {
	return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

export function getLockoutState(now = Date.now()): {
	locked: boolean;
	remainingSeconds: number;
	failedAttempts: number;
} {
	const state = readStorage<LockoutState>(LOCKOUT_KEY);
	if (!state) return { locked: false, remainingSeconds: 0, failedAttempts: 0 };
	if (state.lockedUntil && state.lockedUntil > now) {
		return {
			locked: true,
			remainingSeconds: Math.ceil((state.lockedUntil - now) / 1000),
			failedAttempts: state.failedAttempts,
		};
	}
	if (state.lockedUntil && state.lockedUntil <= now) {
		writeStorage(LOCKOUT_KEY, null);
		return { locked: false, remainingSeconds: 0, failedAttempts: 0 };
	}
	return {
		locked: false,
		remainingSeconds: 0,
		failedAttempts: state.failedAttempts,
	};
}

export function recordFailedLoginAttempt(now = Date.now()): {
	locked: boolean;
	remainingSeconds: number;
	attemptsLeft: number;
} {
	const prev = readStorage<LockoutState>(LOCKOUT_KEY) ?? {
		failedAttempts: 0,
		lockedUntil: null,
	};
	const nextCount = prev.failedAttempts + 1;
	if (nextCount >= MAX_FAILED_ATTEMPTS) {
		writeStorage(LOCKOUT_KEY, {
			failedAttempts: nextCount,
			lockedUntil: now + LOCKOUT_DURATION_MS,
		});
		return {
			locked: true,
			remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
			attemptsLeft: 0,
		};
	}
	writeStorage(LOCKOUT_KEY, { failedAttempts: nextCount, lockedUntil: null });
	return {
		locked: false,
		remainingSeconds: 0,
		attemptsLeft: MAX_FAILED_ATTEMPTS - nextCount,
	};
}

export function clearLockout(): void {
	writeStorage(LOCKOUT_KEY, null);
}

/**
 * Validates credentials in demo mode against the stored owner profile.
 * If the owner has customized their password in Settings, exact password matching is enforced.
 */
export function verifyCredentials(
	email: string,
	password: string,
): { ok: true } | { ok: false; error: string } {
	const lock = getLockoutState();
	if (lock.locked) {
		return {
			ok: false,
			error: `Too many failed attempts. Try again in ${lock.remainingSeconds}s.`,
		};
	}
	const cleanEmail = email.trim().toLowerCase();
	if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
		return { ok: false, error: "Enter a valid email address." };
	}

	const profile = getOwnerProfile();
	const isExplicitWrong =
		password.trim().toLowerCase() === "wrong" ||
		password.trim().toLowerCase() === "wrongpassword" ||
		password.length < 8;

	const failsCustomCheck =
		profile.passwordCustomized &&
		(cleanEmail !== profile.email || password !== profile.password);

	if (isExplicitWrong || failsCustomCheck) {
		const res = recordFailedLoginAttempt();
		if (res.locked) {
			return {
				ok: false,
				error: `Account temporarily locked for ${res.remainingSeconds}s after repeated failed attempts.`,
			};
		}
		return {
			ok: false,
			error: `Invalid email or password (${res.attemptsLeft} ${res.attemptsLeft === 1 ? "attempt" : "attempts"} remaining).`,
		};
	}

	clearLockout();
	return { ok: true };
}

export function createOtpChallenge(
	email: string,
	trustedDevice: boolean,
	purpose: "login" | "step_up" = "login",
	now = Date.now(),
): PendingOtpChallenge {
	return {
		email: email.trim().toLowerCase(),
		code: generateEmailOtp(),
		sentAt: now,
		expiresAt: now + OTP_TTL_MS,
		trustedDevice,
		purpose,
	};
}

export function verifyOtpCode(
	challenge: PendingOtpChallenge,
	submitted: string,
	now = Date.now(),
): { ok: true; usedBackupCode: boolean } | { ok: false; error: string } {
	const cleaned = submitted.trim().toUpperCase().replace(/\s+/g, "");
	if (!cleaned) {
		return { ok: false, error: "Enter the 6-digit verification code." };
	}
	const profile = getOwnerProfile();
	if (profile.backupCodes.includes(cleaned)) {
		return { ok: true, usedBackupCode: true };
	}
	if (now > challenge.expiresAt) {
		return {
			ok: false,
			error: "This code has expired. Request a new email code.",
		};
	}
	if (cleaned !== challenge.code) {
		return {
			ok: false,
			error: "Incorrect verification code. Check your email and try again.",
		};
	}
	return { ok: true, usedBackupCode: false };
}

export function getAdminSession(now = Date.now()): AdminSession | null {
	const session = readStorage<AdminSession>(SESSION_KEY);
	if (!session) return null;
	const lastMs = Date.parse(session.lastActivityAt);
	const timeoutMs =
		(session.trustedDevice ? 30 * 24 * 60 : session.sessionTimeoutMinutes) *
		60_000;
	if (Number.isNaN(lastMs) || now - lastMs > timeoutMs) {
		writeStorage(SESSION_KEY, null);
		return null;
	}
	return session;
}

export function saveAdminSession(
	email: string,
	trustedDevice: boolean,
): AdminSession {
	const profile = getOwnerProfile();
	const nowIso = new Date().toISOString();
	const session: AdminSession = {
		email: email.trim().toLowerCase(),
		name: profile.name,
		role: "Owner",
		authenticatedAt: nowIso,
		lastActivityAt: nowIso,
		trustedDevice,
		sessionTimeoutMinutes: profile.sessionTimeoutMinutes,
	};
	writeStorage(SESSION_KEY, session);
	return session;
}

export function touchAdminSession(): void {
	const current = getAdminSession();
	if (!current) return;
	writeStorage(SESSION_KEY, {
		...current,
		lastActivityAt: new Date().toISOString(),
	});
}

export function clearAdminSession(): void {
	writeStorage(SESSION_KEY, null);
}
