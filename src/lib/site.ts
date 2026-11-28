/**
 * Business details. Placeholders until the client supplies real data (PRD §17).
 * In Phase 1 these move to the admin "Site settings" table (PRD §8.7).
 */
export const site = {
	name: "DEALERSHIP",
	legalName: "[Dealership legal name]",
	tagline: "Luxury, classic and everyday cars in Everett, WA",
	url: "https://www.example.com",
	phone: "(425) 555-0100",
	tel: "+14255550100",
	sms: "+14255550100",
	email: "hello@dealership.example",
	address: {
		street: "1234 Placeholder Ave",
		city: "Everett",
		region: "WA",
		postalCode: "98201",
		country: "US",
	},
	geo: { lat: 47.979, lng: -122.2021 },
	dealerLicence: "[placeholder]",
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
		"https://www.google.com/maps/dir/?api=1&destination=Everett%2C%20WA%2098201",
	/** Feature switches (PRD FIN-05/06, §11). */
	features: {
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
