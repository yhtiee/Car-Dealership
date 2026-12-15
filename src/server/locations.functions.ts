import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { FALLBACK_LOCATION, locationSlug } from "#/lib/locations";
import {
	recordAuditLog,
	requireAdminSession,
	requirePermission,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import { locationsTable, vehiclesTable } from "#/server/db/schema";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";
import {
	type AdminDealerLocation,
	getLocationBySlug,
	getPublicLocations,
	invalidateLocationsCache,
	rowToDealerLocation,
} from "#/server/locations";

const hoursTupleSchema = z
	.tuple([z.number().min(0).max(24), z.number().min(0).max(24)])
	.refine(([o, c]) => o < c, "Opening hour must be before closing hour")
	.nullable();

const locationInputSchema = z.object({
	id: z.string().uuid().optional(),
	name: z.string().trim().min(2, "Enter a location name").max(120),
	legalName: z.string().trim().max(120).default(""),
	slug: z.string().trim().max(64).default(""),
	code: z
		.string()
		.trim()
		.min(2, "Enter a short store code (e.g. EVR)")
		.max(12)
		.transform((s) => s.toUpperCase().replace(/[^A-Z0-9_-]/g, "")),
	isPrimary: z.boolean().default(false),
	isActive: z.boolean().default(true),
	isPublic: z.boolean().default(true),
	phone: z.string().trim().max(40).default(""),
	tel: z.string().trim().max(40).default(""),
	sms: z.string().trim().max(40).default(""),
	email: z.string().trim().max(120).default(""),
	street: z.string().trim().max(160).default(""),
	suite: z.string().trim().max(80).default(""),
	city: z.string().trim().max(80).default(""),
	region: z.string().trim().max(40).default("WA"),
	postalCode: z.string().trim().max(24).default(""),
	country: z.string().trim().max(4).default("US"),
	lat: z.number().min(-90).max(90).nullable().optional(),
	lng: z.number().min(-180).max(180).nullable().optional(),
	mapsPlaceId: z.string().trim().max(160).default(""),
	timeZone: z.string().trim().max(64).default("America/Los_Angeles"),
	hours: z.array(hoursTupleSchema).length(7),
	dealerLicence: z.string().trim().max(60).default(""),
	docFeeMax: z.string().trim().max(40).default(""),
	leadNotifyEmails: z.array(z.string().trim().email()).default([]),
	seoTitle: z.string().trim().max(140).default(""),
	seoDescription: z.string().trim().max(300).default(""),
	aboutCopy: z.string().trim().max(4000).default(""),
	sortOrder: z.number().int().min(0).max(999).default(0),
});

/** Public: all visible dealership locations + whether multi-location UI is active. */
export const getPublicLocationsFn = createServerFn({ method: "GET" }).handler(
	async () => getPublicLocations(),
);

/**
 * Public: the primary lot's contact details and hours for the site chrome (header,
 * footer, contact, disclosures). Never throws: falls back to src/lib/site.ts.
 */
export const getPublicDealerFn = createServerFn({ method: "GET" }).handler(
	async () => {
		try {
			const { primary } = await getPublicLocations();
			return primary;
		} catch (err) {
			console.error("[dealer] falling back to static site details", err);
			return FALLBACK_LOCATION;
		}
	},
);

/** Public: single location page data (location + its listed vehicles). */
export const getPublicLocationDetailFn = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().min(1).max(80) }))
	.handler(async ({ data }) => {
		const [pub, location] = await Promise.all([
			getPublicLocations(),
			getLocationBySlug(data.slug),
		]);
		if (!location) return null;
		const { inventory } = await import("#/server/inventory-repository");
		const { items, total } = await inventory.list({
			location: location.slug,
			sort: "newest",
			page: 1,
		});
		return {
			location,
			vehicles: items,
			totalVehicles: total,
			isMulti: pub.isMulti,
			allLocations: pub.locations,
		};
	});

/** Admin: list every location (active, draft, inactive) with vehicle counts. */
export const adminListLocationsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminDealerLocation[]> => {
		await requireAdminSession();
		const db = getDb();
		const [rows, counts] = await withDbRetry(() =>
			Promise.all([
				db
					.select()
					.from(locationsTable)
					.orderBy(
						desc(locationsTable.isPrimary),
						asc(locationsTable.sortOrder),
						asc(locationsTable.name),
					),
				db
					.select({
						locationId: vehiclesTable.locationId,
						total: sql<number>`count(*)::int`,
						active: sql<number>`count(*) filter (where not ${vehiclesTable.archived} and ${vehiclesTable.published} and ${vehiclesTable.status} <> 'sold')::int`,
					})
					.from(vehiclesTable)
					.groupBy(vehiclesTable.locationId),
			]),
		);

		const countMap = new Map(counts.map((c) => [c.locationId, c]));
		return rows.map((r) => {
			const c = countMap.get(r.id);
			return {
				...rowToDealerLocation(r),
				leadNotifyEmails: r.leadNotifyEmails ?? [],
				vehicleCount: c?.total ?? 0,
				activeVehicleCount: c?.active ?? 0,
				createdAt: r.createdAt.toISOString(),
				updatedAt: r.updatedAt.toISOString(),
			};
		});
	},
);

/** Admin: create or update a dealership location. */
export const adminSaveLocationFn = createServerFn({ method: "POST" })
	.validator(locationInputSchema)
	.handler(async ({ data }) => {
		const auth = await requirePermission("locations.manage");
		const slug = locationSlug(data.slug || data.name);
		if (!slug) throw new Error("Enter a valid location name or URL slug.");
		if (data.code.length < 2) {
			throw new Error("Store code must be at least 2 letters/numbers.");
		}

		const now = new Date();
		const saved = await getDb().transaction(async (db) => {
			const existingSlug = await db
				.select({ id: locationsTable.id })
				.from(locationsTable)
				.where(
					data.id
						? and(eq(locationsTable.slug, slug), ne(locationsTable.id, data.id))
						: eq(locationsTable.slug, slug),
				)
				.limit(1);
			if (existingSlug.length > 0) {
				throw new Error(`URL slug "${slug}" is already used by another lot.`);
			}

			const existingCode = await db
				.select({ id: locationsTable.id })
				.from(locationsTable)
				.where(
					data.id
						? and(
								eq(locationsTable.code, data.code),
								ne(locationsTable.id, data.id),
							)
						: eq(locationsTable.code, data.code),
				)
				.limit(1);
			if (existingCode.length > 0) {
				throw new Error(
					`Store code "${data.code}" is already used by another lot.`,
				);
			}

			if (data.isPrimary) {
				await db
					.update(locationsTable)
					.set({ isPrimary: false, updatedAt: now })
					.where(eq(locationsTable.isPrimary, true));
			}

			const values = {
				name: data.name,
				legalName: data.legalName || data.name,
				slug,
				code: data.code,
				isPrimary: data.isPrimary,
				isActive: data.isPrimary ? true : data.isActive,
				isPublic: data.isPrimary ? true : data.isPublic,
				phone: data.phone,
				tel: data.tel,
				sms: data.sms,
				email: data.email,
				street: data.street,
				suite: data.suite,
				city: data.city,
				region: data.region,
				postalCode: data.postalCode,
				country: data.country,
				lat: data.lat ?? null,
				lng: data.lng ?? null,
				mapsPlaceId: data.mapsPlaceId,
				timeZone: data.timeZone,
				hours: data.hours,
				dealerLicence: data.dealerLicence,
				docFeeMax: data.docFeeMax,
				leadNotifyEmails: data.leadNotifyEmails,
				seoTitle: data.seoTitle,
				seoDescription: data.seoDescription,
				aboutCopy: data.aboutCopy,
				sortOrder: data.sortOrder,
				updatedAt: now,
			};

			if (data.id) {
				const [prev] = await db
					.select()
					.from(locationsTable)
					.where(eq(locationsTable.id, data.id))
					.limit(1);
				if (!prev) throw new Error("Location not found.");
				if (prev.isPrimary && !data.isPrimary) {
					throw new Error(
						"Make another location primary before unsetting the primary lot.",
					);
				}
				const [updated] = await db
					.update(locationsTable)
					.set(values)
					.where(eq(locationsTable.id, data.id))
					.returning();
				return { row: updated, created: false };
			}

			const [inserted] = await db
				.insert(locationsTable)
				.values(values)
				.returning();
			return { row: inserted, created: true };
		});

		invalidateLocationsCache();
		invalidatePublicInventoryCache();
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: saved.row.id,
			action: saved.created ? "location_created" : "location_updated",
			summary: `${saved.created ? "Added" : "Updated"} location ${saved.row.name} (${saved.row.code})`,
		});

		return { ok: true as const, id: saved.row.id, slug: saved.row.slug };
	});

/** Admin: deactivate (with optional inventory transfer) or reactivate a non-primary location. */
export const adminSetLocationActiveFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			isActive: z.boolean(),
			transferToLocationId: z.string().uuid().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("locations.manage");
		const now = new Date();
		const result = await getDb().transaction(async (db) => {
			const [loc] = await db
				.select()
				.from(locationsTable)
				.where(eq(locationsTable.id, data.id))
				.limit(1);
			if (!loc) throw new Error("Location not found.");
			if (loc.isPrimary && !data.isActive) {
				throw new Error("The primary location cannot be deactivated.");
			}

			let transferred = 0;
			if (!data.isActive) {
				const [{ activeCount }] = await db
					.select({
						activeCount: sql<number>`count(*)::int`,
					})
					.from(vehiclesTable)
					.where(
						and(
							eq(vehiclesTable.locationId, loc.id),
							eq(vehiclesTable.archived, false),
							ne(vehiclesTable.status, "sold"),
						),
					);
				if (activeCount > 0) {
					if (
						!data.transferToLocationId ||
						data.transferToLocationId === loc.id
					) {
						throw new Error(
							`Transfer the ${activeCount} active vehicle(s) to another location before deactivating.`,
						);
					}
					const moved = await db
						.update(vehiclesTable)
						.set({ locationId: data.transferToLocationId, updatedAt: now })
						.where(eq(vehiclesTable.locationId, loc.id))
						.returning({ id: vehiclesTable.id });
					transferred = moved.length;
				}
			}

			await db
				.update(locationsTable)
				.set({
					isActive: data.isActive,
					isPublic: data.isActive ? loc.isPublic : false,
					updatedAt: now,
				})
				.where(eq(locationsTable.id, loc.id));

			return { name: loc.name, code: loc.code, transferred };
		});

		invalidateLocationsCache();
		invalidatePublicInventoryCache();
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: data.id,
			action: data.isActive ? "location_updated" : "location_deactivated",
			summary: data.isActive
				? `Reactivated location ${result.name} (${result.code})`
				: `Deactivated location ${result.name} (${result.code})${result.transferred > 0 ? ` and transferred ${result.transferred} vehicle(s)` : ""}`,
		});

		return { ok: true as const, transferred: result.transferred };
	});
