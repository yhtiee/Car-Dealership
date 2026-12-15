import { createFileRoute } from "@tanstack/react-router";

/** Scheduled cron (daily): automatic backup snapshot of inventory, leads and settings. */
export const Route = createFileRoute("/api/cron/backup")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const [{ runTrackedJob, verifyCronRequest }, { createBackupSnapshot }] =
					await Promise.all([
						import("#/server/jobs/runner"),
						import("#/server/backup-snapshots"),
					]);

				if (!verifyCronRequest(request)) {
					return new Response("Unauthorized", { status: 401 });
				}

				const result = await runTrackedJob(
					"backup_snapshot",
					"cron",
					async () => {
						const r = await createBackupSnapshot("cron");
						return {
							filename: r.filename,
							sizeBytes: r.sizeBytes,
							pruned: r.pruned,
							...r.counts,
						};
					},
				);

				return Response.json(result);
			},
		},
	},
});
