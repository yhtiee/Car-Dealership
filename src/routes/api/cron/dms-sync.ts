import { createFileRoute } from "@tanstack/react-router";

/** Scheduled cron: pulls all enabled CSV URL DMS connections (PRD FX-04). */
export const Route = createFileRoute("/api/cron/dms-sync")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const [
					{ and, eq },
					{ DEFAULT_FIELD_OWNERSHIP, normalizeDmsCsvRows },
					{ getDb },
					{ dmsConnectionsTable },
					{ executeDmsBatchSync },
					{ runTrackedJob, verifyCronRequest },
				] = await Promise.all([
					import("drizzle-orm"),
					import("#/lib/dms-sync"),
					import("#/server/db"),
					import("#/server/db/schema"),
					import("#/server/integrations/dms/engine"),
					import("#/server/jobs/runner"),
				]);

				if (!verifyCronRequest(request)) {
					return new Response("Unauthorized", { status: 401 });
				}

				const result = await runTrackedJob("dms_sync", "cron", async () => {
					const db = getDb();
					const conns = await db
						.select()
						.from(dmsConnectionsTable)
						.where(
							and(
								eq(dmsConnectionsTable.enabled, true),
								eq(dmsConnectionsTable.provider, "csv_url"),
							),
						);

					let syncedConnections = 0;
					let totalCreated = 0;
					let totalUpdated = 0;

					for (const conn of conns) {
						const url = conn.config?.csvUrl;
						if (!url) continue;
						try {
							const res = await fetch(url, {
								signal: AbortSignal.timeout(15_000),
							});
							if (!res.ok) continue;
							const parsed = normalizeDmsCsvRows(
								await res.text(),
								conn.columnMapping ?? {},
							);
							const summary = await executeDmsBatchSync({
								connectionId: conn.id,
								locationId: conn.locationId,
								records: parsed.records,
								mode: "live",
								trigger: "cron",
								actorEmail: "cron:dms-sync",
								ownership: conn.fieldOwnership ?? DEFAULT_FIELD_OWNERSHIP,
								autoPublishNew: conn.autoPublishNew,
							});
							syncedConnections++;
							totalCreated += summary.created;
							totalUpdated += summary.updated;
						} catch {
							// Keep processing remaining connections
						}
					}

					return { syncedConnections, totalCreated, totalUpdated };
				});

				return Response.json(result);
			},
		},
	},
});
