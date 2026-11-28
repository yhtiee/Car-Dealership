/**
 * Business details for Auto Royal LLC.
 * In Phase 1 these move to the admin "Site settings" table (PRD §8.7).
 */
export const site = {
	name: "Auto Royal LLC",
	legalName: "Auto Royal LLC",
	slogan: "Drive Royal. Drive with Confidence.",
	tagline:
		"Drive Royal. Drive with Confidence. Quality pre-owned classic cars, high-end luxury vehicles, premium and everyday cars, SUVs and trucks in Everett, WA.",
	url: "https://car-dealership-rho.vercel.app",
	phone: null as string | null,
	tel: null as string | null,
	sms: null as string | null,
	email: "hello@dealership.example",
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
	hours: [null, [9, 19], [9, 19], [9, 19], [9, 19], [9, 19], [9, 18]] as const,
	social: {
		facebook: "#",
		instagram: "#",
		tiktok: "#",
		youtube: "#",
	},
	mapsDirections:
		"https://www.google.com/maps/dir/?api=1&destination=318%20SE%20Everett%20Mall%20Way%2C%20Suite%20101%2C%20Everett%2C%20WA%2098208",
	/** Feature switches (PRD FIN-05/06, §11). */
	features: {
		/** Restrict site to the homepage only for client demos (redirects other routes to / and disables page links). */
		homeDemoOnly: true,
		financingApplication: false,
		historyReportProvider: null as null | "carfax" | "autocheck",
	},
} as const;

export const primaryNav = [
	{ to: "/inventory", label: "Inventory" },
	{ to: "/financing", label: "Financing" },
	{ to: "/sell-your-car", label: "Sell your car" },
	{ to: "/trade-in", label: "Trade in" },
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
