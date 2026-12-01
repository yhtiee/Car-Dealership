import { SEED_VEHICLES } from "#/data/inventory.seed";
import { isThreeByTwo } from "#/lib/images";
import {
	filterVehicles,
	type InventorySearch,
	inCategory,
	isListed,
	PAGE_SIZE,
	sortVehicles,
} from "#/lib/inventory-search";
import {
	CATEGORIES,
	type Category,
	isPublicCategory,
	PUBLIC_CATEGORIES,
	type Vehicle,
} from "#/types/vehicle";

/**
 * Data access seam. Today: in-memory seed. Next: Postgres (Drizzle) behind the same interface,
 * fed by the admin inventory system (PRD §8, §16). Server-only: imported from server functions.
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

const publicVehicles = () =>
	SEED_VEHICLES.filter((v) => isPublicCategory(v.category));
const listed = () => publicVehicles().filter(isListed);
const uniqSorted = (a: string[]) =>
	[...new Set(a)].sort((x, y) => x.localeCompare(y));

export const seedRepository: InventoryRepository = {
	async list(search) {
		if (search.category && !isPublicCategory(search.category)) {
			return { items: [], total: 0, page: search.page ?? 1, pageCount: 0 };
		}
		const all = sortVehicles(
			filterVehicles(publicVehicles(), search),
			search.sort,
		);
		const page = search.page ?? 1;
		// "Load more" pattern: page N returns the first N pages so the grid can grow in place.
		return {
			items: all.slice(0, page * PAGE_SIZE),
			total: all.length,
			page,
			pageCount: Math.ceil(all.length / PAGE_SIZE),
		};
	},
	async bySlug(slug) {
		return publicVehicles().find((v) => v.slug === slug) ?? null;
	},
	async byStock(stock) {
		return (
			publicVehicles().find(
				(v) => v.stock.toLowerCase() === stock.toLowerCase(),
			) ?? null
		);
	},
	async featured() {
		return listed()
			.filter((v) => v.featuredOrder !== null)
			.sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
	},
	async recent(limit) {
		// Carousels only use 3:2 photos so the slide shows the whole image.
		return sortVehicles(
			listed().filter(
				(v) => v.featuredOrder === null && isThreeByTwo(v.photos[0]),
			),
			"newest",
		).slice(0, limit);
	},
	async similar(v, limit) {
		return listed()
			.filter(
				(x) =>
					x.id !== v.id &&
					isThreeByTwo(x.photos[0]) &&
					(x.category === v.category || x.body === v.body),
			)
			.sort((a, b) => Math.abs(a.price - v.price) - Math.abs(b.price - v.price))
			.slice(0, limit);
	},
	async categoryStats() {
		const all = listed();
		return PUBLIC_CATEGORIES.map((c) => {
			const list = all.filter((v) => inCategory(v, c));
			const prices = list.map((v) => v.price).sort((a, b) => a - b);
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
				yearMin: Math.min(...years),
				yearMax: Math.max(...years),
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
		const all = listed();
		return Object.fromEntries(
			CATEGORIES.map((c) => [c, all.filter((v) => inCategory(v, c)).length]),
		) as Record<Category, number>;
	},
	async makes() {
		return uniqSorted(listed().map((v) => v.make));
	},
	async modelsByMake() {
		const out: Record<string, string[]> = {};
		for (const v of listed()) {
			out[v.make] = [...(out[v.make] ?? []), v.model];
		}
		for (const k of Object.keys(out)) out[k] = uniqSorted(out[k]);
		return out;
	},
	async count() {
		return listed().length;
	},
	async countMatching(search) {
		if (search.category && !isPublicCategory(search.category)) return 0;
		return filterVehicles(publicVehicles(), search).length;
	},
	async bounds() {
		const all = listed();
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

export const inventory: InventoryRepository = seedRepository;
