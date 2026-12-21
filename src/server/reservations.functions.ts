import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { canAccessLocation } from "#/lib/admin/permissions";
import { site } from "#/lib/site";
import { generateOpaqueToken, sha256 } from "#/server/auth/crypto";
import {
	recordAuditLog,
	requirePermission,
	verifySensitiveActionStepUp,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import {
	reservationPoliciesTable,
	vehicleReservationsTable,
	vehiclesTable,
} from "#/server/db/schema";
import { getServerEnv, hasDatabaseUrl } from "#/server/env";
import {
	computeDepositCents,
	createStripeCheckoutSession,
	isStripeConfigured,
	refundStripePayment,
} from "#/server/integrations/payments/stripe";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import { requestIpHash } from "#/server/request-meta";
import { expireStaleReservationsIfDue } from "#/server/reservations-expiry";

function newReservationReference(): string {
	const rand = Math.floor(Math.random() * 36 ** 3)
		.toString(36)
		.padStart(3, "0");
	return `RES-${Date.now().toString(36).slice(-5)}${rand}`.toUpperCase();
}

async function getEffectiveReservationPolicy(locationId?: string | null) {
	if (!hasDatabaseUrl()) return null;
	const db = getDb();
	if (locationId) {
		const [locPolicy] = await withDbRetry(() =>
			db
				.select()
				.from(reservationPoliciesTable)
				.where(eq(reservationPoliciesTable.locationId, locationId))
				.limit(1),
		);
		if (locPolicy) return locPolicy;
	}
	const [def] = await withDbRetry(() =>
		db
			.select()
			.from(reservationPoliciesTable)
			.where(eq(reservationPoliciesTable.id, "default"))
			.limit(1),
	);
	return def ?? null;
}

/** Public: check if a vehicle can be reserved online right now and return deposit terms. */
export const getVehicleReservationOfferFn = createServerFn({ method: "GET" })
	.validator(z.object({ vehicleId: z.number().int().positive() }))
	.handler(async ({ data }) => {
		if (!hasDatabaseUrl() || !isStripeConfigured()) {
			return { eligible: false as const };
		}
		await expireStaleReservationsIfDue();
		const db = getDb();
		const [v] = await withDbRetry(() =>
			db
				.select()
				.from(vehiclesTable)
				.where(eq(vehiclesTable.id, data.vehicleId))
				.limit(1),
		);
		if (!v || !v.published || v.archived || v.status !== "available") {
			return { eligible: false as const };
		}
		const policy = await getEffectiveReservationPolicy(v.locationId);
		if (!policy || !policy.enabled) return { eligible: false as const };
		if (v.callForPrice && !policy.allowCallForPrice) {
			return { eligible: false as const };
		}
		if (v.price < policy.minVehiclePrice) return { eligible: false as const };
		if (policy.excludedCategories.includes(v.category)) {
			return { eligible: false as const };
		}

		// Check if another buyer is currently in checkout or holding this car
		const [activeLock] = await db
			.select({ id: vehicleReservationsTable.id })
			.from(vehicleReservationsTable)
			.where(
				and(
					eq(vehicleReservationsTable.vehicleId, v.id),
					inArray(vehicleReservationsTable.status, [
						"pending_payment",
						"active",
					]),
				),
			)
			.limit(1);
		if (activeLock) {
			return { eligible: false as const, busy: true as const };
		}

		const amountCents = computeDepositCents(policy, v.price);
		return {
			eligible: true as const,
			amountCents,
			holdDurationHours: policy.holdDurationHours,
			refundable: policy.refundable,
			policySummary: policy.policySummary,
			termsMarkdown: policy.termsMarkdown,
			termsVersion: policy.termsVersion,
		};
	});

/** Public: lock a vehicle atomically and create a Stripe Checkout session (immediate refundable charge). */
export const createReservationCheckoutFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			vehicleId: z.number().int().positive(),
			name: z.string().trim().min(2, "Enter your full name").max(100),
			email: z.string().trim().email("Enter a valid email address"),
			phone: z.string().trim().min(7, "Enter a valid phone number").max(30),
			smsConsent: z.boolean().default(false),
			termsAccepted: z.literal(true, {
				message: "Please accept the deposit and hold terms to continue.",
			}),
		}),
	)
	.handler(async ({ data }) => {
		if (!hasDatabaseUrl() || !isStripeConfigured()) {
			throw new Error("Online reservations are not currently available.");
		}

		const reference = newReservationReference();
		const accessToken = generateOpaqueToken(24);
		const accessTokenHash = sha256(accessToken);
		const ipHash = requestIpHash();

		const locked = await getDb().transaction(async (tx) => {
			// Row-level lock on the vehicle prevents concurrent checkouts.
			const rows = await tx.execute(
				sql`select id, stock, vin, slug, full_title, price, category, call_for_price, status, published, archived, location_id from public.vehicles where id = ${data.vehicleId} for update`,
			);
			const v = (
				rows as unknown as {
					id: number;
					stock: string;
					vin: string;
					slug: string;
					full_title: string;
					price: number;
					category: string;
					call_for_price: boolean;
					status: string;
					published: boolean;
					archived: boolean;
					location_id: string;
				}[]
			)[0];

			if (!v || !v.published || v.archived || v.status !== "available") {
				throw new Error("This vehicle is no longer available to reserve.");
			}

			const policy = await getEffectiveReservationPolicy(v.location_id);
			if (!policy || !policy.enabled) {
				throw new Error("Online reservations are currently paused.");
			}
			if (v.call_for_price && !policy.allowCallForPrice) {
				throw new Error("Please contact us directly to reserve this vehicle.");
			}

			const now = new Date();
			// Release any stale pending_payment locks on this car before inserting.
			await tx
				.update(vehicleReservationsTable)
				.set({ status: "expired", updatedAt: now })
				.where(
					and(
						eq(vehicleReservationsTable.vehicleId, v.id),
						eq(vehicleReservationsTable.status, "pending_payment"),
						lt(vehicleReservationsTable.checkoutExpiresAt, now),
					),
				);

			const amountCents = computeDepositCents(policy, v.price);
			const lockMins = Math.max(policy.checkoutLockMinutes, 10);
			const checkoutExpiresAt = new Date(now.getTime() + lockMins * 60_000);

			try {
				const [res] = await tx
					.insert(vehicleReservationsTable)
					.values({
						reference,
						accessTokenHash,
						vehicleId: v.id,
						locationId: v.location_id,
						status: "pending_payment",
						customerName: data.name,
						customerEmail: data.email.toLowerCase(),
						customerPhone: data.phone,
						smsConsent: data.smsConsent,
						provider: "stripe",
						amountCents,
						currency: "usd",
						captureMode: "charge",
						checkoutExpiresAt,
						termsVersion: policy.termsVersion,
						termsAcceptedAt: now,
						policySnapshot: {
							holdDurationHours: policy.holdDurationHours,
							refundable: policy.refundable,
							policySummary: policy.policySummary,
							termsMarkdown: policy.termsMarkdown,
						},
						vehicleSnapshot: {
							id: v.id,
							stock: v.stock,
							vin: v.vin,
							slug: v.slug,
							title: v.full_title,
							price: v.price,
						},
						ipHash,
					})
					.returning({ id: vehicleReservationsTable.id });

				return {
					reservationId: res.id,
					amountCents,
					checkoutExpiresAt,
					vehicle: v,
				};
			} catch (err) {
				const msg = err instanceof Error ? err.message : "";
				if (
					msg.includes("uq_vehicle_reservations_active_lock") ||
					msg.includes("duplicate key")
				) {
					throw new Error(
						"Another shopper is currently completing a reservation for this vehicle. Please check back in a few minutes.",
					);
				}
				throw err;
			}
		});

		const base = site.url.replace(/\/$/, "");
		try {
			const session = await createStripeCheckoutSession({
				reservationId: locked.reservationId,
				reference,
				amountCents: locked.amountCents,
				vehicleTitle: locked.vehicle.full_title,
				stock: locked.vehicle.stock,
				vin: locked.vehicle.vin,
				customerEmail: data.email.toLowerCase(),
				successUrl: `${base}/reservation/${encodeURIComponent(reference)}?token=${encodeURIComponent(accessToken)}`,
				cancelUrl: `${base}/vehicle/${encodeURIComponent(locked.vehicle.slug)}?reserve=cancelled`,
				expiresAtUnix: Math.max(
					Math.floor(locked.checkoutExpiresAt.getTime() / 1000),
					Math.floor(Date.now() / 1000) + 30 * 60,
				),
			});

			await getDb()
				.update(vehicleReservationsTable)
				.set({ providerCheckoutId: session.checkoutId, updatedAt: new Date() })
				.where(eq(vehicleReservationsTable.id, locked.reservationId));

			return {
				ok: true as const,
				reference,
				checkoutUrl: session.checkoutUrl,
			};
		} catch (err) {
			// Roll back pending lock if Stripe session creation failed.
			await getDb()
				.update(vehicleReservationsTable)
				.set({ status: "failed", updatedAt: new Date() })
				.where(eq(vehicleReservationsTable.id, locked.reservationId))
				.catch(() => {});
			throw err;
		}
	});

/** Public: buyer reservation confirmation & status page (requires reference + token). */
export const getReservationReceiptFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			reference: z.string().min(4).max(40),
			token: z.string().min(10).max(200),
		}),
	)
	.handler(async ({ data }) => {
		if (!hasDatabaseUrl()) return null;
		const db = getDb();
		const [row] = await withDbRetry(() =>
			db
				.select()
				.from(vehicleReservationsTable)
				.where(
					and(
						eq(
							vehicleReservationsTable.reference,
							data.reference.toUpperCase(),
						),
						eq(vehicleReservationsTable.accessTokenHash, sha256(data.token)),
					),
				)
				.limit(1),
		);
		if (!row) return null;
		return {
			reference: row.reference,
			status: row.status,
			customerName: row.customerName,
			amountCents: row.amountCents,
			refundedCents: row.refundedCents,
			paidAt: row.paidAt?.toISOString() ?? null,
			holdExpiresAt: row.holdExpiresAt?.toISOString() ?? null,
			vehicle: row.vehicleSnapshot as {
				title?: string;
				stock?: string;
				vin?: string;
				slug?: string;
				price?: number;
			},
			policy: row.policySnapshot as {
				holdDurationHours?: number;
				refundable?: boolean;
				policySummary?: string;
			},
		};
	});

/** Admin: list reservations scoped to the user's allowed locations. */
export const adminListReservationsFn = createServerFn({
	method: "GET",
}).handler(async () => {
	const auth = await requirePermission("reservations.read");
	await expireStaleReservationsIfDue();
	const db = getDb();
	const [rows, policy] = await withDbRetry(() =>
		Promise.all([
			db
				.select()
				.from(vehicleReservationsTable)
				.orderBy(desc(vehicleReservationsTable.createdAt))
				.limit(200),
			getEffectiveReservationPolicy(null),
		]),
	);

	const visible = rows.filter((r) =>
		canAccessLocation(auth.user, r.locationId),
	);
	const iso = (d: Date | null) => d?.toISOString() ?? null;
	return {
		stripeConfigured: isStripeConfigured(),
		stripeTestMode: getServerEnv()
			.STRIPE_SECRET_KEY.trim()
			.startsWith("sk_test_"),
		policy,
		reservations: visible.map((r) => {
			const snap = (r.policySnapshot ?? {}) as {
				holdDurationHours?: number;
				refundable?: boolean;
			};
			return {
				id: r.id,
				reference: r.reference,
				vehicleId: r.vehicleId,
				locationId: r.locationId,
				leadId: r.leadId,
				status: r.status,
				customerName: r.customerName,
				customerEmail: r.customerEmail,
				customerPhone: r.customerPhone,
				smsConsent: r.smsConsent,
				amountCents: r.amountCents,
				refundedCents: r.refundedCents,
				refundReason: r.refundReason,
				providerCheckoutId: r.providerCheckoutId,
				providerPaymentId: r.providerPaymentId,
				termsVersion: r.termsVersion,
				termsAcceptedAt: iso(r.termsAcceptedAt),
				paidAt: iso(r.paidAt),
				holdExpiresAt: iso(r.holdExpiresAt),
				checkoutExpiresAt: r.checkoutExpiresAt.toISOString(),
				convertedAt: iso(r.convertedAt),
				refundedAt: iso(r.refundedAt),
				releasedAt: iso(r.releasedAt),
				extendedCount: r.extendedCount,
				policy: {
					holdDurationHours: snap.holdDurationHours ?? null,
					refundable: snap.refundable ?? null,
				},
				vehicle: r.vehicleSnapshot as {
					title?: string;
					stock?: string;
					vin?: string;
					slug?: string;
					price?: number;
				},
				createdAt: r.createdAt.toISOString(),
				updatedAt: r.updatedAt.toISOString(),
			};
		}),
	};
});

/** Admin (Owner): update global reservation & deposit policy. */
export const adminSaveReservationPolicyFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			enabled: z.boolean(),
			depositType: z.enum(["fixed", "percent"]),
			depositAmountCents: z.number().int().min(100).max(5_000_000),
			depositPercent: z.number().min(0.5).max(25).nullable().optional(),
			depositMinCents: z.number().int().min(100).max(5_000_000).default(25000),
			depositMaxCents: z.number().int().min(100).max(5_000_000).default(250000),
			holdDurationHours: z.number().int().min(1).max(336),
			checkoutLockMinutes: z.number().int().min(10).max(60).default(15),
			refundable: z.boolean().default(true),
			allowCallForPrice: z.boolean().default(false),
			minVehiclePrice: z.number().int().min(0).default(0),
			policySummary: z.string().trim().min(10).max(600),
			termsMarkdown: z.string().trim().min(20).max(4000),
			termsVersion: z.string().trim().min(2).max(40),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		if (data.enabled && !isStripeConfigured()) {
			throw new Error(
				"Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in your environment before enabling live deposits.",
			);
		}
		const now = new Date();
		await getDb()
			.insert(reservationPoliciesTable)
			.values({
				id: "default",
				...data,
				depositPercent: data.depositPercent ?? null,
				captureMode: "charge",
				updatedBy: auth.user.email,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: reservationPoliciesTable.id,
				set: {
					...data,
					depositPercent: data.depositPercent ?? null,
					captureMode: "charge",
					updatedBy: auth.user.email,
					updatedAt: now,
				},
			});

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "reservation_policy_updated",
			summary: `Reservation deposits ${data.enabled ? "enabled" : "disabled"} ($${(data.depositAmountCents / 100).toFixed(0)} / ${data.holdDurationHours}h hold)`,
		});
		return { ok: true as const };
	});

/** Admin: extend an active reservation hold by N hours. */
export const adminExtendReservationFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			extraHours: z.number().int().min(1).max(168).default(24),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("reservations.manage");
		const db = getDb();
		const [res] = await db
			.select()
			.from(vehicleReservationsTable)
			.where(eq(vehicleReservationsTable.id, data.id))
			.limit(1);
		if (!res || res.status !== "active") {
			throw new Error("Only active reservations can be extended.");
		}
		const base = res.holdExpiresAt ?? new Date();
		const nextExpiry = new Date(
			Math.max(base.getTime(), Date.now()) + data.extraHours * 3600_000,
		);
		await db
			.update(vehicleReservationsTable)
			.set({
				holdExpiresAt: nextExpiry,
				extendedCount: res.extendedCount + 1,
				managedByUserId: auth.user.id,
				updatedAt: new Date(),
			})
			.where(eq(vehicleReservationsTable.id, res.id));

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: res.locationId,
			vehicleId: res.vehicleId,
			action: "reservation_extended",
			summary: `Extended reservation ${res.reference} by ${data.extraHours}h`,
		});
		return { ok: true as const, holdExpiresAt: nextExpiry.toISOString() };
	});

/** Admin: apply deposit to completed purchase & mark vehicle sold. */
export const adminConvertReservationFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("reservations.manage");
		const now = new Date();
		const row = await getDb().transaction(async (tx) => {
			const [res] = await tx
				.select()
				.from(vehicleReservationsTable)
				.where(eq(vehicleReservationsTable.id, data.id))
				.limit(1);
			if (!res || res.status !== "active") {
				throw new Error("Only active reservations can be converted to a sale.");
			}
			await tx
				.update(vehicleReservationsTable)
				.set({
					status: "converted",
					convertedAt: now,
					managedByUserId: auth.user.id,
					updatedAt: now,
				})
				.where(eq(vehicleReservationsTable.id, res.id));
			await tx
				.update(vehiclesTable)
				.set({
					status: "sold",
					soldAt: now,
					featuredOrder: null,
					updatedAt: now,
				})
				.where(eq(vehiclesTable.id, res.vehicleId));
			return res;
		});

		invalidatePublicInventoryCache();
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: row.locationId,
			vehicleId: row.vehicleId,
			action: "reservation_converted",
			summary: `Converted reservation ${row.reference} to completed sale`,
		});
		return { ok: true as const };
	});

/** Admin: refund deposit via Stripe (step-up MFA) and release vehicle back to available. */
export const adminRefundReservationFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			reason: z.string().trim().max(300).default("Customer requested refund"),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("reservations.refund");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Verification required before issuing a refund.");
		}
		const db = getDb();
		const [res] = await db
			.select()
			.from(vehicleReservationsTable)
			.where(eq(vehicleReservationsTable.id, data.id))
			.limit(1);
		if (!res || (res.status !== "active" && res.status !== "expired")) {
			throw new Error("This reservation cannot be refunded.");
		}

		let refundedCents = res.amountCents;
		if (res.providerPaymentId) {
			const refund = await refundStripePayment({
				paymentIntentId: res.providerPaymentId,
				amountCents: res.amountCents - res.refundedCents,
				reason: data.reason,
				idempotencyKey: `res-refund-${res.id}`,
			});
			refundedCents = res.refundedCents + refund.amountCents;
		}

		const now = new Date();
		await db.transaction(async (tx) => {
			await tx
				.update(vehicleReservationsTable)
				.set({
					status: "refunded",
					refundedCents,
					refundedAt: now,
					releasedAt: now,
					refundReason: data.reason,
					managedByUserId: auth.user.id,
					updatedAt: now,
				})
				.where(eq(vehicleReservationsTable.id, res.id));

			await tx
				.update(vehiclesTable)
				.set({ status: "available", updatedAt: now })
				.where(
					and(
						eq(vehiclesTable.id, res.vehicleId),
						eq(vehiclesTable.status, "reserved"),
					),
				);
		});

		invalidatePublicInventoryCache();
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: res.locationId,
			vehicleId: res.vehicleId,
			action: "reservation_refunded",
			summary: `Refunded $${(refundedCents / 100).toFixed(2)} for reservation ${res.reference} (${data.reason})`,
		});
		return { ok: true as const };
	});
