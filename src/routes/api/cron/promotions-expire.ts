import { createFileRoute } from "@tanstack/react-router";

/** Scheduled cron: removes promotions past their expiry date and notifies the dealership. */
export const Route = createFileRoute("/api/cron/promotions-expire")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const [
					{ runTrackedJob, verifyCronRequest },
					{ expireEndedPromotions },
				] = await Promise.all([
					import("#/server/jobs/runner"),
					import("#/server/promotions-expiry"),
				]);

				if (!verifyCronRequest(request)) {
					return new Response("Unauthorized", { status: 401 });
				}

				const result = await runTrackedJob(
					"promotions_expire",
					"cron",
					expireEndedPromotions,
				);

				return Response.json(result);
			},
		},
	},
});
