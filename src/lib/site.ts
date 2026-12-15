/**
 * Business details for Auto Royal LLC.
 * In Phase 1 these move to the admin "Site settings" table (PRD §8.7).
 */
export const site = {
	name: "Auto Royal Auto Sales",
	legalName: "Auto Royal LLC",
	ownerName: "Ismail B. Kalejaiye",
	ownerTitle: "Founder and Owner",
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
	docFeeMax: "200",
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
	/** Social profiles. Leave a value empty to hide its icon. */
	social: {
		facebook: "",
		instagram: "",
		tiktok: "",
		youtube: "",
	},
	/** Google Business Profile URL (shown as "Reviews on Google" once set). */
	googleBusinessUrl: "" as string,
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
		/** Show the homepage reviews section. Keep off until genuine Google reviews are connected. */
		googleReviews: false,
	},
} as const;

/**
 * Required customer disclosures, worded exactly as approved by the dealership.
 * One source of truth: every page renders these strings, never its own paraphrase.
 */
export const disclosures = {
	pricing:
		"Advertised vehicle prices exclude applicable sales tax, title, registration and licensing fees. A negotiable documentary service fee of up to $200 may be added to the sale price. This fee is not required by the State of Washington.",
	financing:
		"All financing is subject to credit approval and lender requirements. Interest rates, annual percentage rates (APR), down payments, loan terms and monthly payments vary depending on the applicant’s creditworthiness, vehicle eligibility and lender requirements. Financing approval is not guaranteed.",
	paymentEstimate:
		"Estimated monthly payments are provided for illustrative purposes only and do not constitute an offer or guarantee of financing. Actual payments may vary based on the purchase price, down payment, APR, loan term, taxes and applicable fees.",
	vehicleInfo:
		"Vehicle specifications, equipment and history information may be obtained from third-party sources and are subject to verification. Vehicle history reports may not reflect every accident, repair or prior condition. Customers are encouraged to inspect vehicles and verify information before purchase. Warranty coverage, if any, will be identified in the applicable FTC Buyers Guide and written purchase documents. Nothing in this disclosure limits rights provided under applicable law.",
	preliminaryOffer:
		"All preliminary offers are subject to physical inspection, ownership verification, title verification and applicable loan payoff confirmation.",
} as const;

export type DisclosureKind = keyof typeof disclosures;

export const primaryNav = [
	{ to: "/inventory", label: "Inventory" },
	{ to: "/financing", label: "Financing" },
	{ to: "/sell-your-car", label: "Sell your car" },
	{ to: "/trade-in", label: "Trade in" },
	{ to: "/blog", label: "Blog" },
	{ to: "/about", label: "About" },
	{ to: "/contact", label: "Contact" },
] as const;

/** "Last updated" date shown on the legal pages. Change it whenever their wording changes. */
export const LEGAL_UPDATED = "December 15, 2026";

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
