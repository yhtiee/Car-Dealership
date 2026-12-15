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
	/** Promotional offer, shown only until promoExpiresAt. */
	promoLabel?: string;
	promoConditions?: string;
	promoExpiresAt?: string | null;
}

/** A promotion is live only with a label and an expiry date still in the future. */
export function activePromo(
	v: Pick<Vehicle, "promoLabel" | "promoConditions" | "promoExpiresAt">,
	now: Date = new Date(),
): { label: string; conditions: string; expiresAt: Date } | null {
	const label = v.promoLabel?.trim();
	if (!label || !v.promoExpiresAt) return null;
	const expiresAt = new Date(v.promoExpiresAt);
	if (Number.isNaN(expiresAt.getTime()) || expiresAt <= now) return null;
	return { label, conditions: v.promoConditions?.trim() ?? "", expiresAt };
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
