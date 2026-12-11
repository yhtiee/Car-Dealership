import { createFileRoute } from "@tanstack/react-router";

/**
 * Inbound DMS webhook endpoint (PRD FX-04).
 * Works with free Zapier/Make tiers or any DMS capable of sending JSON vehicle updates.
 * Headers: `X-AutoRoyal-DMS-Connection: <uuid>` and `X-AutoRoyal-DMS-Token: <secret>`.
 */
export const Route = createFileRoute("/api/integrations/dms/push")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const [
					{ eq },
					{ DEFAULT_FIELD_OWNERSHIP },
					{ constantTimeHexEqual, sha256 },
					{ getDb },
					{ dmsConnectionsTable },
					{ executeDmsBatchSync },
				] = await Promise.all([
					import("drizzle-orm"),
					import("#/lib/dms-sync"),
					import("#/server/auth/crypto"),
					import("#/server/db"),
					import("#/server/db/schema"),
					import("#/server/integrations/dms/engine"),
				]);

				const connId = request.headers
					.get("x-autoroyal-dms-connection")
					?.trim();
				const token = request.headers.get("x-autoroyal-dms-token")?.trim();
				if (!connId || !token) {
					return new Response("Missing DMS authentication headers", {
						status: 401,
					});
				}

				const [conn] = await getDb()
					.select()
					.from(dmsConnectionsTable)
					.where(eq(dmsConnectionsTable.id, connId))
					.limit(1);

				if (
					!conn ||
					!conn.enabled ||
					!conn.webhookSecretHash ||
					!constantTimeHexEqual(sha256(token), conn.webhookSecretHash)
				) {
					return new Response("Unauthorized", { status: 401 });
				}

				const payload = (await request.json()) as {
					vehicles?: Parameters<typeof executeDmsBatchSync>[0]["records"];
				};
				const records = Array.isArray(payload.vehicles) ? payload.vehicles : [];
				if (records.length === 0) {
					return Response.json({ ok: true, processed: 0 });
				}

				const summary = await executeDmsBatchSync({
					connectionId: conn.id,
					locationId: conn.locationId,
					records,
					mode: "live",
					trigger: "webhook",
					actorEmail: `webhook:${conn.name}`,
					ownership: conn.fieldOwnership ?? DEFAULT_FIELD_OWNERSHIP,
					autoPublishNew: conn.autoPublishNew,
				});

				return Response.json({ ok: true, ...summary });
			},
		},
	},
});
