import { site } from "#/lib/site";

/**
 * Dealership locations (PRD FX-02). Shared by server and browser: no secrets here.
 * While there is only one public location, the site looks exactly as before; the
 * location filter, badges and /locations pages appear once a second lot is public.
 */

export type LocationHours = readonly (readonly [number, number] | null)[];

export interface DealerLocation {
	id: string;
	slug: string;
	code: string;
	name: string;
	legalName: string;
	isPrimary: boolean;
	isActive: boolean;
	isPublic: boolean;
	phone: string;
	tel: string;
	sms: string;
	email: string;
	street: string;
	suite: string;
	city: string;
	region: string;
	postalCode: string;
	country: string;
	lat: number | null;
	lng: number | null;
	mapsPlaceId: string;
	timeZone: string;
	hours: LocationHours;
	dealerLicence: string;
	docFeeMax: string;
	seoTitle: string;
	seoDescription: string;
	aboutCopy: string;
	sortOrder: number;
}

/** What a vehicle carries about its lot (enough for badges, call/text and maps). */
export type VehicleLocation = Pick<
	DealerLocation,
	| "id"
	| "slug"
	| "code"
	| "name"
	| "phone"
	| "tel"
	| "sms"
	| "email"
	| "street"
	| "suite"
	| "city"
	| "region"
	| "postalCode"
	| "country"
	| "lat"
	| "lng"
	| "mapsPlaceId"
	| "timeZone"
	| "hours"
	| "isPrimary"
>;

export interface PublicLocations {
	locations: DealerLocation[];
	primary: DealerLocation;
	/** True when 2+ locations are public: turns on location filters, badges and pages. */
	isMulti: boolean;
}

/** Split "318 SE Everett Mall Way, Suite 101" into street + suite. */
function splitSuite(street: string): { street: string; suite: string } {
	const m = street.match(/^(.*?),\s*((?:suite|ste|unit|#)\s*.+)$/i);
	return m ? { street: m[1], suite: m[2] } : { street, suite: "" };
}

/** The primary lot from src/lib/site.ts: used offline and if the database is unreachable. */
export const FALLBACK_LOCATION: DealerLocation = {
	id: "00000000-0000-0000-0000-000000000000",
	slug: "everett-wa",
	code: "EVR",
	name: site.name,
	legalName: site.legalName,
	isPrimary: true,
	isActive: true,
	isPublic: true,
	phone: site.phone ?? "",
	tel: site.tel ?? "",
	sms: site.sms ?? "",
	email: site.email,
	...splitSuite(site.address.street),
	city: site.address.city,
	region: site.address.region,
	postalCode: site.address.postalCode,
	country: site.address.country,
	lat: site.geo.lat,
	lng: site.geo.lng,
	mapsPlaceId: site.mapsPlaceId,
	timeZone: site.timeZone,
	hours: site.hours,
	dealerLicence: site.dealerLicence,
	docFeeMax: site.docFeeMax,
	seoTitle: "",
	seoDescription: "",
	aboutCopy: "",
	sortOrder: 0,
};

export const FALLBACK_PUBLIC_LOCATIONS: PublicLocations = {
	locations: [FALLBACK_LOCATION],
	primary: FALLBACK_LOCATION,
	isMulti: false,
};

type AddressParts = Pick<
	DealerLocation,
	"street" | "suite" | "city" | "region" | "postalCode"
>;

export function locationStreetLine(loc: AddressParts): string {
	return [loc.street, loc.suite].filter(Boolean).join(", ");
}

/** "318 SE Everett Mall Way, Suite 101, Everett, WA 98208" */
export function locationFullAddress(loc: AddressParts): string {
	const cityLine = [
		loc.city,
		[loc.region, loc.postalCode].filter(Boolean).join(" "),
	]
		.filter(Boolean)
		.join(", ");
	return [locationStreetLine(loc), cityLine].filter(Boolean).join(", ");
}

/** "Everett, WA" */
export function locationCityLabel(
	loc: Pick<DealerLocation, "city" | "region">,
) {
	return [loc.city, loc.region].filter(Boolean).join(", ");
}

export function toVehicleLocation(loc: DealerLocation): VehicleLocation {
	return {
		id: loc.id,
		slug: loc.slug,
		code: loc.code,
		name: loc.name,
		phone: loc.phone,
		tel: loc.tel,
		sms: loc.sms,
		email: loc.email,
		street: loc.street,
		suite: loc.suite,
		city: loc.city,
		region: loc.region,
		postalCode: loc.postalCode,
		country: loc.country,
		lat: loc.lat,
		lng: loc.lng,
		mapsPlaceId: loc.mapsPlaceId,
		timeZone: loc.timeZone,
		hours: loc.hours,
		isPrimary: loc.isPrimary,
	};
}

/** Phone/text numbers for a vehicle's lot, falling back to the main business numbers. */
export function contactNumbers(
	loc?: Pick<VehicleLocation, "phone" | "tel" | "sms"> | null,
): {
	phone: string | null;
	tel: string | null;
	sms: string | null;
} {
	return {
		phone: loc?.phone || site.phone || null,
		tel: loc?.tel || site.tel || null,
		sms: loc?.sms || site.sms || null,
	};
}

/** Normalise a value read from the hours JSON column (bad entries become "closed"). */
export function normaliseHours(raw: unknown): LocationHours {
	if (!Array.isArray(raw) || raw.length !== 7) return site.hours;
	return raw.map((d) => {
		if (!Array.isArray(d) || d.length !== 2) return null;
		const [open, close] = d.map(Number);
		if (!Number.isFinite(open) || !Number.isFinite(close)) return null;
		if (open < 0 || close > 24 || open >= close) return null;
		return [open, close] as const;
	});
}

/** URL-safe slug for a new location ("Auto Royal Bellevue" -> "auto-royal-bellevue"). */
export function locationSlug(input: string): string {
	return input
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60);
}
