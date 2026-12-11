import { describe, expect, it } from "vitest";
import { FALLBACK_LOCATION } from "../locations";
import {
	directionsOrder,
	directionsUrl,
	googleMapsPlaceUrl,
	mapEmbedUrl,
} from "../maps";
import { site } from "../site";

const noPlace = { ...FALLBACK_LOCATION, mapsPlaceId: "" };
const withPlace = { ...FALLBACK_LOCATION, mapsPlaceId: "ChIJtest" };
const bellevue = {
	...FALLBACK_LOCATION,
	street: "100 Main St",
	suite: "",
	city: "Bellevue",
	postalCode: "98004",
	lat: null,
	lng: null,
	mapsPlaceId: "",
};

describe("directions links", () => {
	it("builds Google, Apple and Waze URLs for the dealership", () => {
		const google = new URL(directionsUrl("google", noPlace));
		expect(google.hostname).toBe("www.google.com");
		expect(google.searchParams.get("destination")).toContain("Everett");
		expect(google.searchParams.has("destination_place_id")).toBe(false);

		const apple = new URL(directionsUrl("apple", noPlace));
		expect(apple.hostname).toBe("maps.apple.com");
		expect(apple.searchParams.get("daddr")).toContain("Everett Mall Way");

		const waze = new URL(directionsUrl("waze", noPlace));
		expect(waze.searchParams.get("ll")).toBe(`${site.geo.lat},${site.geo.lng}`);
		expect(waze.searchParams.get("navigate")).toBe("yes");
	});
	it("defaults to the primary dealership", () => {
		expect(new URL(directionsUrl("apple")).searchParams.get("daddr")).toContain(
			"Everett",
		);
	});
	it("points at another location when given one", () => {
		expect(
			new URL(directionsUrl("google", bellevue)).searchParams.get(
				"destination",
			),
		).toBe("100 Main St, Bellevue, WA 98004");
		// No coordinates: Waze searches by address instead.
		expect(
			new URL(directionsUrl("waze", bellevue)).searchParams.get("q"),
		).toContain("Bellevue");
	});
	it("uses the place ID when set", () => {
		expect(
			new URL(directionsUrl("google", withPlace)).searchParams.get(
				"destination_place_id",
			),
		).toBe("ChIJtest");
		expect(
			new URL(googleMapsPlaceUrl(withPlace)).searchParams.get("query_place_id"),
		).toBe("ChIJtest");
	});
	it("lists Apple Maps first on Apple devices only", () => {
		expect(directionsOrder("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)")[0]).toBe(
			"apple",
		);
		expect(directionsOrder("Mozilla/5.0 (Linux; Android 15)")[0]).toBe(
			"google",
		);
	});
});

describe("map embed", () => {
	it("falls back to the keyless embed without a key", () => {
		expect(mapEmbedUrl(undefined)).toMatch(
			/^https:\/\/maps\.google\.com\/maps\?q=.+&z=15&output=embed$/,
		);
	});
	it("uses the Embed API with a key, preferring the place ID", () => {
		const byAddress = new URL(mapEmbedUrl("KEY", 15, noPlace));
		expect(byAddress.pathname).toBe("/maps/embed/v1/place");
		expect(byAddress.searchParams.get("key")).toBe("KEY");
		expect(byAddress.searchParams.get("q")).toContain("Everett");
		expect(
			new URL(mapEmbedUrl("KEY", 15, withPlace)).searchParams.get("q"),
		).toBe("place_id:ChIJtest");
	});
});
