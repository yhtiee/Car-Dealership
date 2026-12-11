import { describe, expect, it } from "vitest";
import { isDisposableEmail } from "#/lib/disposable-emails";
import { evaluateLeadSpam, SPAM_QUARANTINE_THRESHOLD } from "../spam";
import { verifyTurnstileToken } from "../turnstile";

const HUMAN_UA =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const cleanInput = {
	name: "Jane Doe",
	email: "jane.doe@gmail.com",
	message: "Hi, is the 2021 BMW X5 still available for a test drive tomorrow?",
	userAgent: HUMAN_UA,
	formStartedAt: 1_000_000,
	nowMs: 1_025_000,
};

describe("isDisposableEmail", () => {
	it("detects known disposable domains and subdomains", () => {
		expect(isDisposableEmail("bot@mailinator.com")).toBe(true);
		expect(isDisposableEmail("bot@sub.yopmail.com")).toBe(true);
		expect(isDisposableEmail("buyer@gmail.com")).toBe(false);
		expect(isDisposableEmail("buyer@autoroyal.com")).toBe(false);
	});
});

describe("evaluateLeadSpam", () => {
	it("marks a normal human enquiry as clean", () => {
		const res = evaluateLeadSpam(cleanInput);
		expect(res.isSpam).toBe(false);
		expect(res.score).toBe(0);
		expect(res.reasons).toEqual([]);
	});

	it("immediately quarantines when the honeypot field is filled", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			website: "https://spambot.example",
		});
		expect(res.isSpam).toBe(true);
		expect(res.score).toBeGreaterThanOrEqual(100);
		expect(res.reasons).toContain("honeypot_filled");
	});

	it("quarantines when Turnstile explicitly fails", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			turnstileFailed: true,
		});
		expect(res.isSpam).toBe(true);
		expect(res.reasons).toContain("turnstile_failed");
	});

	it("does not quarantine on a disposable email alone (avoids false positives)", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			email: "shopper@mailinator.com",
		});
		expect(res.isSpam).toBe(false);
		expect(res.score).toBeLessThan(SPAM_QUARANTINE_THRESHOLD);
		expect(res.reasons).toEqual(["disposable_email"]);
	});

	it("respects flagDisposableEmails = false", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			email: "shopper@mailinator.com",
			flagDisposableEmails: false,
		});
		expect(res.score).toBe(0);
		expect(res.reasons).toEqual([]);
	});

	it("quarantines disposable email combined with link or fast submit", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			email: "promo@mailinator.com",
			message: "Check out our offer at https://promo.example.com",
		});
		expect(res.isSpam).toBe(true);
		expect(res.reasons).toContain("disposable_email");
		expect(res.reasons).toContain("contains_link");
	});

	it("quarantines instant bot submissions with bot user-agent", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			userAgent: "python-requests/2.31.0",
			formStartedAt: 1_000_000,
			nowMs: 1_000_800,
		});
		expect(res.isSpam).toBe(true);
		expect(res.reasons).toContain("submitted_too_fast");
		expect(res.reasons).toContain("bot_user_agent");
	});

	it("quarantines SEO spam with multiple URLs and spam keywords", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			message:
				"Dear webmaster, buy backlinks and SEO services at https://a.example and https://b.example",
		});
		expect(res.isSpam).toBe(true);
		expect(res.reasons).toContain("excessive_links");
		expect(res.reasons).toContain("spam_keywords");
	});

	it("flags duplicate submissions alongside suspicious shouting", () => {
		const res = evaluateLeadSpam({
			...cleanInput,
			message: "CLICK HERE NOW FOR GUARANTEED FREE CAR OFFERS TODAY EVERYWHERE",
			isDuplicate: true,
		});
		expect(res.isSpam).toBe(true);
		expect(res.reasons).toContain("duplicate_submission");
		expect(res.reasons).toContain("suspicious_text");
	});
});

describe("verifyTurnstileToken", () => {
	it("bypasses cleanly when secretKey is empty", async () => {
		const res = await verifyTurnstileToken({
			token: undefined,
			secretKey: "",
		});
		expect(res.status).toBe("bypassed_unconfigured");
	});

	it("asks for retry when token is missing while configured", async () => {
		const res = await verifyTurnstileToken({
			token: "",
			secretKey: "test-secret",
		});
		expect(res.status).toBe("retry_required");
	});

	it("verifies a valid token and matching action", async () => {
		const mockFetch = (async () =>
			new Response(JSON.stringify({ success: true, action: "lead_contact" }), {
				status: 200,
			})) as unknown as typeof fetch;

		const res = await verifyTurnstileToken({
			token: "valid-token",
			remoteIp: "1.2.3.4",
			expectedAction: "lead_contact",
			secretKey: "test-secret",
			fetchImpl: mockFetch,
		});
		expect(res.status).toBe("verified");
	});

	it("fails on action mismatch", async () => {
		const mockFetch = (async () =>
			new Response(JSON.stringify({ success: true, action: "other_action" }), {
				status: 200,
			})) as unknown as typeof fetch;

		const res = await verifyTurnstileToken({
			token: "valid-token",
			expectedAction: "lead_contact",
			secretKey: "test-secret",
			fetchImpl: mockFetch,
		});
		expect(res.status).toBe("failed");
	});

	it("returns retry_required on timeout-or-duplicate", async () => {
		const mockFetch = (async () =>
			new Response(
				JSON.stringify({
					success: false,
					"error-codes": ["timeout-or-duplicate"],
				}),
				{ status: 200 },
			)) as unknown as typeof fetch;

		const res = await verifyTurnstileToken({
			token: "expired-token",
			secretKey: "test-secret",
			fetchImpl: mockFetch,
		});
		expect(res.status).toBe("retry_required");
	});

	it("returns failed on invalid-input-response", async () => {
		const mockFetch = (async () =>
			new Response(
				JSON.stringify({
					success: false,
					"error-codes": ["invalid-input-response"],
				}),
				{ status: 200 },
			)) as unknown as typeof fetch;

		const res = await verifyTurnstileToken({
			token: "spoofed-token",
			secretKey: "test-secret",
			fetchImpl: mockFetch,
		});
		expect(res.status).toBe("failed");
	});

	it("returns retry_required on network error", async () => {
		const mockFetch = (async () => {
			throw new Error("network down");
		}) as unknown as typeof fetch;

		const res = await verifyTurnstileToken({
			token: "some-token",
			secretKey: "test-secret",
			fetchImpl: mockFetch,
		});
		expect(res.status).toBe("retry_required");
	});
});
