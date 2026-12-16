import { and, asc, desc, eq } from "drizzle-orm";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import type { VehicleEventType } from "#/lib/admin/analytics";
import { resolveVehicleHistoryReport } from "#/lib/history-report";
import { isThreeByTwo, PHOTOS, type PhotoKey } from "#/lib/images";
import {
	filterVehicles,
	type InventorySearch,
	inCategory,
	isListed,
	PAGE_SIZE,
	sortVehicles,
} from "#/lib/inventory-search";
import { FALLBACK_LOCATION, toVehicleLocation } from "#/lib/locations";
import { getDb, withDbRetry } from "#/server/db";
import {
	vehicleEventsTable,
	vehicleMediaTable,
	vehiclesTable,
} from "#/server/db/schema";
import { getDealerHistoryReportConfig } from "#/server/dealer-settings";
import { hasDatabaseUrl } from "#/server/env";
import { getAllDealerLocations } from "#/server/locations";
import {
	activePromo,
	type BodyStyle,
	CATEGORIES,
	type Category,
	type Drivetrain,
	type FuelType,
	type Gearbox,
	isPublicCategory,
	PROMO_TYPES,
	type PromoType,
	PUBLIC_CATEGORIES,
	type TitleStatus,
	type Vehicle,
	type VehicleGalleryPhoto,
	type VehicleStatus,
	type VehicleVideoItem,
	type WarrantyType,
	withActivePromo,
} from "#/types/vehicle";

/**
 * Data access seam. Powered by Supabase Postgres (Drizzle) when DATABASE_URL is configured,
 * with seedRepository fallback for isolated offline unit tests.
 */
export interface InventoryRepository {
	list(search: InventorySearch): Promise<{
		items: Vehicle[];
		total: number;
		page: number;
		pageCount: number;
	}>;
	bySlug(slug: string): Promise<Vehicle | null>;
	byStock(stock: string): Promise<Vehicle | null>;
	featured(): Promise<Vehicle[]>;
	recent(limit: number): Promise<Vehicle[]>;
	similar(v: Vehicle, limit: number): Promise<Vehicle[]>;
	categoryCounts(): Promise<Record<Category, number>>;
	/** Per-category facts for the home "index" (prices drive the price ruler). */
	categoryStats(): Promise<CategoryStat[]>;
	makes(): Promise<string[]>;
	modelsByMake(): Promise<Record<string, string[]>>;
	count(): Promise<number>;
	/** Count only (filter modal live total). */
	countMatching(search: InventorySearch): Promise<number>;
	/** Ranges for the filter sliders. */
	bounds(): Promise<InventoryBounds>;
}

export interface CategoryStat {
	category: Category;
	count: number;
	prices: number[];
	minPrice: number;
	maxPrice: number;
	yearMin: number;
	yearMax: number;
	/** Most common makes, most frequent first. */
	makes: string[];
	/** Distinct "Make Model" names in stock, newest year first. */
	models: string[];
}

export interface InventoryBounds {
	priceMin: number;
	priceMax: number;
	yearMin: number;
	yearMax: number;
	milesMax: number;
}

const uniqSorted = (a: string[]) =>
	[...new Set(a)].sort((x, y) => x.localeCompare(y));

function isPhotoKey(k: string | null | undefined): k is PhotoKey {
	return Boolean(k && k in PHOTOS);
}

const PUBLIC_CACHE_TTL_MS = 60_000;
let cachedPublishedVehicles: { data: Vehicle[]; expiresAt: number } | null =
	null;
let inFlightPublishedLoad: Promise<Vehicle[]> | null = null;

/** Call after any Admin write so the homepage immediately reflects DB changes. */
export function invalidatePublicInventoryCache(): void {
	cachedPublishedVehicles = null;
}

/** Best-effort analytics tracking for live vehicle views and inquiries. */
export async function recordVehicleEvent(
	vehicleId: number,
	eventType: VehicleEventType,
): Promise<void> {
	if (!hasDatabaseUrl()) return;
	try {
		const db = getDb();
		await db.insert(vehicleEventsTable).values({
			vehicleId,
			eventType,
		});
	} catch {
		// Never block public page rendering or lead submission on analytics logging
	}
}

async function queryLivePublishedVehicles(): Promise<Vehicle[]> {
	const [dealerHistoryConfig, dealerLocations, [rows, mediaRows]] =
		await Promise.all([
			getDealerHistoryReportConfig(),
			getAllDealerLocations(),
			withDbRetry(async () => {
				const db = getDb();
				const vehicleRows = await db
					.select()
					.from(vehiclesTable)
					.where(
						and(
							eq(vehiclesTable.archived, false),
							eq(vehiclesTable.published, true),
						),
					)
					.orderBy(desc(vehiclesTable.listedAt));
				const allMediaRows = await db
					.select()
					.from(vehicleMediaTable)
					.orderBy(
						asc(vehicleMediaTable.sortOrder),
						asc(vehicleMediaTable.createdAt),
					);
				return [vehicleRows, allMediaRows] as const;
			}),
		]);
	const locationById = new Map(
		dealerLocations.map((l) => [l.id, toVehicleLocation(l)]),
	);
	const fallbackVehicleLocation = toVehicleLocation(
		dealerLocations.find((l) => l.isPrimary) ??
			dealerLocations[0] ??
			FALLBACK_LOCATION,
	);

	const mediaByVehicle = new Map<
		number,
		(typeof vehicleMediaTable.$inferSelect)[]
	>();
	for (const m of mediaRows) {
		const list = mediaByVehicle.get(m.vehicleId) ?? [];
		list.push(m);
		mediaByVehicle.set(m.vehicleId, list);
	}

	return rows.map((v) => {
		const allMedia = mediaByVehicle.get(v.id) ?? [];
		const photosMedia = allMedia.filter((m) => m.kind === "photo");
		const videosMedia = allMedia.filter((m) => m.kind === "video");

		const photos: PhotoKey[] = [];
		const gallery: VehicleGalleryPhoto[] = [];
		for (const m of photosMedia) {
			if (isPhotoKey(m.photoKey)) {
				photos.push(m.photoKey);
				gallery.push({
					id: m.id,
					photoKey: m.photoKey,
					name: m.name || undefined,
				});
			} else if (m.url) {
				gallery.push({
					id: m.id,
					url: m.url,
					name: m.name || undefined,
				});
			}
		}

		const videos: VehicleVideoItem[] = videosMedia
			.filter((m) => Boolean(m.url || m.externalVideoUrl))
			.map((m) => ({
				id: m.id,
				url: m.url ?? undefined,
				externalUrl: m.externalVideoUrl ?? undefined,
				name: m.name || undefined,
				mimeType: m.mimeType ?? undefined,
			}));

		const firstPhoto = photosMedia[0];
		const coverImageUrl =
			firstPhoto && !firstPhoto.photoKey && firstPhoto.url
				? firstPhoto.url
				: undefined;

		return {
			id: v.id,
			stock: v.stock,
			vin: v.vin,
			slug: v.slug,
			year: v.year,
			make: v.make,
			model: v.model,
			trim: v.trim,
			title: v.title,
			fullTitle: v.fullTitle,
			soldAt: v.soldAt ? v.soldAt.toISOString() : null,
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
			highlights: Array.isArray(v.highlights) ? v.highlights : [],
			description: v.description || undefined,
			disclosures: Array.isArray(v.disclosures) ? v.disclosures : [],
			customDisclosure: v.customDisclosure || undefined,
			warrantyType: v.warrantyType as WarrantyType,
			warrantyDetails: v.warrantyDetails || undefined,
			buyersGuideUrl: v.buyersGuideUrl || undefined,
			promoLabel: v.promoLabel || undefined,
			promoConditions: v.promoConditions || undefined,
			promoExpiresAt: v.promoExpiresAt ? v.promoExpiresAt.toISOString() : null,
			promoType: (PROMO_TYPES as string[]).includes(v.promoType)
				? (v.promoType as PromoType)
				: "other",
			promoAmount: v.promoAmount,
			promoStartsAt: v.promoStartsAt ? v.promoStartsAt.toISOString() : null,
			promoFeatured: v.promoFeatured,
			historyReport: resolveVehicleHistoryReport(
				{
					vin: v.vin,
					stock: v.stock,
					historyReportUrl: v.historyReportUrl,
				},
				dealerHistoryConfig,
			),
			photos,
			coverImageUrl,
			gallery,
			videos,
			locationId: v.locationId,
			location: locationById.get(v.locationId) ?? fallbackVehicleLocation,
			features: v.features && typeof v.features === "object" ? v.features : {},
		};
	});
}

async function loadLivePublishedVehicles(): Promise<Vehicle[]> {
	const now = Date.now();
	if (cachedPublishedVehicles && cachedPublishedVehicles.expiresAt > now) {
		return cachedPublishedVehicles.data;
	}
	if (!inFlightPublishedLoad) {
		inFlightPublishedLoad = queryLivePublishedVehicles()
			.then((data) => {
				cachedPublishedVehicles = {
					data,
					expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
				};
				return data;
			})
			.finally(() => {
				inFlightPublishedLoad = null;
			});
	}
	return inFlightPublishedLoad;
}

/** In the homepage Featured row: featured by an admin, or on a live "feature while it runs" promotion. */
function isPromoFeatured(v: Vehicle, now: Date): boolean {
	return Boolean(v.promoFeatured && activePromo(v, now));
}

function buildRepository(
	loadVehicles: () => Promise<Vehicle[]>,
): InventoryRepository {
	// Promotions are applied per read (after the cache), so a promo price never
	// outlives its expiry and a scheduled one appears on its start date.
	const getAllVehicles = async () => {
		const now = new Date();
		return (await loadVehicles()).map((v) => withActivePromo(v, now));
	};
	const publicVehicles = async () =>
		(await getAllVehicles()).filter((v) => isPublicCategory(v.category));
	const listed = async () => (await publicVehicles()).filter(isListed);

	return {
		async list(search) {
			if (search.category && !isPublicCategory(search.category)) {
				return { items: [], total: 0, page: search.page ?? 1, pageCount: 0 };
			}
			const all = sortVehicles(
				filterVehicles(await publicVehicles(), search),
				search.sort,
			);
			const page = search.page ?? 1;
			return {
				items: all.slice(0, page * PAGE_SIZE),
				total: all.length,
				page,
				pageCount: Math.ceil(all.length / PAGE_SIZE),
			};
		},
		async bySlug(slug) {
			return (await getAllVehicles()).find((v) => v.slug === slug) ?? null;
		},
		async byStock(stock) {
			return (
				(await getAllVehicles()).find(
					(v) => v.stock.toLowerCase() === stock.toLowerCase(),
				) ?? null
			);
		},
		async featured() {
			// Vehicles featured by Admin appear first, in their saved order; then cars on a
			// live "feature while it runs" promotion, soonest-ending first.
			const now = new Date();
			const all = (await getAllVehicles()).filter(isListed);
			const pinned = all
				.filter((v) => v.featuredOrder !== null)
				.sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
			const promoted = all
				.filter(
					(v) =>
						v.featuredOrder === null &&
						isPublicCategory(v.category) &&
						isPromoFeatured(v, now),
				)
				.sort((a, b) =>
					(a.promoExpiresAt ?? "").localeCompare(b.promoExpiresAt ?? ""),
				);
			return [...pinned, ...promoted];
		},
		async recent(limit) {
			const now = new Date();
			return sortVehicles(
				(await listed()).filter(
					(v) =>
						v.featuredOrder === null &&
						!isPromoFeatured(v, now) &&
						(isThreeByTwo(v.photos[0]) || Boolean(v.coverImageUrl)),
				),
				"newest",
			).slice(0, limit);
		},
		async similar(v, limit) {
			return (await listed())
				.filter(
					(x) =>
						x.id !== v.id &&
						(isThreeByTwo(x.photos[0]) || Boolean(x.coverImageUrl)) &&
						(x.category === v.category || x.body === v.body),
				)
				.sort(
					(a, b) => Math.abs(a.price - v.price) - Math.abs(b.price - v.price),
				)
				.slice(0, limit);
		},
		async categoryStats() {
			const all = await listed();
			return PUBLIC_CATEGORIES.map((c) => {
				const list = all.filter((v) => inCategory(v, c));
				const prices = list
					.map((v) => v.price)
					.filter((p) => p > 0)
					.sort((a, b) => a - b);
				const years = list.map((v) => v.year);
				const freq = new Map<string, number>();
				for (const v of list) freq.set(v.make, (freq.get(v.make) ?? 0) + 1);
				const makes = [...freq.entries()]
					.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
					.map(([m]) => m);
				return {
					category: c,
					count: list.length,
					prices,
					minPrice: prices[0] ?? 0,
					maxPrice: prices[prices.length - 1] ?? 0,
					yearMin: years.length ? Math.min(...years) : new Date().getFullYear(),
					yearMax: years.length ? Math.max(...years) : new Date().getFullYear(),
					makes,
					models: [
						...new Set(
							[...list]
								.sort((a, b) => b.year - a.year)
								.map((v) => `${v.make} ${v.model}`),
						),
					],
				};
			});
		},
		async categoryCounts() {
			const all = await listed();
			return Object.fromEntries(
				CATEGORIES.map((c) => [c, all.filter((v) => inCategory(v, c)).length]),
			) as Record<Category, number>;
		},
		async makes() {
			return uniqSorted((await listed()).map((v) => v.make));
		},
		async modelsByMake() {
			const out: Record<string, string[]> = {};
			for (const v of await listed()) {
				out[v.make] = [...(out[v.make] ?? []), v.model];
			}
			for (const k of Object.keys(out)) out[k] = uniqSorted(out[k]);
			return out;
		},
		async count() {
			return (await listed()).length;
		},
		async countMatching(search) {
			if (search.category && !isPublicCategory(search.category)) return 0;
			return filterVehicles(await publicVehicles(), search).length;
		},
		async bounds() {
			const all = await listed();
			if (all.length === 0) {
				return {
					priceMin: 0,
					priceMax: 100000,
					yearMin: 2015,
					yearMax: new Date().getFullYear(),
					milesMax: 150000,
				};
			}
			const prices = all.map((v) => v.price);
			const years = all.map((v) => v.year);
			const floor = (n: number, step: number) => Math.floor(n / step) * step;
			const ceil = (n: number, step: number) => Math.ceil(n / step) * step;
			return {
				priceMin: floor(Math.min(...prices), 5000),
				priceMax: ceil(Math.max(...prices), 5000),
				yearMin: Math.min(...years),
				yearMax: Math.max(...years),
				milesMax: ceil(Math.max(...all.map((v) => v.mileage)), 10000),
			};
		},
	};
}

export const seedRepository: InventoryRepository = buildRepository(async () =>
	SEED_VEHICLES.map((v) => ({
		...v,
		locationId: FALLBACK_LOCATION.id,
		location: toVehicleLocation(FALLBACK_LOCATION),
		featuredOrder: isPublicCategory(v.category) ? v.featuredOrder : null,
	})),
);

export const postgresRepository: InventoryRepository = buildRepository(
	loadLivePublishedVehicles,
);

export const inventory: InventoryRepository = {
	list: (s) => (hasDatabaseUrl() ? postgresRepository : seedRepository).list(s),
	bySlug: (slug) =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).bySlug(slug),
	byStock: (stock) =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).byStock(stock),
	featured: () =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).featured(),
	recent: (limit) =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).recent(limit),
	similar: (v, limit) =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).similar(v, limit),
	categoryCounts: () =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).categoryCounts(),
	categoryStats: () =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).categoryStats(),
	makes: () => (hasDatabaseUrl() ? postgresRepository : seedRepository).makes(),
	modelsByMake: () =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).modelsByMake(),
	count: () => (hasDatabaseUrl() ? postgresRepository : seedRepository).count(),
	countMatching: (s) =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).countMatching(s),
	bounds: () =>
		(hasDatabaseUrl() ? postgresRepository : seedRepository).bounds(),
};
