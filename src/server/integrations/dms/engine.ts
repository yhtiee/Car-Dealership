import { eq } from "drizzle-orm";
import {
	DEFAULT_FIELD_OWNERSHIP,
	type DmsFieldOwnership,
	type NormalizedDmsVehicle,
	planVehicleDmsMerge,
} from "#/lib/dms-sync";
import { slugify } from "#/lib/format";
import { sha256 } from "#/server/auth/crypto";
import { getDb } from "#/server/db";
import {
	dmsConnectionsTable,
	dmsEntityMappingsTable,
	dmsSyncRunsTable,
	vehiclePriceHistoryTable,
	vehiclesTable,
} from "#/server/db/schema";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import { getPrimaryLocation } from "#/server/locations";

export interface DmsDiffItem {
	action: "create" | "update" | "unchanged" | "conflict" | "error";
	stock: string;
	vin: string;
	title: string;
	detail: string;
}

export interface DmsSyncSummary {
	runId?: string;
	mode: "dry_run" | "live";
	created: number;
	updated: number;
	unchanged: number;
	conflicts: number;
	errors: number;
	diffs: DmsDiffItem[];
}

export async function executeDmsBatchSync({
	connectionId,
	locationId,
	records,
	mode,
	trigger,
	actorEmail,
	ownership = DEFAULT_FIELD_OWNERSHIP,
	autoPublishNew = false,
}: {
	connectionId?: string;
	locationId?: string | null;
	records: NormalizedDmsVehicle[];
	mode: "dry_run" | "live";
	trigger: "manual" | "cron" | "webhook";
	actorEmail: string;
	ownership?: DmsFieldOwnership;
	autoPublishNew?: boolean;
}): Promise<DmsSyncSummary> {
	const db = getDb();
	const resolvedLocationId = locationId ?? (await getPrimaryLocation()).id;

	const existingVehicles = await db.select().from(vehiclesTable);
	const byVin = new Map<string, typeof vehiclesTable.$inferSelect>();
	const byStock = new Map<string, typeof vehiclesTable.$inferSelect>();
	const existingSlugs = new Set<string>();
	for (const v of existingVehicles) {
		if (v.vin) byVin.set(v.vin.toUpperCase(), v);
		byStock.set(v.stock.toUpperCase(), v);
		existingSlugs.add(v.slug);
	}

	let created = 0;
	let updated = 0;
	let unchanged = 0;
	let conflicts = 0;
	let errors = 0;
	const diffs: DmsDiffItem[] = [];
	const now = new Date();

	for (const rec of records) {
		const title = `${rec.year} ${rec.make} ${rec.model}`.trim();
		const fullTitle = [rec.year, rec.make, rec.model, rec.trim]
			.filter(Boolean)
			.join(" ")
			.trim();
		const matched =
			(rec.vin ? byVin.get(rec.vin) : undefined) ??
			(rec.stock ? byStock.get(rec.stock) : undefined);

		try {
			if (!matched) {
				const stock =
					rec.stock ||
					`DMS${(rec.vin || String(Date.now())).slice(-6).toUpperCase()}`;
				if (mode === "live") {
					const baseSlug =
						slugify(`${fullTitle}-${stock}`) || `vehicle-${Date.now()}`;
					let slug = baseSlug;
					let i = 2;
					while (existingSlugs.has(slug)) {
						slug = `${baseSlug}-${i++}`;
					}
					existingSlugs.add(slug);

					const [inserted] = await db
						.insert(vehiclesTable)
						.values({
							locationId: resolvedLocationId,
							stock,
							vin: rec.vin,
							slug,
							year: rec.year,
							make: rec.make,
							model: rec.model,
							trim: rec.trim,
							title,
							fullTitle,
							price: rec.price,
							mileage: rec.mileage,
							body: rec.body,
							category: rec.category,
							drivetrain: rec.drivetrain,
							transmission: rec.transmission,
							gearbox: rec.gearbox,
							fuel: rec.fuel,
							exteriorColor: rec.exteriorColor,
							interiorColor: rec.interiorColor,
							titleStatus: rec.titleStatus,
							status: rec.status,
							published: autoPublishNew,
							archived: false,
							description: rec.description,
							acquisitionCost: rec.acquisitionCost,
							acquisitionSource: "DMS Sync",
							listedAt: now,
							soldAt: rec.status === "sold" ? now : null,
							soldPrice: rec.status === "sold" ? rec.price : null,
							updatedAt: now,
						})
						.returning();

					if (rec.vin) byVin.set(rec.vin, inserted);
					byStock.set(stock, inserted);

					if (connectionId) {
						await db
							.insert(dmsEntityMappingsTable)
							.values({
								connectionId,
								vehicleId: inserted.id,
								externalVehicleId: rec.externalId,
								vin: rec.vin,
								stock,
								lastSeenAt: now,
								lastPayloadHash: sha256(JSON.stringify(rec)),
							})
							.onConflictDoNothing();
					}
				}
				created++;
				diffs.push({
					action: "create",
					stock: rec.stock || "(auto)",
					vin: rec.vin,
					title: fullTitle,
					detail: autoPublishNew
						? `Will create & publish ($${rec.price.toLocaleString()})`
						: `Will create as Draft ($${rec.price.toLocaleString()})`,
				});
			} else {
				const merged = planVehicleDmsMerge(matched, rec, ownership);
				if (merged.conflict) conflicts++;
				if (Object.keys(merged.patch).length === 0) {
					unchanged++;
					if (merged.conflict) {
						diffs.push({
							action: "conflict",
							stock: matched.stock,
							vin: matched.vin,
							title: matched.fullTitle,
							detail: merged.conflict,
						});
					}
					continue;
				}

				if (mode === "live") {
					await db
						.update(vehiclesTable)
						.set({
							...merged.patch,
							...(merged.patch.status === "sold"
								? { soldAt: matched.soldAt ?? now, featuredOrder: null }
								: {}),
							updatedAt: now,
						})
						.where(eq(vehiclesTable.id, matched.id));

					if (merged.patch.price !== undefined) {
						await db.insert(vehiclePriceHistoryTable).values({
							vehicleId: matched.id,
							previousPrice: matched.price,
							newPrice: merged.patch.price,
							changedBy: actorEmail || "dms-sync",
							note: "Updated via DMS sync",
						});
					}
				}

				updated++;
				diffs.push({
					action: merged.conflict ? "conflict" : "update",
					stock: matched.stock,
					vin: matched.vin,
					title: matched.fullTitle,
					detail: [merged.changes.join(", "), merged.conflict]
						.filter(Boolean)
						.join(" · "),
				});
			}
		} catch (err) {
			errors++;
			diffs.push({
				action: "error",
				stock: rec.stock,
				vin: rec.vin,
				title: fullTitle,
				detail: err instanceof Error ? err.message : "Sync row error",
			});
		}
	}

	if (mode === "live" && (created > 0 || updated > 0)) {
		invalidatePublicInventoryCache();
	}

	const status =
		errors > 0 && created === 0 && updated === 0
			? "failed"
			: errors > 0
				? "partial"
				: "success";

	const [run] = await db
		.insert(dmsSyncRunsTable)
		.values({
			connectionId: connectionId ?? null,
			mode,
			trigger,
			status,
			createdCount: created,
			updatedCount: updated,
			unchangedCount: unchanged,
			conflictCount: conflicts,
			errorCount: errors,
			diffSummary: diffs.slice(0, 60) as unknown as Record<string, unknown>[],
			actorEmail,
			startedAt: now,
			finishedAt: new Date(),
		})
		.returning({ id: dmsSyncRunsTable.id });

	if (connectionId && mode === "live") {
		await db
			.update(dmsConnectionsTable)
			.set({
				lastSyncAt: new Date(),
				lastSyncStatus: status,
				updatedAt: new Date(),
			})
			.where(eq(dmsConnectionsTable.id, connectionId));
	}

	return {
		runId: run.id,
		mode,
		created,
		updated,
		unchanged,
		conflicts,
		errors,
		diffs: diffs.slice(0, 80),
	};
}
