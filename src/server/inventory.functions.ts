import { notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isThreeByTwo as PHOTO_RATIO_OK } from "#/lib/images";
import { inventorySearchSchema } from "#/lib/inventory-search";
import { inventory, recordVehicleEvent } from "./inventory-repository";
import { getPublicLocations } from "./locations";
import { expireEndedPromotionsIfDue } from "./promotions-expiry";
import { isLikelyBot } from "./request-meta";

/** Sold cars keep their page this long, then redirect to their category (PRD §7.4.3, SET-11). */
export const SOLD_PAGE_DAYS = 90;

/**
 * Server functions: the only way routes read inventory. They run on the server
 * (SSR and RPC), so swapping the repository for a database needs no route changes.
 */

export const getHomeData = createServerFn({ method: "GET" }).handler(
	async () => {
		await expireEndedPromotionsIfDue();
		const [
			featured,
			recent,
			categoryCounts,
			total,
			makes,
			modelsByMake,
			categoryStats,
		] = await Promise.all([
			inventory.featured(),
			inventory.recent(8),
			inventory.categoryCounts(),
			inventory.count(),
			inventory.makes(),
			inventory.modelsByMake(),
			inventory.categoryStats(),
		]);
		return {
			featured,
			recent,
			categoryCounts,
			total,
			makes,
			modelsByMake,
			categoryStats,
		};
	},
);

export const getInventoryPage = createServerFn({ method: "GET" })
	.validator(inventorySearchSchema)
	.handler(async ({ data }) => {
		await expireEndedPromotionsIfDue();
		const [
			result,
			categoryCounts,
			total,
			makes,
			modelsByMake,
			bounds,
			locations,
		] = await Promise.all([
			inventory.list(data),
			inventory.categoryCounts(),
			inventory.count(),
			inventory.makes(),
			inventory.modelsByMake(),
			inventory.bounds(),
			getPublicLocations(),
		]);
		return {
			...result,
			categoryCounts,
			totalListed: total,
			makes,
			modelsByMake,
			bounds,
			locations,
		};
	});

/** Live "Show N cars" count while the visitor adjusts filters (no list payload). */
export const countInventory = createServerFn({ method: "GET" })
	.validator(inventorySearchSchema)
	.handler(async ({ data }) => inventory.countMatching(data));

/** One vehicle for the inventory side panel when it isn't in the loaded page. */
export const getVehicleSummary = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().min(1).max(160) }))
	.handler(async ({ data }) => {
		const vehicle = await inventory.bySlug(data.slug);
		return vehicle && vehicle.status !== "sold" ? vehicle : null;
	});

export const getVehicle = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().min(1).max(160) }))
	.handler(async ({ data }) => {
		const vehicle = await inventory.bySlug(data.slug);
		if (!vehicle) throw notFound();
		if (vehicle.status === "sold") {
			const soldMs = vehicle.soldAt ? Date.parse(vehicle.soldAt) : Number.NaN;
			const fresh = Date.now() - soldMs <= SOLD_PAGE_DAYS * 86_400_000;
			if (!fresh) {
				throw redirect({
					to: "/inventory",
					search: { category: vehicle.category },
					statusCode: 301,
				});
			}
		} else if (!isLikelyBot()) {
			void recordVehicleEvent(vehicle.id, "view");
		}
		const [similar, locations] = await Promise.all([
			inventory.similar(vehicle, 8),
			getPublicLocations(),
		]);
		return { vehicle, similar, isMultiLocation: locations.isMulti };
	});

export const getSearchOptions = createServerFn({ method: "GET" }).handler(
	async () => {
		const [makes, modelsByMake, total] = await Promise.all([
			inventory.makes(),
			inventory.modelsByMake(),
			inventory.count(),
		]);
		return { makes, modelsByMake, total };
	},
);

/** Cars with full 3:2 photos for the financing budget finder (it filters by budget on the client). */
export const getFinanceShowcase = createServerFn({ method: "GET" }).handler(
	async () => {
		const { items } = await inventory.list({ sort: "price_asc", page: 100 });
		return items.filter((v) => v.photos[0] && PHOTO_RATIO_OK(v.photos[0]));
	},
);

/** Cars a trade-in customer can pick as their next car (any listed car with a photo, newest first). */
export const getTradeTargets = createServerFn({ method: "GET" }).handler(
	async () => {
		const { items } = await inventory.list({ sort: "newest", page: 100 });
		return items.filter(
			(v) =>
				(v.photos.length > 0 || Boolean(v.coverImageUrl)) &&
				v.status !== "sold",
		);
	},
);
