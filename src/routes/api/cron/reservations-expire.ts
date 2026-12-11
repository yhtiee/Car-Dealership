import { createFileRoute } from "@tanstack/react-router";

/** Scheduled cron: releases timed-out checkout locks and lapsed reservation holds. */
export const Route = createFileRoute("/api/cron/reservations-expire")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const [
					{ and, eq, lt },
					{ getDb },
					{ vehicleReservationsTable, vehiclesTable },
					{ invalidatePublicInventoryCache },
					{ runTrackedJob, verifyCronRequest },
				] = await Promise.all([
					import("drizzle-orm"),
					import("#/server/db"),
					import("#/server/db/schema"),
					import("#/server/inventory-repository"),
					import("#/server/jobs/runner"),
				]);

				if (!verifyCronRequest(request)) {
					return new Response("Unauthorized", { status: 401 });
				}

				const result = await runTrackedJob(
					"reservations_expire",
					"cron",
					async () => {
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
						return {
							expiredCheckouts: expiredCheckouts.length,
							expiredHolds: expiredHolds.length,
							releasedVehicles,
						};
					},
				);

				return Response.json(result);
			},
		},
	},
});
