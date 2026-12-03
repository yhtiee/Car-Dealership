import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
	buildInventoryCsv,
	type FullBackupPayload,
	parseBackupJson,
	serializeBackup,
	timestampSlug,
} from "#/lib/admin/export";
import { slugify } from "#/lib/format";
import { PHOTOS, type PhotoKey } from "#/lib/images";
import {
	consumeStepUpToken,
	requireAdminSession,
	recordAuditLog as writeAuditLog,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import {
	auditLogsTable,
	backupRecordsTable,
	vehicleEventsTable,
	vehicleMediaTable,
	vehiclePriceHistoryTable,
	vehiclesTable,
} from "#/server/db/schema";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import { deleteStorageObjects } from "#/server/storage";
import type {
	AdminMediaItem,
	AdminVehicle,
	AuditAction,
	AuditLogEntry,
	BackupRecord,
	PriceHistoryEntry,
} from "#/types/admin";
import type {
	BodyStyle,
	Category,
	Drivetrain,
	FuelType,
	Gearbox,
	TitleStatus,
	VehicleStatus,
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
	titleStatus: z.enum(["Clean", "Rebuilt", "Salvage", "Buyback"]),
	status: z.enum(["available", "coming_soon", "reserved", "pending", "sold"]),
	featuredOrder: z.number().int().positive().nullable().default(null),
	published: z.boolean().default(true),
	highlights: z.array(z.string()).default([]),
	description: z.string().default(""),
	disclosures: z.array(z.string()).default([]),
	customDisclosure: z.string().default(""),
	historyReportUrl: z.string().max(600).optional().default(""),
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

function hydrateVehicles(
	rows: (typeof vehiclesTable.$inferSelect)[],
	mediaRows: (typeof vehicleMediaTable.$inferSelect)[],
	historyRows: (typeof vehiclePriceHistoryTable.$inferSelect)[],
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
		return hydrateVehicles(rows, mediaRows, historyRows);
	});
}

async function normaliseFeaturedOrdersInDb(): Promise<void> {
	const db = getDb();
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

async function generateNextStockInDb(): Promise<string> {
	const db = getDb();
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
): Promise<string> {
	const db = getDb();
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
		await requireAdminSession();
		const db = getDb();
		const [vehicles, logs, backups, events] = await withDbRetry(async () => {
			const allVehicles = await fetchAllAdminVehicles();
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
			return [allVehicles, auditRows, backupRows, eventRows] as const;
		});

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
				eventType: e.eventType as "view" | "inquiry",
				createdAt: e.createdAt.toISOString(),
			})),
		};
	},
);

/** Create a new vehicle with ordered media and initial price history. */
export const createAdminVehicleFn = createServerFn({ method: "POST" })
	.validator(vehicleDraftSchema)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();

		const stock =
			data.stock.trim().toUpperCase() || (await generateNextStockInDb());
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
		);

		const featuredOrder =
			data.featuredOrder !== null && data.published && data.status !== "sold"
				? 999
				: null;

		const [inserted] = await db
			.insert(vehiclesTable)
			.values({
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

		if (data.media.length > 0) {
			let photoOrder = 0;
			await db.insert(vehicleMediaTable).values(
				data.media.map((m, idx) => {
					const isCover = m.kind === "photo" && photoOrder === 0;
					if (m.kind === "photo") photoOrder++;
					return {
						vehicleId: inserted.id,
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

		await db.insert(vehiclePriceHistoryTable).values({
			vehicleId: inserted.id,
			previousPrice: null,
			newPrice: data.price,
			changedBy: auth.user.email,
			note: data.published ? "Published listing" : "Saved as draft",
		});

		await normaliseFeaturedOrdersInDb();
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
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();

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
		const slug = await ensureUniqueSlug(
			slugify(`${fullTitle || stock}-${stock}`),
			existing.id,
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
				features: inp.features ?? existing.features,
				decodedFields: inp.decodedFields ?? existing.decodedFields,
				decoderRaw:
					inp.decoderRaw !== undefined ? inp.decoderRaw : existing.decoderRaw,
				acquisitionCost:
					inp.acquisitionCost !== undefined
						? inp.acquisitionCost
						: existing.acquisitionCost,
				acquisitionSource: inp.acquisitionSource ?? existing.acquisitionSource,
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

		if (inp.media) {
			const prevMedia = await db
				.select({ storagePath: vehicleMediaTable.storagePath })
				.from(vehicleMediaTable)
				.where(eq(vehicleMediaTable.vehicleId, existing.id));
			const keptPaths = new Set(
				inp.media.map((m) => m.storagePath).filter(Boolean) as string[],
			);
			const removedPaths = prevMedia
				.map((m) => m.storagePath)
				.filter((p): p is string => Boolean(p && !keptPaths.has(p)));

			await db
				.delete(vehicleMediaTable)
				.where(eq(vehicleMediaTable.vehicleId, existing.id));

			if (inp.media.length > 0) {
				let photoIdx = 0;
				await db.insert(vehicleMediaTable).values(
					inp.media.map((m, idx) => {
						const isCover = m.kind === "photo" && photoIdx === 0;
						if (m.kind === "photo") photoIdx++;
						return {
							vehicleId: existing.id,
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

			if (removedPaths.length > 0) {
				await deleteStorageObjects(removedPaths);
			}
		}

		await normaliseFeaturedOrdersInDb();
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "vehicle_updated",
			vehicleId: existing.id,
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();
		const rows = await db
			.select()
			.from(vehiclesTable)
			.where(inArray(vehiclesTable.id, data.ids));

		for (const v of rows) {
			await db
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

		await normaliseFeaturedOrdersInDb();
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();

		await db.update(vehiclesTable).set({ featuredOrder: null });
		for (const [idx, id] of data.orderedIds.entries()) {
			await db
				.update(vehiclesTable)
				.set({ featuredOrder: idx + 1, updatedAt: now })
				.where(eq(vehiclesTable.id, id));
		}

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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
		if (auth.user.twoFactorEnabled) {
			const valid = await consumeStepUpToken(auth.user.id, data.stepUpToken);
			if (!valid) {
				throw new Error(
					"Email 2FA confirmation required to delete permanently.",
				);
			}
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
		const auth = await requireAdminSession();
		const db = getDb();
		const [source] = await db
			.select()
			.from(vehiclesTable)
			.where(eq(vehiclesTable.id, data.id))
			.limit(1);
		if (!source) throw new Error("Source vehicle not found.");

		const stock = await generateNextStockInDb();
		const slug = await ensureUniqueSlug(
			slugify(`${source.fullTitle}-${stock}`),
		);
		const now = new Date();

		const [copy] = await db
			.insert(vehiclesTable)
			.values({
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
		const auth = await requireAdminSession();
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
		const auth = await requireAdminSession();
		if (auth.user.twoFactorEnabled) {
			const valid = await consumeStepUpToken(auth.user.id, data.stepUpToken);
			if (!valid) {
				throw new Error(
					"Email 2FA confirmation required to download full backup.",
				);
			}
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

/** Restore vehicles from an Auto Royal JSON backup file. */
export const restoreBackupJsonFn = createServerFn({ method: "POST" })
	.validator(z.object({ rawJson: z.string().min(2) }))
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const parsed = parseBackupJson(data.rawJson);
		if (!parsed.ok) {
			return { ok: false as const, error: parsed.error };
		}

		const db = getDb();
		let restored = 0;

		for (const v of parsed.data.vehicles) {
			const stock = v.stock || (await generateNextStockInDb());
			const existing = await db
				.select({ id: vehiclesTable.id })
				.from(vehiclesTable)
				.where(eq(vehiclesTable.stock, stock))
				.limit(1);

			let vehicleId: number;
			if (existing.length > 0) {
				vehicleId = existing[0].id;
				await db
					.update(vehiclesTable)
					.set({
						vin: v.vin,
						year: v.year,
						make: v.make,
						model: v.model,
						trim: v.trim,
						title: v.title,
						fullTitle: v.fullTitle,
						price: v.price,
						previousPrice: v.previousPrice ?? null,
						callForPrice: Boolean(v.callForPrice),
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
						published: v.published ?? true,
						archived: v.archived ?? false,
						description: v.description ?? "",
						highlights: v.highlights ?? [],
						disclosures: v.disclosures ?? [],
						customDisclosure: v.customDisclosure ?? "",
						historyReportUrl: v.historyReportUrl ?? "",
						features: v.features ?? {},
						acquisitionCost: v.acquisitionCost ?? null,
						acquisitionSource: v.acquisitionSource ?? "",
						internalNotes: v.internalNotes ?? "",
						updatedAt: new Date(),
					})
					.where(eq(vehiclesTable.id, vehicleId));
			} else {
				const slug = await ensureUniqueSlug(
					v.slug || slugify(`${v.fullTitle}-${stock}`),
				);
				const [ins] = await db
					.insert(vehiclesTable)
					.values({
						stock,
						vin: v.vin,
						slug,
						year: v.year,
						make: v.make,
						model: v.model,
						trim: v.trim,
						title: v.title,
						fullTitle: v.fullTitle,
						price: v.price,
						previousPrice: v.previousPrice ?? null,
						callForPrice: Boolean(v.callForPrice),
						showPaymentEstimate: v.showPaymentEstimate ?? true,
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
						published: v.published ?? true,
						archived: v.archived ?? false,
						description: v.description ?? "",
						highlights: v.highlights ?? [],
						disclosures: v.disclosures ?? [],
						customDisclosure: v.customDisclosure ?? "",
						historyReportUrl: v.historyReportUrl ?? "",
						features: v.features ?? {},
						acquisitionCost: v.acquisitionCost ?? null,
						acquisitionSource: v.acquisitionSource ?? "",
						internalNotes: v.internalNotes ?? "",
						listedAt: new Date(v.listedAt || Date.now()),
						soldAt: v.soldAt ? new Date(v.soldAt) : null,
						soldPrice: v.soldPrice ?? null,
					})
					.returning({ id: vehiclesTable.id });
				vehicleId = ins.id;
			}
			restored++;
		}

		await normaliseFeaturedOrdersInDb();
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
			summary: `Restored ${restored} vehicles from JSON backup`,
		});

		return { ok: true as const, recordCount: restored };
	});
