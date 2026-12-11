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
export type TitleStatus = "Clean" | "Rebuilt" | "Salvage" | "Buyback";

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
	luxury: { label: "Luxury", blurb: "Porsche, Range Rover, AMG", photo: "g63" },
	classic: { label: "Classic", blurb: "Mustang, 911, 190 SL", photo: "belair" },
	premium: { label: "Premium", blurb: "BMW M, Audi S, Tesla", photo: "m2" },
	economy: {
		label: "Economy",
		blurb: "Civic, Corolla, Camry",
		photo: "corolla",
	},
	suv: { label: "SUVs", blurb: "RAV4, CR-V, Expedition", photo: "rav4" },
	truck: { label: "Trucks", blurb: "F-150, Tacoma, Ram", photo: "raptor" },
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
