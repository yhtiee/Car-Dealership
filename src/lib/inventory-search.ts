import { z } from "zod";
import type { Category, Vehicle } from "#/types/vehicle";
import {
	activePromo,
	BODY_STYLES,
	CATEGORIES,
	DRIVETRAINS,
} from "#/types/vehicle";

/**
 * /inventory search params (PRD INV-03..08). Validated by the route, so every filter
 * lives in the URL and is shareable, bookmarkable and back-button safe.
 */
const csv = <T extends string>(values: readonly [T, ...T[]]) =>
	z
		.union([z.array(z.enum(values)), z.string()])
		.optional()
		.transform((v) => {
			if (!v) return undefined;
			const arr = Array.isArray(v) ? v : v.split(",");
			const out = arr.filter((x): x is T =>
				(values as readonly string[]).includes(x),
			);
			return out.length ? out : undefined;
		});

export const SORTS = [
	"newest",
	"price_asc",
	"price_desc",
	"miles_asc",
	"year_desc",
	"year_asc",
] as const;
export type Sort = (typeof SORTS)[number];

export const inventorySearchSchema = z.object({
	location: z.string().trim().max(64).optional().catch(undefined),
	category: z
		.enum(CATEGORIES as [Category, ...Category[]])
		.optional()
		.catch(undefined),
	q: z.string().trim().max(80).optional().catch(undefined),
	make: z.string().max(40).optional().catch(undefined),
	model: z.string().max(40).optional().catch(undefined),
	year_min: z.coerce
		.number()
		.int()
		.min(1900)
		.max(2100)
		.optional()
		.catch(undefined),
	year_max: z.coerce
		.number()
		.int()
		.min(1900)
		.max(2100)
		.optional()
		.catch(undefined),
	price_min: z.coerce.number().int().positive().optional().catch(undefined),
	price_max: z.coerce.number().int().positive().optional().catch(undefined),
	miles_max: z.coerce.number().int().positive().optional().catch(undefined),
	body: csv(BODY_STYLES as [string, ...string[]])
		.catch(undefined)
		.optional(),
	drive: csv(DRIVETRAINS as [string, ...string[]])
		.catch(undefined)
		.optional(),
	fuel: csv(["Gasoline", "Electric", "Hybrid", "Diesel"])
		.catch(undefined)
		.optional(),
	gearbox: csv(["Automatic", "Manual"]).catch(undefined).optional(),
	/** Only cars with a live promotion (?promo=true). */
	promo: z
		.union([z.boolean(), z.literal("true").transform(() => true)])
		.optional()
		.catch(undefined),
	sort: z.enum(SORTS).optional().catch(undefined),
	page: z.coerce.number().int().min(1).max(100).optional().catch(undefined),
	/** Slug of the vehicle open in the side panel (shareable, back-button closes it). */
	v: z.string().max(160).optional().catch(undefined),
});
export type InventorySearch = z.infer<typeof inventorySearchSchema>;

/** SUVs and trucks are shopped by body style as well as by merchandising category. */
export function inCategory(v: Vehicle, category?: Category): boolean {
	if (!category) return true;
	if (category === "suv") return v.body === "SUV" || v.body === "Wagon";
	if (category === "truck") return v.body === "Pickup";
	return v.category === category;
}

export function isListed(v: Vehicle): boolean {
	return v.status !== "sold";
}

export function filterVehicles(list: Vehicle[], s: InventorySearch): Vehicle[] {
	const terms = (s.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
	const now = new Date();
	return list.filter((v) => {
		if (!isListed(v)) return false;
		if (s.location && v.location?.slug !== s.location) return false;
		if (!inCategory(v, s.category)) return false;
		if (s.make && v.make !== s.make) return false;
		if (s.model && v.model !== s.model) return false;
		if (s.year_min && v.year < s.year_min) return false;
		if (s.year_max && v.year > s.year_max) return false;
		if (s.price_min && v.price < s.price_min) return false;
		if (s.price_max && v.price > s.price_max) return false;
		if (s.miles_max && v.mileage > s.miles_max) return false;
		if (s.body && !s.body.includes(v.body)) return false;
		if (s.drive && !s.drive.includes(v.drivetrain)) return false;
		if (s.fuel && !s.fuel.includes(v.fuel)) return false;
		if (s.gearbox && !s.gearbox.includes(v.gearbox)) return false;
		if (s.promo && !activePromo(v, now)) return false;
		if (terms.length) {
			const hay = [
				v.fullTitle,
				v.body,
				v.drivetrain,
				v.category,
				v.fuel,
				v.gearbox,
				v.exteriorColor,
				v.stock,
				v.vin,
				...v.highlights,
			]
				.join(" ")
				.toLowerCase();
			if (!terms.every((t) => hay.includes(t))) return false;
		}
		return true;
	});
}

const SORTERS: Record<Sort, (a: Vehicle, b: Vehicle) => number> = {
	newest: (a, b) => b.listedAt.localeCompare(a.listedAt),
	price_asc: (a, b) => a.price - b.price,
	price_desc: (a, b) => b.price - a.price,
	miles_asc: (a, b) => a.mileage - b.mileage,
	year_desc: (a, b) => b.year - a.year,
	year_asc: (a, b) => a.year - b.year,
};

export function sortVehicles(
	list: Vehicle[],
	sort: Sort = "newest",
): Vehicle[] {
	return [...list].sort(SORTERS[sort]);
}

export const PAGE_SIZE = 12;

/** Keys that narrow the result set (excludes sort, paging and the open vehicle). */
export const FILTER_KEYS = [
	"location",
	"category",
	"q",
	"make",
	"model",
	"year_min",
	"year_max",
	"price_min",
	"price_max",
	"miles_max",
	"body",
	"drive",
	"fuel",
	"gearbox",
	"promo",
] as const;
export type InventoryFilters = Pick<
	InventorySearch,
	(typeof FILTER_KEYS)[number]
>;

export function pickFilters(s: InventorySearch): InventoryFilters {
	const out: Record<string, unknown> = {};
	for (const k of FILTER_KEYS) if (s[k] !== undefined) out[k] = s[k];
	return out as InventoryFilters;
}

/** Number of filter "facts" applied, excluding category and keyword (they have their own UI). */
export function countModalFilters(s: InventoryFilters): number {
	let n = 0;
	if (s.make) n++;
	if (s.model) n++;
	if (s.year_min || s.year_max) n++;
	if (s.price_min || s.price_max) n++;
	if (s.miles_max) n++;
	if (s.promo) n++;
	n +=
		(s.body?.length ?? 0) +
		(s.drive?.length ?? 0) +
		(s.fuel?.length ?? 0) +
		(s.gearbox?.length ?? 0);
	return n;
}
