import { describe, expect, it } from "vitest";
import { hmacSha256 } from "#/server/auth/crypto";
import { computeDepositCents, verifyStripeWebhookSignature } from "../stripe";

describe("Stripe reservation deposit adapter", () => {
	it("computes fixed and bounded percentage deposits", () => {
		expect(
			computeDepositCents(
				{
					depositType: "fixed",
					depositAmountCents: 50000,
					depositPercent: null,
					depositMinCents: 25000,
					depositMaxCents: 250000,
				},
				42000,
			),
		).toBe(50000);

		expect(
			computeDepositCents(
				{
					depositType: "percent",
					depositAmountCents: 50000,
					depositPercent: 2,
					depositMinCents: 25000,
					depositMaxCents: 150000,
				},
				40000,
			),
		).toBe(80000);

		// Clamped to max
		expect(
			computeDepositCents(
				{
					depositType: "percent",
					depositAmountCents: 50000,
					depositPercent: 5,
					depositMinCents: 25000,
					depositMaxCents: 150000,
				},
				90000,
			),
		).toBe(150000);
	});

	it("verifies valid Stripe webhook signatures and rejects tampered/expired ones", () => {
		const secret = "whsec_test_123";
		const body = JSON.stringify({
			id: "evt_1",
			type: "checkout.session.completed",
		});
		const ts = 1_700_000_000;
		const sig = hmacSha256(secret, `${ts}.${body}`);
		const header = `t=${ts},v1=${sig}`;

		expect(verifyStripeWebhookSignature(body, header, secret, ts + 10)).toBe(
			true,
		);
		expect(
			verifyStripeWebhookSignature(`${body} `, header, secret, ts + 10),
		).toBe(false);
		expect(
			verifyStripeWebhookSignature(body, header, "wrong_secret", ts + 10),
		).toBe(false);
		// Expired (> 5 min old)
		expect(verifyStripeWebhookSignature(body, header, secret, ts + 400)).toBe(
			false,
		);
	});
});
