import { constantTimeHexEqual, hmacSha256 } from "#/server/auth/crypto";
import { getServerEnv } from "#/server/env";

/**
 * Stripe REST adapter for online vehicle reservation deposits (PRD FX-07).
 * Confirmed model: immediate charge + refundable via Stripe Checkout (PCI SAQ-A —
 * card details never touch Auto Royal's servers).
 */

const STRIPE_API = "https://api.stripe.com/v1";
const WEBHOOK_TOLERANCE_SECONDS = 300;

export function isStripeConfigured(): boolean {
	return Boolean(getServerEnv().STRIPE_SECRET_KEY.trim());
}

/** Calculate deposit in cents from policy rules and vehicle price (dollars). */
export function computeDepositCents(
	policy: {
		depositType: string;
		depositAmountCents: number;
		depositPercent?: number | null;
		depositMinCents: number;
		depositMaxCents: number;
	},
	vehiclePriceDollars: number,
): number {
	if (
		policy.depositType === "percent" &&
		policy.depositPercent &&
		policy.depositPercent > 0 &&
		vehiclePriceDollars > 0
	) {
		const raw = Math.round(
			vehiclePriceDollars * 100 * (policy.depositPercent / 100),
		);
		return Math.min(
			Math.max(raw, policy.depositMinCents),
			policy.depositMaxCents,
		);
	}
	return Math.max(policy.depositAmountCents, 100);
}

export interface StripeCheckoutInput {
	reservationId: string;
	reference: string;
	amountCents: number;
	vehicleTitle: string;
	stock: string;
	vin: string;
	customerEmail: string;
	successUrl: string;
	cancelUrl: string;
	expiresAtUnix: number;
}

export async function createStripeCheckoutSession(
	input: StripeCheckoutInput,
): Promise<{ checkoutId: string; checkoutUrl: string }> {
	const secretKey = getServerEnv().STRIPE_SECRET_KEY.trim();
	if (!secretKey) {
		throw new Error(
			"Stripe is not configured yet. Add STRIPE_SECRET_KEY in environment settings.",
		);
	}

	const params = new URLSearchParams();
	params.set("mode", "payment");
	params.set("allowed_payment_method_types[0]", "card");
	params.set("customer_email", input.customerEmail);
	params.set("success_url", input.successUrl);
	params.set("cancel_url", input.cancelUrl);
	params.set("expires_at", String(input.expiresAtUnix));
	params.set("client_reference_id", input.reference);
	params.set("line_items[0][quantity]", "1");
	params.set("line_items[0][price_data][currency]", "usd");
	params.set(
		"line_items[0][price_data][unit_amount]",
		String(input.amountCents),
	);
	params.set(
		"line_items[0][price_data][product_data][name]",
		`Vehicle Reservation Deposit — ${input.vehicleTitle}`,
	);
	params.set(
		"line_items[0][price_data][product_data][description]",
		`Stock ${input.stock}${input.vin ? ` · VIN ${input.vin}` : ""} · Ref ${input.reference}`,
	);
	params.set("metadata[reservationId]", input.reservationId);
	params.set("metadata[reference]", input.reference);
	params.set("metadata[stock]", input.stock);
	params.set(
		"payment_intent_data[metadata][reservationId]",
		input.reservationId,
	);
	params.set("payment_intent_data[metadata][reference]", input.reference);

	const res = await fetch(`${STRIPE_API}/checkout/sessions`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${secretKey}`,
			"Content-Type": "application/x-www-form-urlencoded",
			"Idempotency-Key": `res-checkout-${input.reservationId}`,
		},
		body: params.toString(),
		signal: AbortSignal.timeout(10_000),
	});

	const json = (await res.json()) as {
		id?: string;
		url?: string;
		error?: { message?: string };
	};
	if (!res.ok || !json.id || !json.url) {
		throw new Error(
			json.error?.message || `Stripe checkout error (HTTP ${res.status})`,
		);
	}
	return { checkoutId: json.id, checkoutUrl: json.url };
}

export async function refundStripePayment({
	paymentIntentId,
	amountCents,
	reason,
	idempotencyKey,
}: {
	paymentIntentId: string;
	amountCents?: number;
	reason?: string;
	idempotencyKey: string;
}): Promise<{ refundId: string; amountCents: number }> {
	const secretKey = getServerEnv().STRIPE_SECRET_KEY.trim();
	if (!secretKey) {
		throw new Error("STRIPE_SECRET_KEY is not configured.");
	}
	const params = new URLSearchParams();
	params.set("payment_intent", paymentIntentId);
	if (amountCents !== undefined) params.set("amount", String(amountCents));
	if (reason) params.set("metadata[dealer_reason]", reason.slice(0, 400));

	const res = await fetch(`${STRIPE_API}/refunds`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${secretKey}`,
			"Content-Type": "application/x-www-form-urlencoded",
			"Idempotency-Key": idempotencyKey,
		},
		body: params.toString(),
		signal: AbortSignal.timeout(10_000),
	});

	const json = (await res.json()) as {
		id?: string;
		amount?: number;
		error?: { message?: string };
	};
	if (!res.ok || !json.id) {
		throw new Error(
			json.error?.message || `Stripe refund failed (HTTP ${res.status})`,
		);
	}
	return { refundId: json.id, amountCents: json.amount ?? amountCents ?? 0 };
}

/**
 * Card brand / last 4 and charge ID for a paid deposit, for the buyer's receipt.
 * Best effort: returns null on any failure so the receipt still sends without them.
 */
export async function getStripePaymentDetails(
	paymentIntentId: string,
): Promise<{
	brand: string;
	last4: string;
	chargeId: string | null;
} | null> {
	const secretKey = getServerEnv().STRIPE_SECRET_KEY.trim();
	if (!secretKey || !paymentIntentId) return null;
	try {
		const res = await fetch(
			`${STRIPE_API}/payment_intents/${encodeURIComponent(paymentIntentId)}?expand[]=latest_charge`,
			{
				headers: { Authorization: `Bearer ${secretKey}` },
				signal: AbortSignal.timeout(8_000),
			},
		);
		if (!res.ok) return null;
		const json = (await res.json()) as {
			latest_charge?: {
				id?: string;
				payment_method_details?: { card?: { brand?: string; last4?: string } };
			} | null;
		};
		const charge = json.latest_charge;
		const card = charge?.payment_method_details?.card;
		return {
			brand: card?.brand ?? "",
			last4: card?.last4 ?? "",
			chargeId: charge?.id ?? null,
		};
	} catch {
		return null;
	}
}

/** Verify Stripe's `Stripe-Signature` header (t=...,v1=...) in constant time. */
export function verifyStripeWebhookSignature(
	rawBody: string,
	signatureHeader: string | null,
	webhookSecret: string,
	nowUnixSeconds = Math.floor(Date.now() / 1000),
): boolean {
	if (!signatureHeader || !webhookSecret) return false;
	const parts = signatureHeader.split(",").map((s) => s.trim());
	let timestamp = "";
	const v1Signatures: string[] = [];
	for (const part of parts) {
		const [k, v] = part.split("=");
		if (k === "t" && v) timestamp = v;
		if (k === "v1" && v) v1Signatures.push(v);
	}
	const ts = Number.parseInt(timestamp, 10);
	if (!Number.isFinite(ts) || v1Signatures.length === 0) return false;
	if (Math.abs(nowUnixSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) return false;

	const expected = hmacSha256(webhookSecret, `${timestamp}.${rawBody}`);
	return v1Signatures.some((sig) => constantTimeHexEqual(sig, expected));
}
