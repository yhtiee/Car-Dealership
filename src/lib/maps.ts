import { fullAddress, site } from "#/lib/site";

/**
 * Map + directions links (PRD HM-10, CT-02, 11.5). The map is Google's Embed API:
 * an iframe, no script, free for unlimited loads. The key is public by design and
 * must be restricted in Google Cloud to this site's domains and the Maps Embed API.
 */

export type DirectionsProvider = "google" | "apple" | "waze";

export const DIRECTIONS_LABELS: Record<DirectionsProvider, string> = {
	google: "Google Maps",
	apple: "Apple Maps",
	waze: "Waze",
};

export function directionsUrl(provider: DirectionsProvider): string {
	const dest = encodeURIComponent(fullAddress);
	const { lat, lng } = site.geo;
	switch (provider) {
		case "google":
			return site.mapsPlaceId
				? `https://www.google.com/maps/dir/?api=1&destination=${dest}&destination_place_id=${encodeURIComponent(site.mapsPlaceId)}`
				: `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
		case "apple":
			return `https://maps.apple.com/?daddr=${dest}&dirflg=d`;
		case "waze":
			return `https://waze.com/ul?ll=${lat}%2C${lng}&navigate=yes`;
	}
}

/** Apple devices list Apple Maps first; everyone else gets Google first. */
export function directionsOrder(userAgent: string): DirectionsProvider[] {
	return /iPhone|iPad|iPod|Macintosh/i.test(userAgent)
		? ["apple", "google", "waze"]
		: ["google", "apple", "waze"];
}

/** The listing on Google Maps (used for "Open in Google Maps" and schema.org hasMap). */
export function googleMapsPlaceUrl(): string {
	const q = encodeURIComponent(fullAddress);
	return site.mapsPlaceId
		? `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${encodeURIComponent(site.mapsPlaceId)}`
		: `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/**
 * Iframe src. With a key: the official Embed API (place card with rating and hours when
 * a place ID is set). Without one: Google's old keyless embed, so the map still works
 * until the client's key is added.
 */
export function mapEmbedUrl(key: string | undefined, zoom = 15): string {
	const q = encodeURIComponent(fullAddress);
	if (key) {
		const place = site.mapsPlaceId
			? `place_id:${encodeURIComponent(site.mapsPlaceId)}`
			: q;
		return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${place}&zoom=${zoom}`;
	}
	return `https://maps.google.com/maps?q=${q}&z=${zoom}&output=embed`;
}

/** Vite inlines VITE_* at build time; set it in Vercel and redeploy to switch maps. */
export function mapsEmbedKey(): string | undefined {
	const key = import.meta.env.VITE_GOOGLE_MAPS_EMBED_KEY as string | undefined;
	return key?.trim() || undefined;
}
