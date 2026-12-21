import { createFileRoute } from "@tanstack/react-router";

interface StripeEventPayload {
	id?: string;
	type?: string;
	data?: {
		object?: {
			id?: string;
			payment_intent?: string;
			success_url?: string;
			metadata?: Record<string, string>;
		};
	};
}

/** Stripe webhook handler for online vehicle reservation deposits (PRD FX-07). */
export const Route = createFileRoute("/api/webhooks/payments/stripe")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const [
					{ eq },
					{ getDb },
					{
						leadActivitiesTable,
						leadsTable,
						paymentWebhookEventsTable,
						vehicleReservationsTable,
						vehiclesTable,
					},
					{ getServerEnv },
					{ verifyStripeWebhookSignature },
					{ invalidatePublicInventoryCache },
					{ sendReservationPaidEmails },
				] = await Promise.all([
					import("drizzle-orm"),
					import("#/server/db"),
					import("#/server/db/schema"),
					import("#/server/env"),
					import("#/server/integrations/payments/stripe"),
					import("#/server/inventory-repository"),
					import("#/server/reservation-emails"),
				]);

				const secret = getServerEnv().STRIPE_WEBHOOK_SECRET.trim();
				const rawBody = await request.text();
				const sig = request.headers.get("stripe-signature");

				if (!verifyStripeWebhookSignature(rawBody, sig, secret)) {
					return new Response("Invalid Stripe signature", { status: 400 });
				}

				const event = JSON.parse(rawBody) as StripeEventPayload;
				if (!event.id || !event.type) {
					return new Response("Malformed Stripe event", { status: 400 });
				}

				const db = getDb();
				const insertedEvent = await db
					.insert(paymentWebhookEventsTable)
					.values({
						provider: "stripe",
						providerEventId: event.id,
						eventType: event.type,
					})
					.onConflictDoNothing()
					.returning({ id: paymentWebhookEventsTable.providerEventId });

				if (insertedEvent.length === 0) {
					return Response.json({ received: true, duplicate: true });
				}

				const obj = event.data?.object;
				const reservationId = obj?.metadata?.reservationId;
				if (!reservationId) {
					return Response.json({ received: true });
				}

				if (event.type === "checkout.session.completed") {
					const now = new Date();
					// Returns the reservation only when this event activated it, so the
					// confirmation emails below go out exactly once.
					const activated = await db.transaction(async (tx) => {
						const [res] = await tx
							.select()
							.from(vehicleReservationsTable)
							.where(eq(vehicleReservationsTable.id, reservationId))
							.limit(1);
						if (!res || res.status !== "pending_payment") return null;

						const holdHours = Number(
							(res.policySnapshot as { holdDurationHours?: number })
								?.holdDurationHours ?? 48,
						);
						const holdExpiresAt = new Date(
							now.getTime() + holdHours * 3600_000,
						);

						const [lead] = await tx
							.insert(leadsTable)
							.values({
								reference: `L-${res.reference}`,
								locationId: res.locationId,
								type: "availability",
								status: "new",
								name: res.customerName,
								email: res.customerEmail,
								phone: res.customerPhone,
								contactPreference: "call",
								message: `Online deposit paid ($${(res.amountCents / 100).toFixed(2)}) — Reservation ${res.reference}`,
								smsConsent: res.smsConsent,
								vehicleId: res.vehicleId,
								vehicleSnapshot: res.vehicleSnapshot,
								details: {
									reservationReference: res.reference,
									depositAmountDollars: res.amountCents / 100,
									holdExpiresAt: holdExpiresAt.toISOString(),
								},
							})
							.returning({ id: leadsTable.id });

						await tx.insert(leadActivitiesTable).values({
							leadId: lead.id,
							kind: "system",
							body: `Online deposit paid ($${(res.amountCents / 100).toFixed(2)}). Vehicle held until ${holdExpiresAt.toISOString()}.`,
						});

						await tx
							.update(vehicleReservationsTable)
							.set({
								status: "active",
								leadId: lead.id,
								providerPaymentId: obj?.payment_intent ?? null,
								paidAt: now,
								holdExpiresAt,
								updatedAt: now,
							})
							.where(eq(vehicleReservationsTable.id, res.id));

						await tx
							.update(vehiclesTable)
							.set({ status: "reserved", updatedAt: now })
							.where(eq(vehiclesTable.id, res.vehicleId));

						return { res, leadId: lead.id, holdExpiresAt };
					});

					invalidatePublicInventoryCache();

					if (activated) {
						await sendReservationPaidEmails({
							...activated,
							paidAt: now,
							paymentIntentId: obj?.payment_intent ?? null,
							receiptUrl: obj?.success_url ?? null,
						});
					}
				} else if (event.type === "checkout.session.expired") {
					await db
						.update(vehicleReservationsTable)
						.set({ status: "expired", updatedAt: new Date() })
						.where(eq(vehicleReservationsTable.id, reservationId));
				}

				return Response.json({ received: true });
			},
		},
	},
});
