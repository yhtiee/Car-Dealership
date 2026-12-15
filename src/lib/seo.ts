import { googleMapsPlaceUrl } from "./maps";
import { site } from "./site";

/**
 * Per-route <head> helper (PRD §14: unique titles, meta descriptions, canonical,
 * Open Graph + Twitter cards for social sharing previews).
 */
export function seo({
	title,
	description,
	path = "/",
	image,
	imageAlt,
	type = "website",
	noindex = false,
}: {
	title: string;
	description: string;
	path?: string;
	image?: string;
	imageAlt?: string;
	type?: "website" | "article" | "product";
	noindex?: boolean;
}) {
	const fullTitle = title.includes(site.name)
		? title
		: `${title} | ${site.name}`;
	const url = `${site.url}${path}`;
	const meta = [
		{ title: fullTitle },
		{ name: "description", content: description },
		{ property: "og:type", content: type },
		{ property: "og:site_name", content: site.name },
		{ property: "og:title", content: fullTitle },
		{ property: "og:description", content: description },
		{ property: "og:url", content: url },
		{
			name: "twitter:card",
			content: image ? "summary_large_image" : "summary",
		},
		{ name: "twitter:title", content: fullTitle },
		{ name: "twitter:description", content: description },
		...(image
			? [
					{ property: "og:image", content: image },
					{ property: "og:image:width", content: "1200" },
					{ property: "og:image:height", content: "630" },
					{ property: "og:image:type", content: "image/jpeg" },
					{ name: "twitter:image", content: image },
					...(imageAlt
						? [
								{ property: "og:image:alt", content: imageAlt },
								{ name: "twitter:image:alt", content: imageAlt },
							]
						: []),
				]
			: []),
		...(noindex ? [{ name: "robots", content: "noindex" }] : []),
	];
	return { meta, links: [{ rel: "canonical", href: url }] };
}

export function jsonLd(data: Record<string, unknown>) {
	return { type: "application/ld+json", children: JSON.stringify(data) };
}

/** Local SEO: Everett, Snohomish County and nearby cities we serve. */
export const SERVICE_AREAS = [
	"Everett",
	"Mill Creek",
	"Mukilteo",
	"Lynnwood",
	"Marysville",
	"Lake Stevens",
	"Snohomish",
	"Bothell",
	"Edmonds",
	"Snohomish County",
] as const;

/** schema.org AutoDealer (PRD SEO-02), included on the home and contact pages. */
export function dealerJsonLd() {
	return jsonLd({
		"@context": "https://schema.org",
		"@type": "AutoDealer",
		name: site.name,
		legalName: site.legalName,
		url: site.url,
		...(site.tel ? { telephone: site.tel } : {}),
		email: site.email,
		address: {
			"@type": "PostalAddress",
			streetAddress: site.address.street,
			addressLocality: site.address.city,
			addressRegion: site.address.region,
			postalCode: site.address.postalCode,
			addressCountry: site.address.country,
		},
		hasMap: googleMapsPlaceUrl(),
		geo: {
			"@type": "GeoCoordinates",
			latitude: site.geo.lat,
			longitude: site.geo.lng,
		},
		openingHoursSpecification: site.hours.flatMap((h, day) =>
			h
				? [
						{
							"@type": "OpeningHoursSpecification",
							dayOfWeek: [
								"Sunday",
								"Monday",
								"Tuesday",
								"Wednesday",
								"Thursday",
								"Friday",
								"Saturday",
							][day],
							opens: `${String(h[0]).padStart(2, "0")}:00`,
							closes: `${String(h[1]).padStart(2, "0")}:00`,
						},
					]
				: [],
		),
		areaServed: SERVICE_AREAS.map((name) => ({
			"@type": name.endsWith("County") ? "AdministrativeArea" : "City",
			name: `${name}, WA`,
		})),
		identifier: {
			"@type": "PropertyValue",
			propertyID: "Washington Dealer License",
			value: site.dealerLicence,
		},
		founder: {
			"@type": "Person",
			name: site.ownerName,
			jobTitle: site.ownerTitle,
			image: `${site.url}/profile.jpeg`,
		},
		image: `${site.url}/og/home.jpg`,
		priceRange: "$$",
		sameAs: [...Object.values(site.social), site.googleBusinessUrl].filter(
			(u) => /^https?:\/\//.test(u),
		),
	});
}
