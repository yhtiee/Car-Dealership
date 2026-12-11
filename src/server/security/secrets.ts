import {
	createCipheriv,
	createDecipheriv,
	hkdfSync,
	randomBytes,
} from "node:crypto";
import { getServerEnv } from "#/server/env";

/**
 * Authenticated encryption (AES-256-GCM) for integration credentials stored in Postgres.
 * Format: `v1:<iv-b64>:<tag-b64>:<ciphertext-b64>`
 */
const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;

function resolveKey(overrideMaterial?: string): Buffer {
	const raw =
		overrideMaterial ??
		(getServerEnv().INTEGRATIONS_ENCRYPTION_KEY.trim() ||
			getServerEnv().AUTH_SECRET);

	// If caller provided a 32-byte base64 key, use it directly; otherwise derive via HKDF.
	const decoded = Buffer.from(raw, "base64");
	if (decoded.length === KEY_BYTES && decoded.toString("base64") === raw) {
		return decoded;
	}
	return Buffer.from(
		hkdfSync(
			"sha256",
			Buffer.from(raw, "utf8"),
			Buffer.from("auto-royal:integrations:salt:v1", "utf8"),
			Buffer.from("auto-royal:integrations:aes-256-gcm:v1", "utf8"),
			KEY_BYTES,
		),
	);
}

export function encryptSecret(
	plaintext: string,
	overrideMaterial?: string,
): string {
	if (!plaintext) return "";
	const key = resolveKey(overrideMaterial);
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv(ALGORITHM, key, iv);
	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return [
		VERSION,
		iv.toString("base64"),
		tag.toString("base64"),
		ciphertext.toString("base64"),
	].join(":");
}

export function decryptSecret(
	payload: string,
	overrideMaterial?: string,
): string {
	if (!payload) return "";
	const parts = payload.split(":");
	if (parts.length !== 4 || parts[0] !== VERSION) {
		throw new Error("Unsupported encrypted secret format.");
	}
	const [, ivB64, tagB64, dataB64] = parts;
	const key = resolveKey(overrideMaterial);
	const decipher = createDecipheriv(
		ALGORITHM,
		key,
		Buffer.from(ivB64, "base64"),
	);
	decipher.setAuthTag(Buffer.from(tagB64, "base64"));
	const plaintext = Buffer.concat([
		decipher.update(Buffer.from(dataB64, "base64")),
		decipher.final(),
	]);
	return plaintext.toString("utf8");
}

/** Safe summary for admin UI: never expose raw credentials to the browser. */
export function secretSummary(
	plaintextOrEncrypted: string | null | undefined,
): {
	configured: boolean;
} {
	return { configured: Boolean(plaintextOrEncrypted?.trim()) };
}
