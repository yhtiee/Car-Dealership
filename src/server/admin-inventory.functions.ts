import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { VehicleEventType } from "#/lib/admin/analytics";
import {
	buildInventoryCsv,
	type FullBackupPayload,
	parseBackupJson,
	serializeBackup,
	timestampSlug,
} from "#/lib/admin/export";
import { canAccessLocation, hasPermission } from "#/lib/admin/permissions";
import { slugify } from "#/lib/format";
import { PHOTOS, type PhotoKey } from "#/lib/images";
import { toVehicleLocation } from "#/lib/locations";
import {
	requirePermission,
	verifySensitiveActionStepUp,
	recordAuditLog as writeAuditLog,
} from "#/server/auth/session";
import { type DbExecutor, getDb, withDbRetry } from "#/server/db";
import {
	auditLogsTable,
	backupRecordsTable,
	vehicleEventsTable,
	vehicleMediaTable,
	vehiclePriceHistoryTable,
	vehiclesTable,
} from "#/server/db/schema";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import { getAllDealerLocations, getPrimaryLocation } from "#/server/locations";
import { deleteStorageObjects } from "#/server/storage";
import type {
	AdminMediaItem,
	AdminVehicle,
	AuditAction,
	AuditLogEntry,
	BackupRecord,
	PriceHistoryEntry,
} from "#/types/admin";
import {
	type BodyStyle,
	type Category,
	type Drivetrain,
	type FuelType,
	type Gearbox,
	PROMO_TYPES,
	type PromoType,
	type TitleStatus,
	type VehicleStatus,
	type WarrantyType,
} from "#/types/vehicle";

async function recordAuditLog(
	params: Parameters<typeof writeAuditLog>[0],
): Promise<void> {
	invalidatePublicInventoryCache();
	await writeAuditLog(params);
}

const mediaItemSchema = z.object({
	id: z.string(),
	kind: z.enum(["photo", "video"]),
	photoKey: z.string().optional(),
	storagePath: z.string().optional(),
	url: z.string().optional(),
	externalVideoUrl: z.string().optional(),
	name: z.string().default(""),
	mimeType: z.string().optional(),
	sizeBytes: z.number().int().nonnegative().optional(),
	width: z.number().int().positive().optional(),
	height: z.number().int().positive().optional(),
	addedAt: z.string().optional(),
});

const vehicleDraftSchema = z.object({
	vin: z.string().max(24).default(""),
	classicVinOverride: z.boolean().optional().default(false),
	stock: z.string().max(40).default(""),
	locationId: z.string().uuid().optional(),
	year: z.number().int().min(1900).max(2035),
	make: z.string().max(80),
	model: z.string().max(80),
	trim: z.string().max(120).default(""),
	price: z.number().int().min(0),
	previousPrice: z.number().int().min(0).nullable().default(null),
	callForPrice: z.boolean().default(false),
	showPaymentEstimate: z.boolean().default(true),
	mileage: z.number().int().min(0).default(0),
	body: z.enum([
		"Sedan",
		"Coupe",
		"Convertible",
		"Hatchback",
		"Wagon",
		"SUV",
		"Pickup",
	]),
	category: z.enum(["luxury", "classic", "premium", "economy", "suv", "truck"]),
	drivetrain: z.enum(["AWD", "4WD", "RWD", "FWD"]),
	transmission: z.string().max(100).default("Automatic"),
	gearbox: z.enum(["Automatic", "Manual"]),
	fuel: z.enum(["Gasoline", "Electric", "Hybrid", "Diesel"]),
	engine: z.string().max(120).default(""),
	economy: z.string().max(80).default("—"),
	exteriorColor: z.string().max(80).default("Unspecified"),
	interiorColor: z.string().max(80).default("Unspecified"),
	titleStatus: z.enum([
		"Clean",
		"Rebuilt",
		"Salvage",
		"Buyback",
		"Flood",
		"Theft Recovery",
		"Other",
	]),
	status: z.enum(["available", "coming_soon", "reserved", "pending", "sold"]),
	featuredOrder: z.number().int().positive().nullable().default(null),
	published: z.boolean().default(true),
	highlights: z.array(z.string()).default([]),
	description: z.string().default(""),
	disclosures: z.array(z.string()).default([]),
	customDisclosure: z.string().default(""),
	historyReportUrl: z
		.string()
		.trim()
		.max(600)
		.refine((u) => u === "" || /^https:\/\//i.test(u), {
			message: "History report link must start with https://",
		})
		.optional()
		.default(""),
	warrantyType: z
		.enum([
			"as_is",
			"implied_only",
			"dealer_limited",
			"manufacturer",
			"service_contract",
		])
		.default("as_is"),
	warrantyDetails: z.string().trim().max(500).default(""),
	buyersGuideUrl: z
		.string()
		.trim()
		.max(600)
		.refine((u) => u === "" || /^https:\/\//i.test(u), {
			message: "Buyers Guide link must start with https://",
		})
		.default(""),
	promoLabel: z.string().trim().max(80).default(""),
	promoConditions: z.string().trim().max(600).default(""),
	promoExpiresAt: z
		.string()
		.datetime({ offset: true })
		.nullable()
		.default(null),
	promoType: z.enum(["amount", "percent", "other"]).default("other"),
	promoAmount: z.number().int().min(0).max(1_000_000).nullable().default(null),
	promoStartsAt: z.string().datetime({ offset: true }).nullable().default(null),
	promoFeatured: z.boolean().default(false),
	features: z.record(z.string(), z.array(z.string())).default({}),
	media: z.array(mediaItemSchema).default([]),
	acquisitionCost: z.number().int().min(0).nullable().default(null),
	acquisitionSource: z.string().max(120).default(""),
	internalNotes: z.string().default(""),
	decodedFields: z.array(z.string()).optional().default([]),
	decoderRaw: z.record(z.string(), z.unknown()).nullable().optional(),
});

function isPhotoKey(k: string | null | undefined): k is PhotoKey {
	return Boolean(k && k in PHOTOS);
}

type MediaInput = z.infer<typeof mediaItemSchema>;

/** Replace a vehicle's media rows with the given ordered list (first photo is the cover). */
async function replaceVehicleMedia(
	exec: DbExecutor,
	vehicleId: number,
	media: MediaInput[],
): Promise<void> {
	await exec
		.delete(vehicleMediaTable)
		.where(eq(vehicleMediaTable.vehicleId, vehicleId));
	if (media.length === 0) return;
	let photoIdx = 0;
	await exec.insert(vehicleMediaTable).values(
		media.map((m, idx) => {
			const isCover = m.kind === "photo" && photoIdx === 0;
			if (m.kind === "photo") photoIdx++;
			return {
				vehicleId,
				kind: m.kind,
				photoKey: m.photoKey ?? null,
				storagePath: m.storagePath ?? null,
				url: m.url ?? null,
				externalVideoUrl: m.externalVideoUrl ?? null,
				name: m.name,
				mimeType: m.mimeType ?? null,
				sizeBytes: m.sizeBytes ?? null,
				width: m.width ?? null,
				height: m.height ?? null,
				sortOrder: idx,
				isCover,
			};
		}),
	);
}

function hydrateVehicles(
	rows: (typeof vehiclesTable.$inferSelect)[],
	mediaRows: (typeof vehicleMediaTable.$inferSelect)[],
	historyRows: (typeof vehiclePriceHistoryTable.$inferSelect)[],
	locationById?: Map<string, ReturnType<typeof toVehicleLocation>>,
): AdminVehicle[] {
	const mediaByVehicle = new Map<number, AdminMediaItem[]>();
	for (const m of mediaRows) {
		const list = mediaByVehicle.get(m.vehicleId) ?? [];
		list.push({
			id: m.id,
			kind: m.kind === "video" ? "video" : "photo",
			photoKey: isPhotoKey(m.photoKey) ? m.photoKey : undefined,
			storagePath: m.storagePath ?? undefined,
			url: m.url ?? undefined,
			externalVideoUrl: m.externalVideoUrl ?? undefined,
			name: m.name,
			mimeType: m.mimeType ?? undefined,
			sizeBytes: m.sizeBytes ?? undefined,
			width: m.width ?? undefined,
			height: m.height ?? undefined,
			addedAt: m.createdAt.toISOString(),
		});
		mediaByVehicle.set(m.vehicleId, list);
	}

	const historyByVehicle = new Map<number, PriceHistoryEntry[]>();
	for (const h of historyRows) {
		const list = historyByVehicle.get(h.vehicleId) ?? [];
		list.push({
			id: h.id,
			date: h.createdAt.toISOString(),
			previousPrice: h.previousPrice,
			newPrice: h.newPrice,
			changedBy: h.changedBy,
			note: h.note || undefined,
		});
		historyByVehicle.set(h.vehicleId, list);
	}

	return rows.map((v) => {
		const media = mediaByVehicle.get(v.id) ?? [];
		const photoItems = media.filter((m) => m.kind === "photo");
		const photos: PhotoKey[] = [];
		for (const p of photoItems) {
			if (p.photoKey) photos.push(p.photoKey);
		}
		const firstPhoto = photoItems[0];
		const coverImageUrl =
			firstPhoto && !firstPhoto.photoKey ? firstPhoto.url : undefined;

		return {
			id: v.id,
			locationId: v.locationId,
			location: locationById?.get(v.locationId),
			stock: v.stock,
			vin: v.vin,
			classicVinOverride: v.classicVinOverride,
			slug: v.slug,
			year: v.year,
			make: v.make,
			model: v.model,
			trim: v.trim,
			title: v.title,
			fullTitle: v.fullTitle,
			price: v.price,
			previousPrice: v.previousPrice,
			callForPrice: v.callForPrice,
			showPaymentEstimate: v.showPaymentEstimate,
			mileage: v.mileage,
			body: v.body as BodyStyle,
			category: v.category as Category,
			drivetrain: v.drivetrain as Drivetrain,
			transmission: v.transmission,
			gearbox: v.gearbox as Gearbox,
			fuel: v.fuel as FuelType,
			engine: v.engine,
			economy: v.economy,
			exteriorColor: v.exteriorColor,
			interiorColor: v.interiorColor,
			titleStatus: v.titleStatus as TitleStatus,
			status: v.status as VehicleStatus,
			featuredOrder: v.featuredOrder,
			listedAt: v.listedAt.toISOString(),
			updatedAt: v.updatedAt.toISOString(),
			highlights: Array.isArray(v.highlights) ? v.highlights : [],
			photos,
			coverImageUrl,
			media,
			features: v.features && typeof v.features === "object" ? v.features : {},
			description: v.description,
			disclosures: Array.isArray(v.disclosures) ? v.disclosures : [],
			customDisclosure: v.customDisclosure,
			historyReportUrl: v.historyReportUrl || "",
			warrantyType: v.warrantyType as WarrantyType,
			warrantyDetails: v.warrantyDetails,
			buyersGuideUrl: v.buyersGuideUrl,
			promoLabel: v.promoLabel,
			promoConditions: v.promoConditions,
			promoExpiresAt: v.promoExpiresAt ? v.promoExpiresAt.toISOString() : null,
			promoType: (PROMO_TYPES as string[]).includes(v.promoType)
				? (v.promoType as PromoType)
				: "other",
			promoAmount: v.promoAmount,
			promoStartsAt: v.promoStartsAt ? v.promoStartsAt.toISOString() : null,
			promoFeatured: v.promoFeatured,
			priceHistory: historyByVehicle.get(v.id) ?? [],
			published: v.published,
			archived: v.archived,
			soldAt: v.soldAt ? v.soldAt.toISOString() : null,
			soldPrice: v.soldPrice,
			acquisitionCost: v.acquisitionCost,
			acquisitionSource: v.acquisitionSource,
			internalNotes: v.internalNotes,
			decodedFields: Array.isArray(v.decodedFields) ? v.decodedFields : [],
		};
	});
}

async function fetchAllAdminVehicles(): Promise<AdminVehicle[]> {
	const db = getDb();
	const dealerLocations = await getAllDealerLocations();
	const locationById = new Map(
		dealerLocations.map((l) => [l.id, toVehicleLocation(l)]),
	);
	return withDbRetry(async () => {
		const rows = await db
			.select()
			.from(vehiclesTable)
			.orderBy(desc(vehiclesTable.listedAt));
		const mediaRows = await db
			.select()
			.from(vehicleMediaTable)
			.orderBy(
				asc(vehicleMediaTable.sortOrder),
				asc(vehicleMediaTable.createdAt),
			);
		const historyRows = await db
			.select()
			.from(vehiclePriceHistoryTable)
			.orderBy(desc(vehiclePriceHistoryTable.createdAt));
		return hydrateVehicles(rows, mediaRows, historyRows, locationById);
	});
}

async function normaliseFeaturedOrdersInDb(
	db: DbExecutor = getDb(),
): Promise<void> {
	const rows = await db
		.select({
			id: vehiclesTable.id,
			archived: vehiclesTable.archived,
			published: vehiclesTable.published,
			status: vehiclesTable.status,
			featuredOrder: vehiclesTable.featuredOrder,
		})
		.from(vehiclesTable);

	const eligible = rows
		.filter(
			(v) =>
				!v.archived &&
				v.published &&
				v.status !== "sold" &&
				v.featuredOrder !== null,
		)
		.sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999));

	const targetOrder = new Map<number, number>();
	for (const [idx, v] of eligible.entries()) {
		targetOrder.set(v.id, idx + 1);
	}

	for (const v of rows) {
		const nextOrder = targetOrder.get(v.id) ?? null;
		if (v.featuredOrder !== nextOrder) {
			await db
				.update(vehiclesTable)
				.set({ featuredOrder: nextOrder })
				.where(eq(vehiclesTable.id, v.id));
		}
	}
}

async function generateNextStockInDb(
	db: DbExecutor = getDb(),
): Promise<string> {
	const stocks = await db
		.select({ stock: vehiclesTable.stock })
		.from(vehiclesTable);
	let maxNum = 1046;
	for (const s of stocks) {
		const match = s.stock.match(/(\d+)$/);
		if (match) {
			const n = Number(match[1]);
			if (n > maxNum) maxNum = n;
		}
	}
	return `STK${maxNum + 1}`;
}

async function ensureUniqueSlug(
	baseSlug: string,
	excludeId?: number,
	db: DbExecutor = getDb(),
): Promise<string> {
	const existing = await db
		.select({ id: vehiclesTable.id, slug: vehiclesTable.slug })
		.from(vehiclesTable);
	const taken = new Set(
		existing.filter((r) => r.id !== excludeId).map((r) => r.slug),
	);
	let candidate = baseSlug || `vehicle-${Date.now()}`;
	let i = 2;
	while (taken.has(candidate)) {
		candidate = `${baseSlug}-${i}`;
		i++;
	}
	return candidate;
}

/** Load complete admin dashboard dataset (vehicles + audit log + backup history + event counts). */
export const getAdminBootstrapFn = createServerFn({ method: "GET" }).handler(
	async () => {
		const auth = await requirePermission("inventory.read");
		const canSeeCost = hasPermission(auth.user, "inventory.cost_view");
		const db = getDb();
		const [allVehicles, logs, backups, events] = await withDbRetry(async () => {
			const fetched = await fetchAllAdminVehicles();
			const auditRows = await db
				.select()
				.from(auditLogsTable)
				.orderBy(desc(auditLogsTable.createdAt))
				.limit(150);
			const backupRows = await db
				.select()
				.from(backupRecordsTable)
				.orderBy(desc(backupRecordsTable.createdAt))
				.limit(60);
			const eventRows = await db
				.select({
					vehicleId: vehicleEventsTable.vehicleId,
					eventType: vehicleEventsTable.eventType,
					createdAt: vehicleEventsTable.createdAt,
				})
				.from(vehicleEventsTable)
				.orderBy(desc(vehicleEventsTable.createdAt))
				.limit(5000);
			return [fetched, auditRows, backupRows, eventRows] as const;
		});

		const vehicles = allVehicles
			.filter((v) => canAccessLocation(auth.user, v.locationId))
			.map((v) =>
				canSeeCost ? v : { ...v, acquisitionCost: null, acquisitionSource: "" },
			);

		const auditLog: AuditLogEntry[] = logs.map((l) => ({
			id: l.id,
			timestamp: l.createdAt.toISOString(),
			actor: l.actorEmail,
			action: l.action as AuditAction,
			vehicleId: l.vehicleId ?? undefined,
			vehicleTitle: l.vehicleTitle ?? undefined,
			summary: l.summary,
		}));

		const backupHistory: BackupRecord[] = backups.map((b) => ({
			id: b.id,
			timestamp: b.createdAt.toISOString(),
			type: b.type as BackupRecord["type"],
			scope: b.scope,
			recordCount: b.recordCount,
			actor: b.actorEmail,
			filename: b.filename,
		}));

		return {
			vehicles,
			auditLog,
			backupHistory,
			events: events.map((e) => ({
				vehicleId: e.vehicleId,
				eventType: e.eventType as VehicleEventType,
				createdAt: e.createdAt.toISOString(),
			})),
		};
	},
);

/** Create a new vehicle with ordered media and initial price history. */
export const createAdminVehicleFn = createServerFn({ method: "POST" })
	.validator(vehicleDraftSchema)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_details", {
			locationId: data.locationId,
		});
		if (!hasPermission(auth.user, "inventory.write_pricing_status")) {
			data.published = false;
			data.featuredOrder = null;
		}
		const now = new Date();

		const inserted = await getDb().transaction(async (db) => {
			const stock =
				data.stock.trim().toUpperCase() || (await generateNextStockInDb(db));
			const title =
				`${data.year} ${data.make.trim()} ${data.model.trim()}`.trim();
			const fullTitle = [
				data.year,
				data.make.trim(),
				data.model.trim(),
				data.trim.trim(),
			]
				.filter(Boolean)
				.join(" ")
				.trim();
			const slug = await ensureUniqueSlug(
				slugify(`${fullTitle || stock}-${stock}`),
				undefined,
				db,
			);

			const featuredOrder =
				data.featuredOrder !== null && data.published && data.status !== "sold"
					? 999
					: null;

			const locationId = data.locationId ?? (await getPrimaryLocation()).id;

			const [inserted] = await db
				.insert(vehiclesTable)
				.values({
					locationId,
					stock,
					vin: data.vin.trim().toUpperCase(),
					classicVinOverride: Boolean(data.classicVinOverride),
					slug,
					year: data.year,
					make: data.make.trim() || "Draft",
					model: data.model.trim() || "Vehicle",
					trim: data.trim.trim(),
					title: title || "Untitled Vehicle",
					fullTitle: fullTitle || "Untitled Vehicle",
					price: data.price,
					previousPrice: data.previousPrice,
					callForPrice: data.callForPrice,
					showPaymentEstimate: data.showPaymentEstimate,
					mileage: data.mileage,
					body: data.body,
					category: data.category,
					drivetrain: data.drivetrain,
					transmission: data.transmission.trim() || "Automatic",
					gearbox: data.gearbox,
					fuel: data.fuel,
					engine: data.engine.trim() || "Standard",
					economy: data.economy.trim() || "—",
					exteriorColor: data.exteriorColor.trim() || "Unspecified",
					interiorColor: data.interiorColor.trim() || "Unspecified",
					titleStatus: data.titleStatus,
					status: data.status,
					featuredOrder,
					published: data.published,
					archived: false,
					description: data.description,
					highlights: data.highlights,
					disclosures: data.disclosures,
					customDisclosure: data.customDisclosure,
					historyReportUrl: data.historyReportUrl?.trim() ?? "",
					warrantyType: data.warrantyType,
					warrantyDetails: data.warrantyDetails,
					buyersGuideUrl: data.buyersGuideUrl,
					promoLabel: data.promoLabel,
					promoConditions: data.promoConditions,
					promoExpiresAt: data.promoExpiresAt
						? new Date(data.promoExpiresAt)
						: null,
					promoType: data.promoType,
					promoAmount: data.promoType === "other" ? null : data.promoAmount,
					promoStartsAt: data.promoStartsAt
						? new Date(data.promoStartsAt)
						: null,
					promoFeatured: data.promoFeatured,
					features: data.features,
					decodedFields: data.decodedFields ?? [],
					decoderRaw: data.decoderRaw ?? null,
					acquisitionCost: data.acquisitionCost,
					acquisitionSource: data.acquisitionSource,
					internalNotes: data.internalNotes,
					listedAt: now,
					soldAt: data.status === "sold" ? now : null,
					soldPrice: data.status === "sold" ? data.price : null,
					updatedAt: now,
				})
				.returning({
					id: vehiclesTable.id,
					fullTitle: vehiclesTable.fullTitle,
					stock: vehiclesTable.stock,
				});

			await replaceVehicleMedia(db, inserted.id, data.media);

			await db.insert(vehiclePriceHistoryTable).values({
				vehicleId: inserted.id,
				previousPrice: null,
				newPrice: data.price,
				changedBy: auth.user.email,
				note: data.published ? "Published listing" : "Saved as draft",
			});

			await normaliseFeaturedOrdersInDb(db);
			return inserted;
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "vehicle_created",
			vehicleId: inserted.id,
			vehicleTitle: inserted.fullTitle,
			summary: `${data.published ? "Published" : "Saved draft"} ${inserted.fullTitle} (${inserted.stock})`,
		});

		return {
			id: inserted.id,
			stock: inserted.stock,
			fullTitle: inserted.fullTitle,
		};
	});

/** Update an existing vehicle, syncing ordered media (and deleting removed storage files). */
export const updateAdminVehicleFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.number().int().positive(),
			input: vehicleDraftSchema.partial(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_details", {
			locationId: data.input.locationId,
		});
		if (!hasPermission(auth.user, "inventory.write_pricing_status")) {
			delete data.input.price;
			delete data.input.previousPrice;
			delete data.input.status;
			delete data.input.published;
			delete data.input.featuredOrder;
		}
		if (!hasPermission(auth.user, "inventory.cost_view")) {
			delete data.input.acquisitionCost;
			delete data.input.acquisitionSource;
		}
		const now = new Date();

		const result = await getDb().transaction(async (db) => {
			const [existing] = await db
				.select()
				.from(vehiclesTable)
				.where(eq(vehiclesTable.id, data.id))
				.limit(1);
			if (!existing) throw new Error("Vehicle not found.");

			const inp = data.input;
			const year = inp.year ?? existing.year;
			const make = (inp.make ?? existing.make).trim();
			const model = (inp.model ?? existing.model).trim();
			const trim = (inp.trim ?? existing.trim).trim();
			const stock =
				(inp.stock ?? existing.stock).trim().toUpperCase() || existing.stock;
			const title = `${year} ${make} ${model}`.trim();
			const fullTitle = [year, make, model, trim]
				.filter(Boolean)
				.join(" ")
				.trim();
			// Once a listing has been public its URL stays fixed, so shared links and
			// search results keep working. Drafts still follow title edits.
			const slug = existing.published
				? existing.slug
				: await ensureUniqueSlug(
						slugify(`${fullTitle || stock}-${stock}`),
						existing.id,
						db,
					);

			const nextPrice = inp.price ?? existing.price;
			const nextStatus = inp.status ?? existing.status;
			const nextPublished = inp.published ?? existing.published;
			const nextFeaturedOrder =
				nextStatus === "sold" || !nextPublished
					? null
					: inp.featuredOrder !== undefined
						? inp.featuredOrder
						: existing.featuredOrder;

			await db
				.update(vehiclesTable)
				.set({
					locationId: inp.locationId ?? existing.locationId,
					stock,
					vin: (inp.vin ?? existing.vin).trim().toUpperCase(),
					classicVinOverride:
						inp.classicVinOverride ?? existing.classicVinOverride,
					slug,
					year,
					make,
					model,
					trim,
					title: title || existing.title,
					fullTitle: fullTitle || existing.fullTitle,
					price: nextPrice,
					previousPrice:
						inp.previousPrice !== undefined
							? inp.previousPrice
							: existing.previousPrice,
					callForPrice: inp.callForPrice ?? existing.callForPrice,
					showPaymentEstimate:
						inp.showPaymentEstimate ?? existing.showPaymentEstimate,
					mileage: inp.mileage ?? existing.mileage,
					body: inp.body ?? existing.body,
					category: inp.category ?? existing.category,
					drivetrain: inp.drivetrain ?? existing.drivetrain,
					transmission: inp.transmission ?? existing.transmission,
					gearbox: inp.gearbox ?? existing.gearbox,
					fuel: inp.fuel ?? existing.fuel,
					engine: inp.engine ?? existing.engine,
					economy: inp.economy ?? existing.economy,
					exteriorColor: inp.exteriorColor ?? existing.exteriorColor,
					interiorColor: inp.interiorColor ?? existing.interiorColor,
					titleStatus: inp.titleStatus ?? existing.titleStatus,
					status: nextStatus,
					featuredOrder: nextFeaturedOrder,
					published: nextPublished,
					description: inp.description ?? existing.description,
					highlights: inp.highlights ?? existing.highlights,
					disclosures: inp.disclosures ?? existing.disclosures,
					customDisclosure: inp.customDisclosure ?? existing.customDisclosure,
					historyReportUrl:
						inp.historyReportUrl !== undefined
							? inp.historyReportUrl.trim()
							: existing.historyReportUrl,
					warrantyType: inp.warrantyType ?? existing.warrantyType,
					warrantyDetails: inp.warrantyDetails ?? existing.warrantyDetails,
					buyersGuideUrl: inp.buyersGuideUrl ?? existing.buyersGuideUrl,
					promoLabel: inp.promoLabel ?? existing.promoLabel,
					promoConditions: inp.promoConditions ?? existing.promoConditions,
					promoExpiresAt:
						inp.promoExpiresAt !== undefined
							? inp.promoExpiresAt
								? new Date(inp.promoExpiresAt)
								: null
							: existing.promoExpiresAt,
					promoType: inp.promoType ?? existing.promoType,
					promoAmount:
						(inp.promoType ?? existing.promoType) === "other"
							? null
							: inp.promoAmount !== undefined
								? inp.promoAmount
								: existing.promoAmount,
					promoStartsAt:
						inp.promoStartsAt !== undefined
							? inp.promoStartsAt
								? new Date(inp.promoStartsAt)
								: null
							: existing.promoStartsAt,
					promoFeatured: inp.promoFeatured ?? existing.promoFeatured,
					features: inp.features ?? existing.features,
					decodedFields: inp.decodedFields ?? existing.decodedFields,
					decoderRaw:
						inp.decoderRaw !== undefined ? inp.decoderRaw : existing.decoderRaw,
					acquisitionCost:
						inp.acquisitionCost !== undefined
							? inp.acquisitionCost
							: existing.acquisitionCost,
					acquisitionSource:
						inp.acquisitionSource ?? existing.acquisitionSource,
					internalNotes: inp.internalNotes ?? existing.internalNotes,
					soldAt: nextStatus === "sold" ? (existing.soldAt ?? now) : null,
					soldPrice:
						nextStatus === "sold" ? (existing.soldPrice ?? nextPrice) : null,
					updatedAt: now,
				})
				.where(eq(vehiclesTable.id, existing.id));

			if (nextPrice !== existing.price) {
				await db.insert(vehiclePriceHistoryTable).values({
					vehicleId: existing.id,
					previousPrice: existing.price,
					newPrice: nextPrice,
					changedBy: auth.user.email,
					note: "Updated in vehicle editor",
				});
			}

			let removedPaths: string[] = [];
			if (inp.media) {
				const prevMedia = await db
					.select({ storagePath: vehicleMediaTable.storagePath })
					.from(vehicleMediaTable)
					.where(eq(vehicleMediaTable.vehicleId, existing.id));
				const keptPaths = new Set(
					inp.media.map((m) => m.storagePath).filter(Boolean) as string[],
				);
				removedPaths = prevMedia
					.map((m) => m.storagePath)
					.filter((p): p is string => Boolean(p && !keptPaths.has(p)));
				await replaceVehicleMedia(db, existing.id, inp.media);
			}

			await normaliseFeaturedOrdersInDb(db);
			return { existingId: existing.id, fullTitle, stock, removedPaths };
		});

		// Files are only deleted after the database change has committed.
		if (result.removedPaths.length > 0) {
			await deleteStorageObjects(result.removedPaths);
		}

		const { fullTitle, stock } = result;
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "vehicle_updated",
			vehicleId: result.existingId,
			vehicleTitle: fullTitle,
			summary: `Updated ${fullTitle} (${stock})`,
		});

		return { ok: true as const };
	});

/** Quick inline price edit + automatic price history entry. */
export const updateVehiclePriceFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.number().int().positive(),
			nextPrice: z.number().int().min(0),
			keepPreviousAsWas: z.boolean().optional(),
			callForPrice: z.boolean().optional(),
			note: z.string().max(120).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const [target] = await db
			.select()
			.from(vehiclesTable)
			.where(eq(vehiclesTable.id, data.id))
			.limit(1);
		if (!target) throw new Error("Vehicle not found.");

		const priceChanged = data.nextPrice !== target.price;
		const previousPrice =
			data.keepPreviousAsWas && priceChanged && target.price > data.nextPrice
				? target.price
				: data.keepPreviousAsWas === false
					? null
					: target.previousPrice;

		await db
			.update(vehiclesTable)
			.set({
				price: data.nextPrice,
				previousPrice,
				callForPrice: data.callForPrice ?? target.callForPrice,
				updatedAt: new Date(),
			})
			.where(eq(vehiclesTable.id, target.id));

		if (priceChanged) {
			await db.insert(vehiclePriceHistoryTable).values({
				vehicleId: target.id,
				previousPrice: target.price,
				newPrice: data.nextPrice,
				changedBy: auth.user.email,
				note: data.note ?? "Quick price update",
			});
		}

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "price_changed",
			vehicleId: target.id,
			vehicleTitle: target.fullTitle,
			summary: data.callForPrice
				? `Set ${target.fullTitle} to Call for Price`
				: `Price changed on ${target.fullTitle}: $${target.price.toLocaleString()} → $${data.nextPrice.toLocaleString()}`,
		});

		return { ok: true as const };
	});

/** Quick status update (Available / Coming Soon / Reserved / Pending / Sold). */
export const updateVehicleStatusFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.number().int().positive(),
			status: z.enum([
				"available",
				"coming_soon",
				"reserved",
				"pending",
				"sold",
			]),
			soldDate: z.string().optional(),
			soldPrice: z.number().int().min(0).nullable().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const [target] = await db
			.select()
			.from(vehiclesTable)
			.where(eq(vehiclesTable.id, data.id))
			.limit(1);
		if (!target) throw new Error("Vehicle not found.");

		const now = new Date();
		await db
			.update(vehiclesTable)
			.set({
				status: data.status,
				featuredOrder: data.status === "sold" ? null : target.featuredOrder,
				soldAt:
					data.status === "sold"
						? data.soldDate
							? new Date(data.soldDate)
							: now
						: null,
				soldPrice:
					data.status === "sold" ? (data.soldPrice ?? target.price) : null,
				updatedAt: now,
			})
			.where(eq(vehiclesTable.id, target.id));

		await normaliseFeaturedOrdersInDb();
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "status_changed",
			vehicleId: target.id,
			vehicleTitle: target.fullTitle,
			summary: `Status changed on ${target.fullTitle}: ${target.status} → ${data.status}`,
		});

		return { ok: true as const };
	});

/** Bulk status update. */
export const bulkUpdateVehicleStatusFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			ids: z.array(z.number().int().positive()).min(1),
			status: z.enum([
				"available",
				"coming_soon",
				"reserved",
				"pending",
				"sold",
			]),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const now = new Date();
		const rows = await db.transaction(async (tx) => {
			const rows = await tx
				.select()
				.from(vehiclesTable)
				.where(inArray(vehiclesTable.id, data.ids));

			for (const v of rows) {
				await tx
					.update(vehiclesTable)
					.set({
						status: data.status,
						featuredOrder: data.status === "sold" ? null : v.featuredOrder,
						soldAt: data.status === "sold" ? (v.soldAt ?? now) : null,
						soldPrice: data.status === "sold" ? (v.soldPrice ?? v.price) : null,
						updatedAt: now,
					})
					.where(eq(vehiclesTable.id, v.id));
			}

			await normaliseFeaturedOrdersInDb(tx);
			return rows;
		});
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "status_changed",
			summary: `Bulk updated ${rows.length} vehicles to ${data.status}`,
		});
		return { ok: true as const };
	});

/** Toggle homepage featured state for one vehicle. */
export const toggleVehicleFeaturedFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.number().int().positive() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const [target] = await db
			.select()
			.from(vehiclesTable)
			.where(eq(vehiclesTable.id, data.id))
			.limit(1);
		if (
			!target ||
			target.archived ||
			!target.published ||
			target.status === "sold"
		) {
			return { featured: false };
		}

		const nextFeatured = target.featuredOrder === null;
		await db
			.update(vehiclesTable)
			.set({
				featuredOrder: nextFeatured ? 999 : null,
				updatedAt: new Date(),
			})
			.where(eq(vehiclesTable.id, target.id));

		await normaliseFeaturedOrdersInDb();
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "featured_changed",
			vehicleId: target.id,
			vehicleTitle: target.fullTitle,
			summary: `${nextFeatured ? "Featured" : "Unfeatured"} ${target.fullTitle} on homepage`,
		});
		return { featured: nextFeatured };
	});

/** Bulk feature/unfeature vehicles. */
export const bulkToggleVehicleFeaturedFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			ids: z.array(z.number().int().positive()).min(1),
			featured: z.boolean(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const now = new Date();
		const rows = await db
			.select()
			.from(vehiclesTable)
			.where(inArray(vehiclesTable.id, data.ids));

		let cursor = 900;
		for (const v of rows) {
			if (v.archived || !v.published || v.status === "sold") continue;
			cursor++;
			await db
				.update(vehiclesTable)
				.set({
					featuredOrder: data.featured ? cursor : null,
					updatedAt: now,
				})
				.where(eq(vehiclesTable.id, v.id));
		}

		await normaliseFeaturedOrdersInDb();
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "featured_changed",
			summary: `${data.featured ? "Featured" : "Unfeatured"} ${rows.length} selected vehicles`,
		});
		return { ok: true as const };
	});

/** Persist exact homepage featured order. */
export const reorderFeaturedVehiclesFn = createServerFn({ method: "POST" })
	.validator(z.object({ orderedIds: z.array(z.number().int().positive()) }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const now = new Date();

		await getDb().transaction(async (tx) => {
			await tx
				.update(vehiclesTable)
				.set({ featuredOrder: null })
				.where(isNotNull(vehiclesTable.featuredOrder));
			for (const [idx, id] of data.orderedIds.entries()) {
				await tx
					.update(vehiclesTable)
					.set({ featuredOrder: idx + 1, updatedAt: now })
					.where(eq(vehiclesTable.id, id));
			}
			// Drops anything not eligible (sold, draft, archived) and closes gaps.
			await normaliseFeaturedOrdersInDb(tx);
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "featured_changed",
			summary: `Reordered ${data.orderedIds.length} homepage featured vehicles`,
		});
		return { ok: true as const };
	});

/** Publish or unpublish (move to drafts) one or more vehicles. */
export const setVehiclesPublishedFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			ids: z.array(z.number().int().positive()).min(1),
			published: z.boolean(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const db = getDb();
		const now = new Date();
		const rows = await db
			.select()
			.from(vehiclesTable)
			.where(inArray(vehiclesTable.id, data.ids));

		if (rows.length === 0) return { ok: true as const };

		await db
			.update(vehiclesTable)
			.set({
				published: data.published,
				...(data.published ? {} : { featuredOrder: null }),
				updatedAt: now,
			})
			.where(inArray(vehiclesTable.id, data.ids));

		await normaliseFeaturedOrdersInDb();

		const single = rows.length === 1 ? rows[0] : null;
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "status_changed",
			vehicleId: single?.id,
			vehicleTitle: single?.fullTitle,
			summary: single
				? data.published
					? `Published ${single.fullTitle} to storefront`
					: `Unpublished ${single.fullTitle} to drafts`
				: data.published
					? `Published ${rows.length} vehicles to storefront`
					: `Unpublished ${rows.length} vehicles to drafts`,
		});

		return { ok: true as const };
	});

/** Archive or restore vehicles. */
export const setVehiclesArchivedFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			ids: z.array(z.number().int().positive()).min(1),
			archived: z.boolean(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.delete_archive");
		const db = getDb();
		await db
			.update(vehiclesTable)
			.set({
				archived: data.archived,
				...(data.archived ? { featuredOrder: null } : {}),
				updatedAt: new Date(),
			})
			.where(inArray(vehiclesTable.id, data.ids));

		await normaliseFeaturedOrdersInDb();
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: data.archived ? "vehicle_archived" : "vehicle_restored",
			summary: `${data.archived ? "Archived" : "Restored"} ${data.ids.length} ${data.ids.length === 1 ? "vehicle" : "vehicles"}`,
		});
		return { ok: true as const };
	});

/** Permanently delete a vehicle + its Supabase Storage media (step-up 2FA enforced if 2FA is active). */
export const deleteVehiclePermanentlyFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.number().int().positive(),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.delete_archive");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error("Email 2FA confirmation required to delete permanently.");
		}

		const db = getDb();
		const [target] = await db
			.select()
			.from(vehiclesTable)
			.where(eq(vehiclesTable.id, data.id))
			.limit(1);
		if (!target) return { ok: true as const };

		const mediaRows = await db
			.select({ storagePath: vehicleMediaTable.storagePath })
			.from(vehicleMediaTable)
			.where(eq(vehicleMediaTable.vehicleId, target.id));
		const storagePaths = mediaRows
			.map((m) => m.storagePath)
			.filter((p): p is string => Boolean(p));

		await db.delete(vehiclesTable).where(eq(vehiclesTable.id, target.id));
		if (storagePaths.length > 0) {
			await deleteStorageObjects(storagePaths);
		}
		await normaliseFeaturedOrdersInDb();

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "vehicle_deleted",
			vehicleTitle: target.fullTitle,
			summary: `Permanently deleted ${target.fullTitle} (${target.stock})`,
		});
		return { ok: true as const };
	});

/** Duplicate an existing vehicle as an unpublished draft. */
export const duplicateVehicleFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.number().int().positive() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_details");
		const { copy, source } = await getDb().transaction(async (db) => {
			const [source] = await db
				.select()
				.from(vehiclesTable)
				.where(eq(vehiclesTable.id, data.id))
				.limit(1);
			if (!source) throw new Error("Source vehicle not found.");

			const stock = await generateNextStockInDb(db);
			const slug = await ensureUniqueSlug(
				slugify(`${source.fullTitle}-${stock}`),
				undefined,
				db,
			);
			const now = new Date();

			const [copy] = await db
				.insert(vehiclesTable)
				.values({
					locationId: source.locationId,
					stock,
					vin: "",
					slug,
					year: source.year,
					make: source.make,
					model: source.model,
					trim: source.trim,
					title: source.title,
					fullTitle: source.fullTitle,
					price: source.price,
					previousPrice: null,
					callForPrice: source.callForPrice,
					showPaymentEstimate: source.showPaymentEstimate,
					mileage: source.mileage,
					body: source.body,
					category: source.category,
					drivetrain: source.drivetrain,
					transmission: source.transmission,
					gearbox: source.gearbox,
					fuel: source.fuel,
					engine: source.engine,
					economy: source.economy,
					exteriorColor: source.exteriorColor,
					interiorColor: source.interiorColor,
					titleStatus: source.titleStatus,
					status: "coming_soon",
					featuredOrder: null,
					published: false,
					archived: false,
					description: source.description,
					highlights: source.highlights,
					disclosures: source.disclosures,
					customDisclosure: source.customDisclosure,
					historyReportUrl: source.historyReportUrl,
					warrantyType: source.warrantyType,
					warrantyDetails: source.warrantyDetails,
					features: source.features,
					acquisitionCost: source.acquisitionCost,
					acquisitionSource: source.acquisitionSource,
					internalNotes: source.internalNotes,
					listedAt: now,
					updatedAt: now,
				})
				.returning({ id: vehiclesTable.id, stock: vehiclesTable.stock });

			// Clone media references (keep photoKey/url, do not copy storagePath so deleting draft won't delete original's file)
			const sourceMedia = await db
				.select()
				.from(vehicleMediaTable)
				.where(eq(vehicleMediaTable.vehicleId, source.id))
				.orderBy(asc(vehicleMediaTable.sortOrder));
			if (sourceMedia.length > 0) {
				await db.insert(vehicleMediaTable).values(
					sourceMedia.map((m) => ({
						vehicleId: copy.id,
						kind: m.kind,
						photoKey: m.photoKey,
						storagePath: null,
						url: m.url,
						externalVideoUrl: m.externalVideoUrl,
						name: m.name,
						mimeType: m.mimeType,
						sizeBytes: m.sizeBytes,
						width: m.width,
						height: m.height,
						sortOrder: m.sortOrder,
						isCover: m.isCover,
					})),
				);
			}

			await db.insert(vehiclePriceHistoryTable).values({
				vehicleId: copy.id,
				previousPrice: null,
				newPrice: source.price,
				changedBy: auth.user.email,
				note: `Duplicated from ${source.stock}`,
			});
			return { copy, source };
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "vehicle_created",
			vehicleId: copy.id,
			vehicleTitle: source.fullTitle,
			summary: `Duplicated ${source.stock} as draft ${copy.stock}`,
		});

		return { id: copy.id, stock: copy.stock };
	});

/** Server-generated CSV export + persistent backup history log. */
export const exportInventoryCsvFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			scope: z
				.enum(["all", "active", "sold", "drafts", "archived"])
				.default("all"),
			preset: z.enum(["standard", "full", "pricing"]).default("standard"),
			selectedIds: z.array(z.number().int().positive()).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("backup.export");
		const db = getDb();
		const all = await fetchAllAdminVehicles();
		const source =
			data.selectedIds && data.selectedIds.length > 0
				? all.filter((v) => data.selectedIds?.includes(v.id))
				: all;

		const { csv, rowCount } = buildInventoryCsv(
			source,
			data.selectedIds?.length ? "all" : data.scope,
			data.preset,
		);
		const filename = data.selectedIds?.length
			? `auto-royal-selected-${timestampSlug()}.csv`
			: `auto-royal-inventory-${data.scope}-${timestampSlug()}.csv`;

		await db.insert(backupRecordsTable).values({
			type: "csv_export",
			scope: data.selectedIds?.length
				? `Selected (${rowCount})`
				: `${data.scope.toUpperCase()} (${data.preset})`,
			recordCount: rowCount,
			actorEmail: auth.user.email,
			filename,
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "inventory_exported",
			summary: `Exported ${rowCount} vehicles to ${filename}`,
		});

		return { csv, filename, rowCount };
	});

/** Full JSON Backup (step-up 2FA enforced when 2FA is active). */
export const createFullBackupFn = createServerFn({ method: "POST" })
	.validator(z.object({ stepUpToken: z.string().optional() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("backup.export");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error(
				"Email 2FA confirmation required to download full backup.",
			);
		}

		const db = getDb();
		const [vehicles, logs, backups] = await Promise.all([
			fetchAllAdminVehicles(),
			db
				.select()
				.from(auditLogsTable)
				.orderBy(desc(auditLogsTable.createdAt))
				.limit(200),
			db
				.select()
				.from(backupRecordsTable)
				.orderBy(desc(backupRecordsTable.createdAt))
				.limit(50),
		]);

		const nowIso = new Date().toISOString();
		const filename = `auto-royal-backup-${timestampSlug()}.json`;
		const payload: FullBackupPayload = {
			schemaVersion: 1,
			exportedAt: nowIso,
			exportedBy: auth.user.email,
			dealership: "Auto Royal LLC",
			vehicles,
			auditLog: logs.map((l) => ({
				id: l.id,
				timestamp: l.createdAt.toISOString(),
				actor: l.actorEmail,
				action: l.action as AuditAction,
				vehicleId: l.vehicleId ?? undefined,
				vehicleTitle: l.vehicleTitle ?? undefined,
				summary: l.summary,
			})),
			backupHistory: backups.map((b) => ({
				id: b.id,
				timestamp: b.createdAt.toISOString(),
				type: b.type as BackupRecord["type"],
				scope: b.scope,
				recordCount: b.recordCount,
				actor: b.actorEmail,
				filename: b.filename,
			})),
		};

		await db.insert(backupRecordsTable).values({
			type: "json_backup",
			scope: "Full Inventory & Audit Archive",
			recordCount: vehicles.length,
			actorEmail: auth.user.email,
			filename,
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "backup_created",
			summary: `Downloaded full JSON backup (${vehicles.length} vehicles)`,
		});

		return {
			filename,
			recordCount: vehicles.length,
			content: serializeBackup(payload),
		};
	});

/** One vehicle as stored in a JSON backup (an AdminVehicle), validated like the editor input. */
const backupVehicleSchema = vehicleDraftSchema.extend({
	stock: z.string().max(40).default(""),
	slug: z.string().max(200).optional().default(""),
	title: z.string().max(240).optional(),
	fullTitle: z.string().max(240).optional(),
	archived: z.boolean().default(false),
	listedAt: z.string().optional(),
	soldAt: z.string().nullable().optional(),
	soldPrice: z.number().int().min(0).nullable().optional(),
	priceHistory: z
		.array(
			z.object({
				date: z.string(),
				previousPrice: z.number().int().nullable(),
				newPrice: z.number().int(),
				changedBy: z.string().max(200),
				note: z.string().max(300).optional(),
			}),
		)
		.default([]),
});

function parseDateOr(raw: string | null | undefined, fallback: Date): Date {
	if (!raw) return fallback;
	const d = new Date(raw);
	return Number.isNaN(d.getTime()) ? fallback : d;
}

/**
 * Restore vehicles (with photos, videos and price history) from an Auto Royal JSON backup.
 * Vehicles whose stock number already exists are overwritten. Runs as one transaction,
 * so a bad record leaves the database unchanged. Step-up 2FA enforced when 2FA is on.
 */
export const restoreBackupJsonFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			rawJson: z.string().min(2),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("backup.restore");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			return {
				ok: false as const,
				error: "Email 2FA confirmation required to restore a backup.",
			};
		}

		const parsed = parseBackupJson(data.rawJson);
		if (!parsed.ok) {
			return { ok: false as const, error: parsed.error };
		}

		const vehicles: z.infer<typeof backupVehicleSchema>[] = [];
		for (const [i, raw] of parsed.data.vehicles.entries()) {
			const result = backupVehicleSchema.safeParse(raw);
			if (!result.success) {
				const issue = result.error.issues[0];
				const label = (raw as { stock?: string }).stock || `record ${i + 1}`;
				return {
					ok: false as const,
					error: `Vehicle ${label} in the backup is invalid (${issue?.path.join(".") || "record"}: ${issue?.message}). Nothing was restored.`,
				};
			}
			vehicles.push(result.data);
		}

		const restored = await getDb().transaction(async (db) => {
			let count = 0;
			for (const v of vehicles) {
				const now = new Date();
				const stock =
					v.stock.trim().toUpperCase() || (await generateNextStockInDb(db));
				const make = v.make.trim() || "Draft";
				const model = v.model.trim() || "Vehicle";
				const trim = v.trim.trim();
				const title = v.title?.trim() || `${v.year} ${make} ${model}`;
				const fullTitle =
					v.fullTitle?.trim() ||
					[v.year, make, model, trim].filter(Boolean).join(" ");
				const isSold = v.status === "sold";

				const values = {
					vin: v.vin.trim().toUpperCase(),
					classicVinOverride: Boolean(v.classicVinOverride),
					year: v.year,
					make,
					model,
					trim,
					title,
					fullTitle,
					price: v.price,
					previousPrice: v.previousPrice,
					callForPrice: v.callForPrice,
					showPaymentEstimate: v.showPaymentEstimate,
					mileage: v.mileage,
					body: v.body,
					category: v.category,
					drivetrain: v.drivetrain,
					transmission: v.transmission,
					gearbox: v.gearbox,
					fuel: v.fuel,
					engine: v.engine,
					economy: v.economy,
					exteriorColor: v.exteriorColor,
					interiorColor: v.interiorColor,
					titleStatus: v.titleStatus,
					status: v.status,
					featuredOrder: v.featuredOrder,
					published: v.published,
					archived: v.archived,
					description: v.description,
					highlights: v.highlights,
					disclosures: v.disclosures,
					customDisclosure: v.customDisclosure,
					historyReportUrl: v.historyReportUrl ?? "",
					warrantyType: v.warrantyType,
					warrantyDetails: v.warrantyDetails,
					buyersGuideUrl: v.buyersGuideUrl,
					promoLabel: v.promoLabel,
					promoConditions: v.promoConditions,
					promoExpiresAt: v.promoExpiresAt ? new Date(v.promoExpiresAt) : null,
					promoType: v.promoType,
					promoAmount: v.promoType === "other" ? null : v.promoAmount,
					promoStartsAt: v.promoStartsAt ? new Date(v.promoStartsAt) : null,
					promoFeatured: v.promoFeatured,
					features: v.features,
					decodedFields: v.decodedFields ?? [],
					acquisitionCost: v.acquisitionCost,
					acquisitionSource: v.acquisitionSource,
					internalNotes: v.internalNotes,
					soldAt: isSold ? parseDateOr(v.soldAt, now) : null,
					soldPrice: isSold ? (v.soldPrice ?? v.price) : null,
					updatedAt: now,
				};

				const [existing] = await db
					.select({ id: vehiclesTable.id })
					.from(vehiclesTable)
					.where(eq(vehiclesTable.stock, stock))
					.limit(1);

				let vehicleId: number;
				if (existing) {
					vehicleId = existing.id;
					await db
						.update(vehiclesTable)
						.set(values)
						.where(eq(vehiclesTable.id, vehicleId));
				} else {
					const slug = await ensureUniqueSlug(
						v.slug || slugify(`${fullTitle}-${stock}`),
						undefined,
						db,
					);
					const primaryLoc = await getPrimaryLocation();
					const [ins] = await db
						.insert(vehiclesTable)
						.values({
							...values,
							locationId: v.locationId ?? primaryLoc.id,
							stock,
							slug,
							listedAt: parseDateOr(v.listedAt, now),
						})
						.returning({ id: vehiclesTable.id });
					vehicleId = ins.id;
				}

				await replaceVehicleMedia(db, vehicleId, v.media);

				// Bring back price history for vehicles that weren't in the database
				// (existing vehicles keep their own history to avoid duplicates).
				if (!existing && v.priceHistory.length > 0) {
					await db.insert(vehiclePriceHistoryTable).values(
						v.priceHistory.map((h) => ({
							vehicleId,
							previousPrice: h.previousPrice,
							newPrice: h.newPrice,
							changedBy: h.changedBy,
							note: h.note ?? "",
							createdAt: parseDateOr(h.date, now),
						})),
					);
				}
				count++;
			}
			await normaliseFeaturedOrdersInDb(db);
			return count;
		});

		const db = getDb();
		await db.insert(backupRecordsTable).values({
			type: "json_restore",
			scope: "Restored from JSON Backup",
			recordCount: restored,
			actorEmail: auth.user.email,
			filename: `restored-${timestampSlug()}.json`,
		});
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "backup_restored",
			summary: `Restored ${restored} vehicles (with media and price history) from JSON backup`,
		});

		return { ok: true as const, recordCount: restored };
	});

/** Move one or more vehicles to another dealership location (PRD FX-02). */
export const transferVehiclesLocationFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			ids: z.array(z.number().int().positive()).min(1).max(200),
			locationId: z.string().uuid(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("inventory.write_pricing_status", {
			locationId: data.locationId,
		});
		const locations = await getAllDealerLocations();
		const target = locations.find(
			(l) => l.id === data.locationId && l.isActive,
		);
		if (!target) throw new Error("Destination location is not active.");

		const db = getDb();
		const updated = await db
			.update(vehiclesTable)
			.set({ locationId: target.id, updatedAt: new Date() })
			.where(inArray(vehiclesTable.id, data.ids))
			.returning({ id: vehiclesTable.id });

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: target.id,
			action: "vehicles_transferred",
			summary: `Transferred ${updated.length} vehicle(s) to ${target.name} (${target.code})`,
		});

		return { ok: true as const, count: updated.length };
	});
