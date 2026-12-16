import type { ResolvedVehicleHistoryReport } from "#/lib/history-report";
import type { PhotoKey } from "#/lib/images";
import type { VehicleLocation } from "#/lib/locations";

/** PRD §10.1 vehicle data model (public-facing subset). */
export type VehicleStatus =
	| "available"
	| "coming_soon"
	| "reserved"
	| "pending"
	| "sold";
export type Category =
	| "luxury"
	| "classic"
	| "premium"
	| "economy"
	| "suv"
	| "truck";
export type BodyStyle =
	| "Sedan"
	| "Coupe"
	| "Convertible"
	| "Hatchback"
	| "Wagon"
	| "SUV"
	| "Pickup";
export type Drivetrain = "AWD" | "4WD" | "RWD" | "FWD";
export type FuelType = "Gasoline" | "Electric" | "Hybrid" | "Diesel";
export type Gearbox = "Automatic" | "Manual";
export type TitleStatus =
	| "Clean"
	| "Rebuilt"
	| "Salvage"
	| "Buyback"
	| "Flood"
	| "Theft Recovery"
	| "Other";

/** Title statuses in the order the admin offers them, with customer-facing labels. */
export const TITLE_STATUS_LABELS: Record<TitleStatus, string> = {
	Clean: "Clean",
	Rebuilt: "Rebuilt",
	Salvage: "Salvage",
	Buyback: "Lemon / Manufacturer Buyback",
	Flood: "Flood",
	"Theft Recovery": "Theft Recovery",
	Other: "Other branded title",
};
export const TITLE_STATUSES = Object.keys(TITLE_STATUS_LABELS) as TitleStatus[];

/** FTC Buyers Guide warranty box (16 CFR 455) plus the optional service-contract note. */
export type WarrantyType =
	| "as_is"
	| "implied_only"
	| "dealer_limited"
	| "manufacturer"
	| "service_contract";

export const WARRANTY_LABELS: Record<WarrantyType, string> = {
	as_is: "As is – no dealer warranty",
	implied_only: "Implied warranties only",
	dealer_limited: "Dealer warranty (full or limited)",
	manufacturer: "Remaining manufacturer warranty",
	service_contract: "Service contract available",
};
export const WARRANTY_TYPES = Object.keys(WARRANTY_LABELS) as WarrantyType[];

export interface VehicleGalleryPhoto {
	id: string;
	photoKey?: PhotoKey;
	url?: string;
	name?: string;
}

export interface VehicleVideoItem {
	id: string;
	url?: string;
	externalUrl?: string;
	name?: string;
	mimeType?: string;
}

export interface Vehicle {
	id: number;
	stock: string;
	vin: string;
	slug: string;
	year: number;
	make: string;
	model: string;
	trim: string;
	/** "2018 Porsche 911" */
	title: string;
	/** "2018 Porsche 911 GT3" */
	fullTitle: string;
	/** When the car was sold (sold vehicles keep their page for a while, PRD §7.4.3). */
	soldAt?: string | null;
	price: number;
	mileage: number;
	body: BodyStyle;
	/** Merchandising category (Luxury, Classic, …). SUV/Truck are also derived from body style. */
	category: Category;
	drivetrain: Drivetrain;
	transmission: string;
	gearbox: Gearbox;
	fuel: FuelType;
	engine: string;
	economy: string;
	exteriorColor: string;
	interiorColor: string;
	titleStatus: TitleStatus;
	status: VehicleStatus;
	/** 1-based order on the homepage line-up, null when not featured. */
	featuredOrder: number | null;
	listedAt: string;
	highlights: string[];
	/** First photo is the cover. Empty = "Photos coming soon". */
	photos: PhotoKey[];
	/** Direct CDN cover URL when uploaded via Supabase Storage. */
	coverImageUrl?: string;
	/** Ordered photo gallery combining uploaded Supabase CDN photos and seed photo keys. */
	gallery?: VehicleGalleryPhoto[];
	/** Walkaround videos (uploaded Supabase Storage videos or external YouTube/Vimeo links). */
	videos?: VehicleVideoItem[];
	/** Optional prior price for "Was $X" display. */
	previousPrice?: number | null;
	/** True when selling price is hidden behind "Call for Price". */
	callForPrice?: boolean;
	/** Whether to display monthly payment estimate on public cards & vehicle page. */
	showPaymentEstimate?: boolean;
	/** Admin-authored vehicle description shown in the Overview section. */
	description?: string;
	/** Relevant disclosure tags (e.g. "Rebuilt Title", "Prior Minor Accident"). */
	disclosures?: string[];
	/** Optional custom disclosure note authored by the dealership. */
	customDisclosure?: string;
	/** Resolved authorized vehicle history report (CARFAX, AutoCheck, approved provider, or NHTSA fallback). */
	historyReport?: ResolvedVehicleHistoryReport;
	/** Dealership lot where this vehicle is stocked (PRD FX-02). */
	locationId?: string;
	location?: VehicleLocation;
	features: Record<string, string[]>;
	/** Warranty as stated on this vehicle's FTC Buyers Guide. */
	warrantyType?: WarrantyType;
	/** e.g. "30 days / 1,000 miles, powertrain" */
	warrantyDetails?: string;
	/** Link to the vehicle's FTC Buyers Guide (PDF). */
	buyersGuideUrl?: string;
	/** Promotional offer, live from promoStartsAt (or now) until promoExpiresAt. */
	promoLabel?: string;
	promoConditions?: string;
	promoExpiresAt?: string | null;
	promoType?: PromoType;
	/** Dollars off (amount) or whole percent off (percent). */
	promoAmount?: number | null;
	promoStartsAt?: string | null;
	/** Shown in the homepage Featured row while the promotion is live. */
	promoFeatured?: boolean;
	/**
	 * Set on public reads while a discount is live: the regular (stored) price.
	 * `price` is then the promotional price and `previousPrice` equals this.
	 */
	regularPrice?: number;
}

export type PromoType = "amount" | "percent" | "other";
export const PROMO_TYPES: PromoType[] = ["amount", "percent", "other"];
/** Largest percentage discount the admin form accepts. */
export const PROMO_MAX_PERCENT = 90;

type PromoFields = Pick<
	Vehicle,
	| "promoLabel"
	| "promoConditions"
	| "promoExpiresAt"
	| "promoType"
	| "promoAmount"
	| "promoStartsAt"
> &
	Partial<Pick<Vehicle, "price" | "callForPrice" | "regularPrice">>;

export interface ActivePromo {
	label: string;
	conditions: string;
	expiresAt: Date;
	type: PromoType;
	amount: number;
	/** Dollars off the regular price (0 for text-only offers or Call for Price). */
	discount: number;
}

/** Dollars off `regular` for a promotion of this type and amount (never more than the price). */
export function promoDiscount(
	type: PromoType | undefined,
	amount: number | null | undefined,
	regular: number,
): number {
	const n = Math.max(0, Math.round(amount ?? 0));
	if (!n || regular <= 0) return 0;
	if (type === "amount") return Math.min(n, regular);
	if (type === "percent")
		return Math.round((regular * Math.min(n, PROMO_MAX_PERCENT)) / 100);
	return 0;
}

/** Headline shown on the listing: the admin's own, or "Save $500" / "10% off". */
export function promoHeadline(
	label: string | undefined,
	type: PromoType | undefined,
	amount: number | null | undefined,
): string {
	const own = label?.trim();
	if (own) return own;
	const n = Math.round(amount ?? 0);
	if (n > 0 && type === "amount") return `Save $${n.toLocaleString("en-US")}`;
	if (n > 0 && type === "percent") return `${n}% off`;
	return "";
}

export type PromoStatus = "none" | "scheduled" | "live" | "ended";

/** Where a promotion is in its life, for the admin UI. */
export function promoStatus(
	v: PromoFields,
	now: Date = new Date(),
): PromoStatus {
	const headline = promoHeadline(v.promoLabel, v.promoType, v.promoAmount);
	if (!headline || !v.promoExpiresAt) return "none";
	const ends = new Date(v.promoExpiresAt);
	if (Number.isNaN(ends.getTime()) || ends <= now) return "ended";
	if (v.promoStartsAt) {
		const starts = new Date(v.promoStartsAt);
		if (!Number.isNaN(starts.getTime()) && starts > now) return "scheduled";
	}
	return "live";
}

/** A promotion is live with a headline, a start date that has passed and an expiry date that hasn't. */
export function activePromo(
	v: PromoFields,
	now: Date = new Date(),
): ActivePromo | null {
	if (promoStatus(v, now) !== "live") return null;
	const type = v.promoType ?? "other";
	const amount = Math.max(0, Math.round(v.promoAmount ?? 0));
	const regular = v.regularPrice ?? v.price ?? 0;
	return {
		label: promoHeadline(v.promoLabel, type, amount),
		conditions: v.promoConditions?.trim() ?? "",
		expiresAt: new Date(v.promoExpiresAt as string),
		type,
		amount,
		discount: v.callForPrice ? 0 : promoDiscount(type, amount, regular),
	};
}

/** Promotion end date for badges, e.g. "Dec 24" (dealership time zone). */
export function promoEnds(d: Date): string {
	return d.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		timeZone: "America/Los_Angeles",
	});
}

/**
 * Public view of a vehicle: while a discount is live, `price` becomes the promotional
 * price and `previousPrice` the regular price (so every "Was / Save" display, payment
 * estimate, price filter, sort and feed uses the promotional price). Otherwise unchanged.
 */
export function withActivePromo(v: Vehicle, now: Date = new Date()): Vehicle {
	if (v.regularPrice !== undefined) return v; // already applied
	const promo = activePromo(v, now);
	if (!promo || promo.discount <= 0) return v;
	return {
		...v,
		regularPrice: v.price,
		previousPrice: v.price,
		price: Math.max(0, v.price - promo.discount),
	};
}

export const BODY_STYLES: BodyStyle[] = [
	"Sedan",
	"Coupe",
	"Convertible",
	"Hatchback",
	"Wagon",
	"SUV",
	"Pickup",
];
export const DRIVETRAINS: Drivetrain[] = ["AWD", "4WD", "RWD", "FWD"];

export const CATEGORY_META: Record<
	Category,
	{ label: string; blurb: string; photo: PhotoKey }
> = {
	luxury: { label: "Luxury", blurb: "Range Rover, Lexus, Audi", photo: "rrs" },
	classic: { label: "Classic", blurb: "Mustang, 911, 190 SL", photo: "belair" },
	premium: {
		label: "Premium",
		blurb: "Lexus, Acura, Tesla",
		photo: "modely",
	},
	economy: {
		label: "Economy",
		blurb: "Civic, Corolla, Camry",
		photo: "corolla",
	},
	suv: { label: "SUVs", blurb: "RAV4, CR-V, Expedition", photo: "rav4" },
	truck: { label: "Trucks", blurb: "F-150, Silverado, Tacoma", photo: "f150" },
};
export const CATEGORIES = Object.keys(CATEGORY_META) as Category[];

/** Categories retained in the backend/schema but hidden from the public website until stocked. */
export const HIDDEN_CATEGORIES: readonly Category[] = ["luxury", "classic"];
export const PUBLIC_CATEGORIES: Category[] = CATEGORIES.filter(
	(c) => !HIDDEN_CATEGORIES.includes(c),
);
export const isPublicCategory = (c: Category): boolean =>
	!HIDDEN_CATEGORIES.includes(c);

export const bodyLabel = (b: BodyStyle) => (b === "Pickup" ? "Truck" : b);
