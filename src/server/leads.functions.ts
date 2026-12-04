import { createServerFn } from "@tanstack/react-start";
import { and, count, eq, gte } from "drizzle-orm";
import { leadSchema } from "#/lib/leads";
import { site } from "#/lib/site";
import { getDb } from "#/server/db";
import { adminUsersTable, leadsTable } from "#/server/db/schema";
import { getServerEnv, hasDatabaseUrl } from "#/server/env";
import { inventory, recordVehicleEvent } from "./inventory-repository";
import {
	type LeadVehicleSnapshot,
	sendCustomerLeadAutoReply,
	sendDealerLeadNotification,
} from "./leads/email";
import {
	deviceTypeFrom,
	requestIpHash,
	requestUserAgent,
} from "./request-meta";

/** Per-visitor limit (PRD §12.3): this many enquiries per window from one IP. */
const MAX_LEADS_PER_WINDOW = 5;
const LEAD_RATE_WINDOW_MS = 10 * 60_000;

function newReference(): string {
	const rand = Math.floor(Math.random() * 36 ** 2)
		.toString(36)
		.padStart(2, "0");
	return `L-${Date.now().toString(36)}${rand}`.toUpperCase();
}

async function leadRecipients(): Promise<string[]> {
	const configured = getServerEnv()
		.LEAD_NOTIFY_EMAILS.split(",")
		.map((e) => e.trim())
		.filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
	if (configured.length > 0) return configured;
	const owners = await getDb()
		.select({ email: adminUsersTable.email })
		.from(adminUsersTable);
	return owners.map((o) => o.email);
}

/**
 * Receives every website enquiry (PRD §9.2): saves it with its vehicle and attribution,
 * alerts the dealership by email and sends the customer a confirmation.
 * The lead is saved before any email is sent, so a mail outage never loses it.
 */
export const submitLead = createServerFn({ method: "POST" })
	.validator(leadSchema)
	.handler(async ({ data }) => {
		const reference = newReference();
		const vehicle = data.stock ? await inventory.byStock(data.stock) : null;
		const snapshot: LeadVehicleSnapshot | null = vehicle
			? {
					stock: vehicle.stock,
					vin: vehicle.vin,
					title: vehicle.fullTitle,
					price: vehicle.price,
					url: `${site.url}/vehicle/${vehicle.slug}`,
				}
			: null;

		if (!hasDatabaseUrl()) {
			// Offline/demo mode without a database: nowhere to store it.
			console.info("[lead] (no database)", data.type, reference);
			return { ok: true as const, reference };
		}

		const db = getDb();
		const ipHash = requestIpHash();
		if (ipHash) {
			const [recent] = await db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.ipHash, ipHash),
						gte(
							leadsTable.createdAt,
							new Date(Date.now() - LEAD_RATE_WINDOW_MS),
						),
					),
				);
			if ((recent?.value ?? 0) >= MAX_LEADS_PER_WINDOW) {
				throw new Error(
					"We've received several requests from you in the last few minutes. Please call us or try again shortly.",
				);
			}
		}

		const userAgent = requestUserAgent();
		const {
			type,
			name,
			email,
			phone,
			contactPreference,
			message,
			smsConsent,
			attribution,
			consent: _consent,
			website: _website,
			stock: _stock,
			...details
		} = data;

		const [saved] = await db
			.insert(leadsTable)
			.values({
				reference,
				type,
				name,
				email: email.toLowerCase(),
				phone,
				contactPreference,
				message,
				smsConsent,
				vehicleId: vehicle?.id ?? null,
				vehicleSnapshot: snapshot ? { ...snapshot } : null,
				details: JSON.parse(JSON.stringify(details)) as Record<string, unknown>,
				sourceUrl: attribution?.pageUrl ?? "",
				landingUrl: attribution?.landingUrl ?? "",
				referrer: attribution?.referrer ?? "",
				utm: attribution?.utm ?? {},
				deviceType: deviceTypeFrom(userAgent),
				userAgent,
				ipHash,
			})
			.returning({ id: leadsTable.id });

		if (vehicle) void recordVehicleEvent(vehicle.id, "inquiry");

		// Await the emails: serverless functions can stop as soon as the response is sent.
		const recipients = await leadRecipients();
		const [dealer, customer] = await Promise.all([
			recipients.length > 0
				? sendDealerLeadNotification({
						to: recipients,
						lead: data,
						reference,
						vehicle: snapshot,
						sourceUrl: attribution?.pageUrl ?? "",
					})
				: Promise.resolve({
						ok: false as const,
						error: "No lead recipients configured",
					}),
			sendCustomerLeadAutoReply({
				lead: data,
				reference,
				vehicle: snapshot,
				replyTo: recipients[0],
			}),
		]);

		const errors = [
			dealer.ok ? null : `dealer: ${dealer.error}`,
			customer.ok ? null : `customer: ${customer.error}`,
		].filter(Boolean);
		if (errors.length) console.error("[lead] email problem", reference, errors);
		await db
			.update(leadsTable)
			.set({
				notifiedAt: dealer.ok ? new Date() : null,
				notifyError: errors.length ? errors.join("; ").slice(0, 500) : null,
			})
			.where(eq(leadsTable.id, saved.id));

		return { ok: true as const, reference };
	});
