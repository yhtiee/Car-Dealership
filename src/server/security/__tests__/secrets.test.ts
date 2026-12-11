import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, secretSummary } from "../secrets";

describe("integration secrets encryption", () => {
	it("round-trips plaintext with derived HKDF key", () => {
		const secret = "sk_live_example_1234567890";
		const enc = encryptSecret(secret, "test-auth-secret-material");
		expect(enc.startsWith("v1:")).toBe(true);
		expect(enc).not.toContain(secret);
		expect(decryptSecret(enc, "test-auth-secret-material")).toBe(secret);
	});

	it("round-trips plaintext with raw 32-byte base64 key", () => {
		const key = randomBytes(32).toString("base64");
		const enc = encryptSecret("sftp-password!", key);
		expect(decryptSecret(enc, key)).toBe("sftp-password!");
	});

	it("produces distinct ciphertexts for identical plaintexts (random IV)", () => {
		const a = encryptSecret("same-secret", "k");
		const b = encryptSecret("same-secret", "k");
		expect(a).not.toBe(b);
		expect(decryptSecret(a, "k")).toBe("same-secret");
		expect(decryptSecret(b, "k")).toBe("same-secret");
	});

	it("rejects tampered ciphertext or wrong key", () => {
		const enc = encryptSecret("top-secret", "key-a");
		expect(() => decryptSecret(enc, "key-b")).toThrow();
		const parts = enc.split(":");
		parts[3] = Buffer.from("tampered").toString("base64");
		expect(() => decryptSecret(parts.join(":"), "key-a")).toThrow();
	});

	it("summarises configured status without leaking raw values", () => {
		expect(secretSummary("")).toEqual({ configured: false });
		expect(secretSummary(null)).toEqual({ configured: false });
		expect(secretSummary("v1:a:b:c")).toEqual({ configured: true });
	});
});
