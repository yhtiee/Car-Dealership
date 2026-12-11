import { createFileRoute } from "@tanstack/react-router";

/** Scheduled cron: releases timed-out checkout locks and lapsed reservation holds. */
export const Route = createFileRoute("/api/cron/reservations-expire")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const [
					{ runTrackedJob, verifyCronRequest },
					{ expireStaleReservations },
				] = await Promise.all([
					import("#/server/jobs/runner"),
					import("#/server/reservations-expiry"),
				]);

				if (!verifyCronRequest(request)) {
					return new Response("Unauthorized", { status: 401 });
				}

				const result = await runTrackedJob(
					"reservations_expire",
					"cron",
					expireStaleReservations,
				);

				return Response.json(result);
			},
		},
	},
});
