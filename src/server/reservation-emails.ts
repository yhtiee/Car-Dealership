import { getDb } from "#/server/db";
import {
	leadActivitiesTable,
	type vehicleReservationsTable,
} from "#/server/db/schema";
import {
	type ReservationPaidEmailArgs,
	sendCustomerReservationReceipt,
	sendDealerReservationPaid,
} from "#/server/email/reservations";
import { getStripePaymentDetails } from "#/server/integrations/payments/stripe";
import { dealerNotifyRecipients } from "#/server/notify-recipients";

type ReservationRow = typeof vehicleReservationsTable.$inferSelect;

/**
 * After Stripe confirms a deposit: alert the dealership and send the buyer a receipt.
 * Never throws: email trouble is logged on the lead and must not fail the webhook.
 */
export async function sendReservationPaidEmails(args: {
	res: ReservationRow;
	leadId: string;
	holdExpiresAt: Date;
	paidAt: Date;
	paymentIntentId: string | null;
	receiptUrl: string | null;
}): Promise<void> {
	const { res } = args;
	try {
		const policy = (res.policySnapshot ?? {}) as {
			refundable?: boolean;
			policySummary?: string;
		};
		const [payment, recipients] = await Promise.all([
			args.paymentIntentId
				? getStripePaymentDetails(args.paymentIntentId)
				: Promise.resolve(null),
			dealerNotifyRecipients(res.locationId).catch((err) => {
				console.error("[reservation] could not load recipients", err);
				return [] as string[];
			}),
		]);

		const emailArgs: ReservationPaidEmailArgs = {
			reference: res.reference,
			customer: {
				name: res.customerName,
				email: res.customerEmail,
				phone: res.customerPhone,
			},
			vehicle: (res.vehicleSnapshot ??
				{}) as ReservationPaidEmailArgs["vehicle"],
			amountCents: res.amountCents,
			paidAt: args.paidAt,
			holdExpiresAt: args.holdExpiresAt,
			refundable: policy.refundable !== false,
			policySummary: policy.policySummary,
			paymentMethod: payment?.last4
				? { brand: payment.brand, last4: payment.last4 }
				: null,
			transactionId: payment?.chargeId ?? args.paymentIntentId,
			receiptUrl: args.receiptUrl,
			leadId: args.leadId,
		};

		const replyTo = recipients[0];
		const [customer, dealer] = await Promise.allSettled([
			sendCustomerReservationReceipt({ ...emailArgs, replyTo }),
			sendDealerReservationPaid({ ...emailArgs, to: recipients }),
		]);
		const failed = (r: typeof customer) =>
			r.status === "rejected"
				? String(r.reason)
				: r.value.ok
					? null
					: r.value.error;
		const customerError = failed(customer);
		const dealerError = failed(dealer);
		if (customerError)
			console.error("[reservation] receipt email failed", customerError);
		if (dealerError)
			console.error("[reservation] dealer email failed", dealerError);

		const body =
			!customerError && !dealerError
				? "Deposit receipt emailed to the customer and alert sent to the dealership."
				: [
						customerError
							? `Receipt email to customer failed: ${customerError}`
							: "Receipt emailed to the customer.",
						dealerError
							? `Dealership alert failed: ${dealerError}`
							: "Dealership alert sent.",
					].join(" ");
		await getDb()
			.insert(leadActivitiesTable)
			.values({ leadId: args.leadId, kind: "system", body })
			.catch((err) =>
				console.error("[reservation] activity insert failed", err),
			);
	} catch (err) {
		console.error("[reservation] confirmation emails failed", err);
	}
}
