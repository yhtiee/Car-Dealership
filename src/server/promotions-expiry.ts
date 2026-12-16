import { and, eq, isNotNull, lte } from "drizzle-orm";
import { getDb } from "#/server/db";
import {
	adminNotificationsTable,
	auditLogsTable,
	vehiclesTable,
} from "#/server/db/schema";
import {
	type EndedPromotion,
	sendPromotionsEndedEmail,
} from "#/server/email/promotions";
import { hasDatabaseUrl } from "#/server/env";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import { dealerNotifyRecipients } from "#/server/notify-recipients";
import { type PromoType, promoHeadline } from "#/types/vehicle";

/**
 * Clears promotions whose expiry has passed, then tells the dealership: an audit-log
 * entry and a dashboard notice per car, plus one summary email per location.
 *
 * The public site already hides an expired promotion the moment it ends (it is applied
 * per read); this sweep removes the stored offer so it can't come back if the dates are
 * edited, and is what notifies the admins. Runs from `/api/cron/promotions-expire` and
 * as a throttled sweep on public inventory reads (so it works without a cron too).
 */

const LAZY_SWEEP_INTERVAL_MS = 5 * 60_000;
let lastSweepAt = 0;

const CLEARED = {
	promoLabel: "",
	promoConditions: "",
	promoType: "other",
	promoAmount: null,
	promoStartsAt: null,
	promoExpiresAt: null,
	promoFeatured: false,
} as const;

export async function expireEndedPromotions(): Promise<{
	ended: number;
	emailed: number;
	emailErrors: string[];
}> {
	if (!hasDatabaseUrl()) return { ended: 0, emailed: 0, emailErrors: [] };
	const db = getDb();
	const now = new Date();

	const due = await db
		.select({
			id: vehiclesTable.id,
			locationId: vehiclesTable.locationId,
			title: vehiclesTable.fullTitle,
			stock: vehiclesTable.stock,
			promoLabel: vehiclesTable.promoLabel,
			promoType: vehiclesTable.promoType,
			promoAmount: vehiclesTable.promoAmount,
			promoExpiresAt: vehiclesTable.promoExpiresAt,
		})
		.from(vehiclesTable)
		.where(
			and(
				isNotNull(vehiclesTable.promoExpiresAt),
				lte(vehiclesTable.promoExpiresAt, now),
			),
		);

	const byLocation = new Map<string, EndedPromotion[]>();
	for (const v of due) {
		const headline = promoHeadline(
			v.promoLabel,
			v.promoType as PromoType,
			v.promoAmount,
		);
		const offer = headline || "Promotion";
		const endedAt = v.promoExpiresAt ?? now;
		const cleared = await db.transaction(async (tx) => {
			// Re-check inside the update so an admin edit made meanwhile wins.
			const rows = await tx
				.update(vehiclesTable)
				.set({ ...CLEARED, updatedAt: now })
				.where(
					and(
						eq(vehiclesTable.id, v.id),
						isNotNull(vehiclesTable.promoExpiresAt),
						lte(vehiclesTable.promoExpiresAt, now),
					),
				)
				.returning({ id: vehiclesTable.id });
			if (rows.length === 0) return false;
			// A leftover date with no offer was never shown: clear it quietly.
			if (!headline) return false;
			await tx.insert(auditLogsTable).values({
				actorEmail: "system",
				locationId: v.locationId,
				action: "promotion_expired",
				vehicleId: v.id,
				vehicleTitle: v.title,
				summary: `Promotion "${offer}" ended and was removed`,
				metadata: {
					offer,
					promoType: v.promoType,
					promoAmount: v.promoAmount,
					endedAt: endedAt.toISOString(),
				},
			});
			await tx.insert(adminNotificationsTable).values({
				kind: "promo_expired",
				title: `Promotion ended: ${v.title}`,
				body: `"${offer}" ended and was removed. The car is back at its regular price.`,
				vehicleId: v.id,
				metadata: { offer, stock: v.stock, endedAt: endedAt.toISOString() },
			});
			return true;
		});
		if (!cleared) continue;
		const list = byLocation.get(v.locationId) ?? [];
		list.push({
			vehicleId: v.id,
			title: v.title,
			stock: v.stock,
			offer,
			endedAt,
		});
		byLocation.set(v.locationId, list);
	}

	const ended = [...byLocation.values()].reduce((n, l) => n + l.length, 0);
	if (due.length > 0) invalidatePublicInventoryCache();

	let emailed = 0;
	const emailErrors: string[] = [];
	for (const [locationId, cars] of byLocation) {
		const to = await dealerNotifyRecipients(locationId).catch(() => []);
		const res = await sendPromotionsEndedEmail(to, cars);
		if (res.ok) emailed += to.length > 0 ? 1 : 0;
		else emailErrors.push(res.error);
	}

	lastSweepAt = Date.now();
	return { ended, emailed, emailErrors };
}

/** Throttled, best-effort sweep for public reads. Never throws. */
export async function expireEndedPromotionsIfDue(): Promise<void> {
	if (Date.now() - lastSweepAt < LAZY_SWEEP_INTERVAL_MS) return;
	lastSweepAt = Date.now();
	await expireEndedPromotions().catch((err) =>
		console.error("[promotions] expiry sweep failed", err),
	);
}
