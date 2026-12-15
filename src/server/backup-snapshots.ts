import { gzipSync } from "node:zlib";
import { desc, notInArray } from "drizzle-orm";
import { getDb } from "#/server/db";
import {
	backupRecordsTable,
	backupSnapshotsTable,
	blogPostsTable,
	dealerSettingsTable,
	leadActivitiesTable,
	leadsTable,
	locationsTable,
	vehicleMediaTable,
	vehiclePriceHistoryTable,
	vehiclesTable,
} from "#/server/db/schema";

/** How many automatic snapshots to keep (one a day ≈ a month of history). */
export const SNAPSHOTS_TO_KEEP = 30;

/** Dealer settings carry provider credentials: never copied into a backup. */
const SECRET_SETTING_KEYS = ["historyReportApiKey"] as const;

function timestampSlug(d = new Date()): string {
	return d.toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

/**
 * Automatic backup (PRD backups): a gzip-compressed JSON copy of inventory (with media and
 * price history), leads (with CRM activity), locations, settings and blog posts, stored in
 * `backup_snapshots`. Protects against accidental deletes and bad edits; Supabase's own
 * daily database backups cover the loss of the whole database.
 */
export async function createBackupSnapshot(
	trigger: "cron" | "manual",
	actorEmail = "system@cron",
): Promise<{
	id: string;
	filename: string;
	sizeBytes: number;
	counts: Record<string, number>;
	pruned: number;
}> {
	const db = getDb();
	const [
		vehicles,
		media,
		priceHistory,
		leads,
		leadActivities,
		locations,
		settings,
		blogPosts,
	] = await Promise.all([
		db.select().from(vehiclesTable),
		db.select().from(vehicleMediaTable),
		db.select().from(vehiclePriceHistoryTable),
		db.select().from(leadsTable),
		db.select().from(leadActivitiesTable),
		db.select().from(locationsTable),
		db.select().from(dealerSettingsTable),
		db.select().from(blogPostsTable),
	]);

	const safeSettings = settings.map((row) => {
		const copy: Record<string, unknown> = { ...row };
		for (const k of SECRET_SETTING_KEYS) if (copy[k]) copy[k] = "[redacted]";
		return copy;
	});

	const counts = {
		vehicles: vehicles.length,
		vehicleMedia: media.length,
		priceHistory: priceHistory.length,
		leads: leads.length,
		leadActivities: leadActivities.length,
		locations: locations.length,
		blogPosts: blogPosts.length,
	};
	const now = new Date();
	const filename = `auto-royal-auto-backup-${timestampSlug(now)}.json`;
	const json = JSON.stringify({
		kind: "auto-royal-snapshot",
		schemaVersion: 1,
		createdAt: now.toISOString(),
		trigger,
		counts,
		tables: {
			vehicles,
			vehicleMedia: media,
			vehiclePriceHistory: priceHistory,
			leads,
			leadActivities,
			locations,
			dealerSettings: safeSettings,
			blogPosts,
		},
	});
	const payloadGzip = gzipSync(Buffer.from(json, "utf8"), { level: 9 });

	const [saved] = await db
		.insert(backupSnapshotsTable)
		.values({
			trigger,
			filename,
			recordCounts: counts,
			sizeBytes: payloadGzip.byteLength,
			payloadGzip,
		})
		.returning({ id: backupSnapshotsTable.id });

	await db.insert(backupRecordsTable).values({
		type: "auto_snapshot",
		scope: "Automatic snapshot (inventory, leads, locations, settings, blog)",
		recordCount: vehicles.length + leads.length,
		actorEmail,
		filename,
	});

	// Keep the newest N snapshots.
	const keep = await db
		.select({ id: backupSnapshotsTable.id })
		.from(backupSnapshotsTable)
		.orderBy(desc(backupSnapshotsTable.createdAt))
		.limit(SNAPSHOTS_TO_KEEP);
	const pruned = keep.length
		? await db
				.delete(backupSnapshotsTable)
				.where(
					notInArray(
						backupSnapshotsTable.id,
						keep.map((k) => k.id),
					),
				)
				.returning({ id: backupSnapshotsTable.id })
		: [];

	return {
		id: saved.id,
		filename,
		sizeBytes: payloadGzip.byteLength,
		counts,
		pruned: pruned.length,
	};
}
