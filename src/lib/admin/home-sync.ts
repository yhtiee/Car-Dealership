import { isThreeByTwo } from "#/lib/images";
import { inCategory, isListed, sortVehicles } from "#/lib/inventory-search";
import type { CategoryStat } from "#/server/inventory-repository";
import type { AdminVehicle } from "#/types/admin";
import {
	CATEGORIES,
	type Category,
	isPublicCategory,
	PUBLIC_CATEGORIES,
	type Vehicle,
} from "#/types/vehicle";

export const ADMIN_INVENTORY_STORAGE_KEY = "auto_royal_admin_inventory_v1";
export const ADMIN_SYNC_EVENT = "auto-royal:inventory-updated";

export interface SyncedHomeData {
	featured: (Vehicle & { coverImageUrl?: string })[];
	recent: (Vehicle & { coverImageUrl?: string })[];
	categoryCounts: Record<Category, number>;
	total: number;
	makes: string[];
	modelsByMake: Record<string, string[]>;
	categoryStats: CategoryStat[];
}

const uniqSorted = (a: string[]) =>
	[...new Set(a)].sort((x, y) => x.localeCompare(y));

function toHomeVehicle(v: AdminVehicle): Vehicle & { coverImageUrl?: string } {
	const firstPhoto = v.media.find((m) => m.kind === "photo");
	const coverImageUrl =
		v.coverImageUrl ||
		(firstPhoto && !firstPhoto.photoKey ? firstPhoto.url : undefined);
	return {
		...v,
		coverImageUrl,
	};
}

/**
 * Derives the exact data shape consumed by `routes/index.tsx` from the live admin inventory store.
 * Sold, draft (unpublished), and archived vehicles are automatically excluded from the homepage.
 */
export function computeHomeDataFromAdmin(
	vehicles: AdminVehicle[],
): SyncedHomeData {
	const livePublished = vehicles.filter(
		(v) => !v.archived && v.published && isListed(v),
	);

	// Featured: any explicitly featured live vehicle (in admin-chosen order)
	const featured = livePublished
		.filter((v) => v.featuredOrder !== null)
		.sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0))
		.map(toHomeVehicle);

	// Public catalog follows PUBLIC_CATEGORIES for search dropdowns & category index
	const publicListed = livePublished.filter((v) =>
		isPublicCategory(v.category),
	);

	const recent = sortVehicles(
		publicListed.filter(
			(v) =>
				v.featuredOrder === null &&
				(isThreeByTwo(v.photos[0]) || Boolean(v.coverImageUrl)),
		),
		"newest",
	)
		.slice(0, 8)
		.map((v) => toHomeVehicle(v as AdminVehicle));

	const categoryStats: CategoryStat[] = PUBLIC_CATEGORIES.map((c) => {
		const list = publicListed.filter((v) => inCategory(v, c));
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

	const categoryCounts = Object.fromEntries(
		CATEGORIES.map((c) => [
			c,
			publicListed.filter((v) => inCategory(v, c)).length,
		]),
	) as Record<Category, number>;

	const makes = uniqSorted(publicListed.map((v) => v.make));
	const modelsByMake: Record<string, string[]> = {};
	for (const v of publicListed) {
		modelsByMake[v.make] = [...(modelsByMake[v.make] ?? []), v.model];
	}
	for (const k of Object.keys(modelsByMake)) {
		modelsByMake[k] = uniqSorted(modelsByMake[k]);
	}

	return {
		featured,
		recent,
		categoryCounts,
		total: publicListed.length,
		makes,
		modelsByMake,
		categoryStats,
	};
}

export function readStoredAdminVehicles(): AdminVehicle[] | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage.getItem(ADMIN_INVENTORY_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as { vehicles?: AdminVehicle[] };
		return Array.isArray(parsed.vehicles) ? parsed.vehicles : null;
	} catch {
		return null;
	}
}
