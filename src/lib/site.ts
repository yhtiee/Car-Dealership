/**
 * Business details for Auto Royal LLC.
 * In Phase 1 these move to the admin "Site settings" table (PRD §8.7).
 */
export const site = {
	name: "Auto Royal LLC",
	legalName: "Auto Royal LLC",
	ownerName: "Ismail",
	slogan: "Drive Royal. Drive with Confidence.",
	tagline:
		"Discover quality pre-owned cars, SUVs and trucks at competitive prices. Exceptional service. Exceptional value.",
	url: "https://autoroyalautosales.com",
	phone: "(425) 366-4623" as string | null,
	tel: "+14253664623" as string | null,
	sms: "+14253664623" as string | null,
	email: "contact@autoroyalautosales.com",
	address: {
		street: "318 SE Everett Mall Way, Suite 101",
		city: "Everett",
		region: "WA",
		postalCode: "98208",
		country: "US",
	},
	geo: { lat: 47.9096, lng: -122.2268 },
	dealerLicence: "17836",
	docFeeMax: "[XXX]",
	timeZone: "America/Los_Angeles",
	/** 0 = Sunday. [open, close] in 24h local time, null = closed. */
	hours: [
		null,
		[10, 16],
		[10, 16],
		[10, 16],
		[10, 16],
		[10, 16],
		[10, 16],
	] as const,
	social: {
		facebook: "#",
		instagram: "#",
		tiktok: "#",
		youtube: "#",
	},
	/**
	 * Google Business Profile place ID (Google's "Place ID Finder"). When set, the map shows
	 * the dealership's card (rating, hours) and directions go to the exact listing.
	 */
	mapsPlaceId: "" as string,
	mapsDirections:
		"https://www.google.com/maps/dir/?api=1&destination=318%20SE%20Everett%20Mall%20Way%2C%20Suite%20101%2C%20Everett%2C%20WA%2098208",
	/** Feature switches (PRD FIN-05/06, §11). */
	features: {
		/** Restrict site to the homepage only for client demos (redirects other routes to / and disables page links). */
		homeDemoOnly: false,
		financingApplication: false,
	},
} as const;

export const primaryNav = [
	{ to: "/inventory", label: "Inventory" },
	{ to: "/financing", label: "Financing" },
	{ to: "/sell-your-car", label: "Sell your car" },
	{ to: "/trade-in", label: "Trade in" },
	{ to: "/blog", label: "Blog" },
	{ to: "/about", label: "About" },
	{ to: "/contact", label: "Contact" },
] as const;

export const legalNav = [
	{ to: "/privacy-policy", label: "Privacy Policy" },
	{ to: "/terms", label: "Terms of Use" },
	{ to: "/disclosures", label: "Disclosures" },
	{ to: "/accessibility", label: "Accessibility" },
] as const;

export const fullAddress = `${site.address.street}, ${site.address.city}, ${site.address.region} ${site.address.postalCode}`;

/**
 * Determines which routes are active when `site.features.homeDemoOnly` is enabled.
 * Always permits Home (/), User Inventory (/inventory), Individual Vehicle Listings (/vehicle/*),
 * Sell your car, Trade-in, Blog,
 * and Admin (/admin/*), while keeping secondary informational pages gated until ready.
 */
export function isPublicRouteEnabled(pathname: string): boolean {
	if (!site.features.homeDemoOnly) return true;
	return (
		pathname === "/" ||
		pathname === "/inventory" ||
		pathname.startsWith("/inventory/") ||
		pathname.startsWith("/vehicle/") ||
		pathname === "/sell-your-car" ||
		pathname === "/trade-in" ||
		pathname === "/blog" ||
		pathname.startsWith("/blog/") ||
		pathname === "/admin" ||
		pathname.startsWith("/admin/")
	);
}
