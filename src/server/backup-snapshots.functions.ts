import { gunzipSync } from "node:zlib";
import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	recordAuditLog,
	requirePermission,
	verifySensitiveActionStepUp,
} from "#/server/auth/session";
import { getDb } from "#/server/db";
import { backupSnapshotsTable } from "#/server/db/schema";

export interface BackupSnapshotSummary {
	id: string;
	createdAt: string;
	trigger: string;
	filename: string;
	sizeBytes: number;
	counts: Record<string, number>;
}

/** Admin → Export & Backup: the automatic snapshots on file (newest first). */
export const listBackupSnapshotsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<BackupSnapshotSummary[]> => {
		await requirePermission("backup.export");
		const rows = await getDb()
			.select({
				id: backupSnapshotsTable.id,
				createdAt: backupSnapshotsTable.createdAt,
				trigger: backupSnapshotsTable.trigger,
				filename: backupSnapshotsTable.filename,
				sizeBytes: backupSnapshotsTable.sizeBytes,
				counts: backupSnapshotsTable.recordCounts,
			})
			.from(backupSnapshotsTable)
			.orderBy(desc(backupSnapshotsTable.createdAt))
			.limit(30);
		return rows.map((r) => ({
			...r,
			createdAt: r.createdAt.toISOString(),
		}));
	},
);

/** Take a snapshot now (same contents as the nightly one). */
export const runBackupSnapshotNowFn = createServerFn({
	method: "POST",
}).handler(async () => {
	const auth = await requirePermission("backup.export");
	const { createBackupSnapshot } = await import("#/server/backup-snapshots");
	const res = await createBackupSnapshot("manual", auth.user.email);
	await recordAuditLog({
		actorEmail: auth.user.email,
		action: "backup_created",
		summary: `Took a backup snapshot (${res.counts.vehicles} vehicles, ${res.counts.leads} leads)`,
	});
	return { id: res.id, filename: res.filename };
});

/**
 * Download one snapshot as JSON. Snapshots contain customer contact details, so step-up
 * 2FA is required whenever the account has 2FA on (same rule as the full backup).
 */
export const downloadBackupSnapshotFn = createServerFn({ method: "POST" })
	.validator(
		z.object({ id: z.string().uuid(), stepUpToken: z.string().optional() }),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("backup.export");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Email 2FA confirmation required to download a backup.");
		}
		const [row] = await getDb()
			.select()
			.from(backupSnapshotsTable)
			.where(eq(backupSnapshotsTable.id, data.id))
			.limit(1);
		if (!row) throw new Error("Backup not found.");
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "backup_created",
			summary: `Downloaded backup snapshot ${row.filename}`,
		});
		return {
			filename: row.filename,
			content: gunzipSync(row.payloadGzip).toString("utf8"),
		};
	});
