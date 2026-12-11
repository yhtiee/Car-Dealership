import { and, eq, lt } from "drizzle-orm";
import { getDb } from "#/server/db";
import { vehicleReservationsTable, vehiclesTable } from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";

/**
 * Shared reservation expiry sweep.
 * Used both by `/api/cron/reservations-expire` and as a throttled on-demand sweep
 * (at most once per 60s) so expired holds release automatically even on Vercel Hobby
 * without waiting for an external cron tick.
 */

const LAZY_SWEEP_INTERVAL_MS = 60_000;
let lastSweepAt = 0;

export async function expireStaleReservations(): Promise<{
	expiredCheckouts: number;
	expiredHolds: number;
	releasedVehicles: number;
}> {
	if (!hasDatabaseUrl()) {
		return { expiredCheckouts: 0, expiredHolds: 0, releasedVehicles: 0 };
	}
	const db = getDb();
	const now = new Date();

	const expiredCheckouts = await db
		.update(vehicleReservationsTable)
		.set({ status: "expired", updatedAt: now })
		.where(
			and(
				eq(vehicleReservationsTable.status, "pending_payment"),
				lt(vehicleReservationsTable.checkoutExpiresAt, now),
			),
		)
		.returning({ id: vehicleReservationsTable.id });

	const expiredHolds = await db
		.select({
			id: vehicleReservationsTable.id,
			vehicleId: vehicleReservationsTable.vehicleId,
		})
		.from(vehicleReservationsTable)
		.where(
			and(
				eq(vehicleReservationsTable.status, "active"),
				lt(vehicleReservationsTable.holdExpiresAt, now),
			),
		);

	let releasedVehicles = 0;
	for (const hold of expiredHolds) {
		await db.transaction(async (tx) => {
			await tx
				.update(vehicleReservationsTable)
				.set({
					status: "expired",
					releasedAt: now,
					updatedAt: now,
				})
				.where(eq(vehicleReservationsTable.id, hold.id));

			const reverted = await tx
				.update(vehiclesTable)
				.set({ status: "available", updatedAt: now })
				.where(
					and(
						eq(vehiclesTable.id, hold.vehicleId),
						eq(vehiclesTable.status, "reserved"),
					),
				)
				.returning({ id: vehiclesTable.id });
			releasedVehicles += reverted.length;
		});
	}

	if (releasedVehicles > 0) invalidatePublicInventoryCache();
	lastSweepAt = Date.now();
	return {
		expiredCheckouts: expiredCheckouts.length,
		expiredHolds: expiredHolds.length,
		releasedVehicles,
	};
}

/** Fast, best-effort throttled sweep called during reservation reads. Never throws. */
export async function expireStaleReservationsIfDue(): Promise<void> {
	if (Date.now() - lastSweepAt < LAZY_SWEEP_INTERVAL_MS) return;
	lastSweepAt = Date.now();
	await expireStaleReservations().catch(() => {});
}
