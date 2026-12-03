import {
	createHash,
	createHmac,
	randomBytes,
	randomInt,
	scryptSync,
	timingSafeEqual,
} from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

/** Hash a password using Node's built-in scrypt with a random 16-byte salt. */
export function hashPassword(password: string): string {
	const salt = randomBytes(16).toString("hex");
	const derived = scryptSync(password, salt, KEY_LEN, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
	}).toString("hex");
	return `scrypt:${salt}:${derived}`;
}

/** Verify a plaintext password against a stored scrypt hash in constant time. */
export function verifyPassword(password: string, stored: string): boolean {
	const parts = stored.split(":");
	if (parts.length !== 3 || parts[0] !== "scrypt") return false;
	const [, salt, hexHash] = parts;
	const expected = Buffer.from(hexHash, "hex");
	const actual = scryptSync(password, salt, expected.length, {
		N: SCRYPT_N,
		r: SCRYPT_R,
		p: SCRYPT_P,
	});
	if (actual.length !== expected.length) return false;
	return timingSafeEqual(actual, expected);
}

/** SHA-256 hex digest (for session tokens, OTPs, and recovery backup codes). */
export function sha256(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

/** HMAC-SHA256 hex digest keyed with AUTH_SECRET. */
export function hmacSha256(secret: string, value: string): string {
	return createHmac("sha256", secret).update(value).digest("hex");
}

/** Derive a dedicated Edge Function shared secret from AUTH_SECRET. */
export function deriveMediaFunctionSecret(authSecret: string): string {
	return hmacSha256(authSecret, "auto-royal:media-storage:v1");
}

/** Generate a cryptographically random 6-digit numeric OTP. */
export function generateSecureOtp(): string {
	return String(randomInt(100000, 1000000));
}

/** Generate a cryptographically random opaque session/step-up token. */
export function generateOpaqueToken(bytes = 32): string {
	return randomBytes(bytes).toString("base64url");
}

/** Generate 5 formatted one-time recovery backup codes (AR-XXXX-XX). */
export function generateRecoveryBackupCodes(count = 5): string[] {
	const codes: string[] = [];
	for (let i = 0; i < count; i++) {
		const part1 = randomInt(1000, 10000);
		const part2 = randomInt(10, 100);
		codes.push(`AR-${part1}-${part2}`);
	}
	return codes;
}

export function normaliseBackupCode(code: string): string {
	return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function constantTimeHexEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	const bufA = Buffer.from(a, "utf8");
	const bufB = Buffer.from(b, "utf8");
	if (bufA.length !== bufB.length) return false;
	return timingSafeEqual(bufA, bufB);
}
