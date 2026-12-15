import { createServerFn } from "@tanstack/react-start";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "#/server/db";
import { leadsTable, marketingOptOutsTable } from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";

const optOutSchema = z
	.object({
		email: z.string().trim().max(200).default(""),
		phone: z.string().trim().max(40).default(""),
		/** Honeypot: real people never fill this. */
		website: z.string().max(200).optional(),
	})
	.refine((v) => v.email !== "" || v.phone.replace(/\D/g, "").length >= 10, {
		message: "Enter your email address or a 10-digit phone number.",
	})
	.refine(
		(v) => v.email === "" || z.string().email().safeParse(v.email).success,
		{
			message: "Enter a valid email address.",
		},
	);

/** Last 10 digits, so "+1 (425) 555-0100" and "4255550100" match. */
const phoneKey = (p: string) => p.replace(/\D/g, "").slice(-10);

/**
 * Public marketing opt-out (Privacy Policy "Your choices"). Records the opt-out per email /
 * phone and marks every matching lead, so no one on the team markets to them again.
 * Messages about an inquiry the customer started are not affected.
 */
export const optOutOfMarketingFn = createServerFn({ method: "POST" })
	.validator(optOutSchema)
	.handler(async ({ data }) => {
		// Bots get the same answer, but nothing is written.
		if (data.website) return { ok: true as const };
		if (!hasDatabaseUrl()) return { ok: true as const };
		const db = getDb();
		const email = data.email.toLowerCase();
		const phone = phoneKey(data.phone);
		const now = new Date();

		await db.transaction(async (tx) => {
			if (email) {
				await tx
					.insert(marketingOptOutsTable)
					.values({ channel: "email", address: email, source: "website" })
					.onConflictDoNothing();
			}
			if (phone) {
				await tx
					.insert(marketingOptOutsTable)
					.values({ channel: "sms", address: phone, source: "website" })
					.onConflictDoNothing();
			}
			const matches = [
				...(email ? [eq(leadsTable.email, email)] : []),
				...(phone
					? [
							sql`right(regexp_replace(${leadsTable.phone}, '\\D', '', 'g'), 10) = ${phone}`,
						]
					: []),
			];
			await tx
				.update(leadsTable)
				.set({
					marketingEmailConsent: false,
					marketingSmsConsent: false,
					marketingOptedOutAt: now,
				})
				.where(and(or(...matches), isNull(leadsTable.marketingOptedOutAt)));
		});
		return { ok: true as const };
	});
