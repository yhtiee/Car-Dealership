import { escapeCsvCell } from "#/lib/admin/export";
import type { VehicleLocation } from "#/lib/locations";
import type { Vehicle } from "#/types/vehicle";

/**
 * Automatic inventory feed generator & pre-flight validator (PRD FX-05, SEO-10).
 * Prioritizes free/easy channels (Google Free Vehicle Listings, CarGurus Free, Public CSV/JSON)
 * while keeping paid/partner channels listed and ready.
 */

export const MARKETPLACE_CHANNELS = [
	"google_vehicle_listings",
	"cargurus_free",
	"public_csv",
	"public_json",
	"meta_catalog",
	"cars_com",
	"autotrader",
	"edmunds",
	"truecar",
] as const;
export type MarketplaceChannel = (typeof MARKETPLACE_CHANNELS)[number];

export type FeedFormat = "tsv" | "csv" | "json";

export interface MarketplaceChannelMeta {
	id: MarketplaceChannel;
	name: string;
	tier: "free" | "paid";
	defaultFormat: FeedFormat;
	defaultSlug: string;
	description: string;
}

export const CHANNEL_CATALOG: readonly MarketplaceChannelMeta[] = [
	{
		id: "google_vehicle_listings",
		name: "Google Free Vehicle Listings (Merchant Center)",
		tier: "free",
		defaultFormat: "tsv",
		defaultSlug: "google-vehicles",
		description:
			"Free organic vehicle listings on Google Search & Maps via Google Merchant Center. Same feed powers paid Vehicle Ads later.",
	},
	{
		id: "cargurus_free",
		name: "CarGurus Free Dealer Listing",
		tier: "free",
		defaultFormat: "csv",
		defaultSlug: "cargurus",
		description:
			"Standard automotive CSV inventory feed compatible with CarGurus free dealer listings (paid tiers optional).",
	},
	{
		id: "public_csv",
		name: "Public CSV Inventory Feed",
		tier: "free",
		defaultFormat: "csv",
		defaultSlug: "inventory-csv",
		description:
			"Clean CSV feed URL for regional portals, marketing agencies, or spreadsheet sync.",
	},
	{
		id: "public_json",
		name: "Public JSON Inventory Feed",
		tier: "free",
		defaultFormat: "json",
		defaultSlug: "inventory-json",
		description:
			"Structured JSON feed URL for custom integrations, widgets, or partner apps.",
	},
	{
		id: "meta_catalog",
		name: "Meta / Facebook Automotive Catalog",
		tier: "paid",
		defaultFormat: "csv",
		defaultSlug: "meta-automotive",
		description:
			"Paid Meta Automotive Inventory Ads catalog matching Pixel vehicle_id events (PRD AN-03).",
	},
	{
		id: "cars_com",
		name: "Cars.com",
		tier: "paid",
		defaultFormat: "csv",
		defaultSlug: "cars-com",
		description:
			"Paid marketplace syndication feed (dealer subscription required).",
	},
	{
		id: "autotrader",
		name: "Autotrader",
		tier: "paid",
		defaultFormat: "csv",
		defaultSlug: "autotrader",
		description:
			"Paid marketplace syndication feed (Cox Automotive / dealer account).",
	},
	{
		id: "edmunds",
		name: "Edmunds",
		tier: "paid",
		defaultFormat: "csv",
		defaultSlug: "edmunds",
		description: "Paid dealer inventory syndication feed.",
	},
	{
		id: "truecar",
		name: "TrueCar",
		tier: "paid",
		defaultFormat: "csv",
		defaultSlug: "truecar",
		description: "Paid certified dealer inventory feed.",
	},
] as const;

export interface FeedRules {
	locationIds?: string[];
	includeStatuses?: string[];
	excludeCallForPrice?: boolean;
	minPhotos?: number;
	requireVin?: boolean;
	utmSource?: string;
	utmMedium?: string;
	utmCampaign?: string;
	dealerChannelId?: string;
}

export interface FeedValidationIssue {
	vehicleId: number;
	stock: string;
	title: string;
	field: string;
	severity: "error" | "warning";
	message: string;
}

export interface FeedVehicleCandidate {
	vehicle: Vehicle;
	photoUrls: string[];
	location: VehicleLocation;
	override?: {
		excluded: boolean;
		customPrice: number | null;
		customTitle: string;
	};
}

function withUtm(
	baseUrl: string,
	slug: string,
	rules: FeedRules,
	fallbackSource: string,
): string {
	const url = new URL(`${baseUrl.replace(/\/$/, "")}/vehicle/${slug}`);
	url.searchParams.set("utm_source", rules.utmSource || fallbackSource);
	url.searchParams.set("utm_medium", rules.utmMedium || "inventory_feed");
	if (rules.utmCampaign)
		url.searchParams.set("utm_campaign", rules.utmCampaign);
	return url.toString();
}

function escapeTsvCell(value: unknown): string {
	return String(value ?? "").replace(/[\t\r\n]+/g, " ");
}

export function generateMarketplaceFeed({
	channel,
	format,
	candidates,
	rules,
	baseUrl,
}: {
	channel: MarketplaceChannel;
	format: FeedFormat;
	candidates: FeedVehicleCandidate[];
	rules: FeedRules;
	baseUrl: string;
}): {
	content: string;
	contentType: string;
	exportedCount: number;
	skippedCount: number;
	issues: FeedValidationIssue[];
} {
	const allowedStatuses = new Set(
		rules.includeStatuses && rules.includeStatuses.length > 0
			? rules.includeStatuses
			: ["available"],
	);
	const requireVin = rules.requireVin ?? channel === "google_vehicle_listings";
	const minPhotos = rules.minPhotos ?? 1;
	const excludeCallForPrice = rules.excludeCallForPrice ?? true;

	const issues: FeedValidationIssue[] = [];
	const rows: Record<string, string | number>[] = [];
	let skippedCount = 0;

	for (const c of candidates) {
		const v = c.vehicle;
		if (c.override?.excluded) {
			skippedCount++;
			continue;
		}
		if (!allowedStatuses.has(v.status)) {
			skippedCount++;
			continue;
		}
		if (
			rules.locationIds &&
			rules.locationIds.length > 0 &&
			!rules.locationIds.includes(c.location.id)
		) {
			skippedCount++;
			continue;
		}

		const price = c.override?.customPrice ?? v.price;
		const title = c.override?.customTitle || v.fullTitle;
		let hasBlockingError = false;

		if (requireVin && (!v.vin || v.vin.length < 11)) {
			issues.push({
				vehicleId: v.id,
				stock: v.stock,
				title,
				field: "vin",
				severity: "error",
				message: "Missing valid VIN required by this channel.",
			});
			hasBlockingError = true;
		}
		if ((excludeCallForPrice && v.callForPrice) || price <= 0) {
			issues.push({
				vehicleId: v.id,
				stock: v.stock,
				title,
				field: "price",
				severity: "error",
				message: "Missing numeric price (Call for Price is excluded).",
			});
			hasBlockingError = true;
		}
		if (c.photoUrls.length < minPhotos) {
			issues.push({
				vehicleId: v.id,
				stock: v.stock,
				title,
				field: "photos",
				severity: "error",
				message: `Needs at least ${minPhotos} public photo(s); currently has ${c.photoUrls.length}.`,
			});
			hasBlockingError = true;
		}

		if (hasBlockingError) {
			skippedCount++;
			continue;
		}

		const listingUrl = withUtm(baseUrl, v.slug, rules, channel);
		const primaryImage = c.photoUrls[0] ?? "";
		const extraImages = c.photoUrls.slice(1, 11);

		if (channel === "google_vehicle_listings") {
			rows.push({
				id: v.vin || v.stock,
				vin: v.vin,
				store_code: c.location.code,
				title,
				description:
					v.description || `${title} available at ${c.location.name}.`,
				link: listingUrl,
				image_link: primaryImage,
				additional_image_link: extraImages.join(","),
				price: `${price} USD`,
				condition: "used",
				availability: v.status === "available" ? "in_stock" : "out_of_stock",
				mileage: `${v.mileage} miles`,
				make: v.make,
				model: v.model,
				trim: v.trim,
				year: v.year,
				color: v.exteriorColor,
				transmission: v.gearbox,
				drivetrain: v.drivetrain,
				fuel_type: v.fuel,
				body_style: v.body,
				vehicle_fulfillment: `in_store:${c.location.code}`,
			});
		} else if (channel === "meta_catalog") {
			rows.push({
				vehicle_id: String(v.id),
				vin: v.vin,
				title,
				description: v.description || `${title} at ${c.location.name}`,
				url: listingUrl,
				make: v.make,
				model: v.model,
				year: v.year,
				"mileage.value": v.mileage,
				"mileage.unit": "MI",
				"image[0].url": primaryImage,
				transmission: v.gearbox,
				body_style: v.body,
				drivetrain: v.drivetrain,
				fuel_type: v.fuel,
				exterior_color: v.exteriorColor,
				price: `${price} USD`,
				state_of_vehicle: "USED",
				availability: v.status === "available" ? "AVAILABLE" : "NOT_AVAILABLE",
				"address.addr1": c.location.street,
				"address.city": c.location.city,
				"address.region": c.location.region,
				"address.postal_code": c.location.postalCode,
				"address.country": c.location.country,
			});
		} else {
			// CarGurus Free, Public CSV/JSON, Cars.com, Autotrader, Edmunds, TrueCar
			rows.push({
				VIN: v.vin,
				StockNumber: v.stock,
				Year: v.year,
				Make: v.make,
				Model: v.model,
				Trim: v.trim,
				Title: title,
				Price: price,
				Mileage: v.mileage,
				Condition: "Used",
				Status: v.status,
				BodyStyle: v.body,
				Drivetrain: v.drivetrain,
				Transmission: v.transmission,
				FuelType: v.fuel,
				ExteriorColor: v.exteriorColor,
				InteriorColor: v.interiorColor,
				TitleStatus: v.titleStatus,
				Description: v.description || "",
				ListingURL: listingUrl,
				PhotoURLs: c.photoUrls.join("|"),
				LocationCode: c.location.code,
				DealerName: c.location.name,
				DealerCity: c.location.city,
				DealerState: c.location.region,
				DealerZip: c.location.postalCode,
				...(rules.dealerChannelId ? { DealerID: rules.dealerChannelId } : {}),
			});
		}
	}

	if (format === "json") {
		return {
			content: JSON.stringify(
				{
					channel,
					generatedAt: new Date().toISOString(),
					count: rows.length,
					vehicles: rows,
				},
				null,
				2,
			),
			contentType: "application/json; charset=utf-8",
			exportedCount: rows.length,
			skippedCount,
			issues,
		};
	}

	const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
	if (format === "tsv") {
		const lines =
			headers.length > 0
				? [
						headers.join("\t"),
						...rows.map((r) =>
							headers.map((h) => escapeTsvCell(r[h])).join("\t"),
						),
					]
				: [];
		return {
			content: `${lines.join("\n")}\n`,
			contentType: "text/tab-separated-values; charset=utf-8",
			exportedCount: rows.length,
			skippedCount,
			issues,
		};
	}

	const lines =
		headers.length > 0
			? [
					headers.map(escapeCsvCell).join(","),
					...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(",")),
				]
			: [];
	return {
		content: `${lines.join("\n")}\n`,
		contentType: "text/csv; charset=utf-8",
		exportedCount: rows.length,
		skippedCount,
		issues,
	};
}
