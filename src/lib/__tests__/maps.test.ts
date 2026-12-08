import { afterEach, describe, expect, it } from "vitest";
import {
	directionsOrder,
	directionsUrl,
	googleMapsPlaceUrl,
	mapEmbedUrl,
} from "../maps";
import { site } from "../site";

// site is `as const`; tests flip the place ID on the live object.
const config = site as { mapsPlaceId: string };
const placeId = config.mapsPlaceId;
afterEach(() => {
	config.mapsPlaceId = placeId;
});

describe("directions links", () => {
	it("builds Google, Apple and Waze URLs for the dealership", () => {
		config.mapsPlaceId = "";
		const google = new URL(directionsUrl("google"));
		expect(google.hostname).toBe("www.google.com");
		expect(google.searchParams.get("destination")).toContain("Everett");
		expect(google.searchParams.has("destination_place_id")).toBe(false);

		const apple = new URL(directionsUrl("apple"));
		expect(apple.hostname).toBe("maps.apple.com");
		expect(apple.searchParams.get("daddr")).toContain("Everett Mall Way");

		const waze = new URL(directionsUrl("waze"));
		expect(waze.searchParams.get("ll")).toBe(`${site.geo.lat},${site.geo.lng}`);
		expect(waze.searchParams.get("navigate")).toBe("yes");
	});
	it("uses the place ID when set", () => {
		config.mapsPlaceId = "ChIJtest";
		expect(
			new URL(directionsUrl("google")).searchParams.get("destination_place_id"),
		).toBe("ChIJtest");
		expect(
			new URL(googleMapsPlaceUrl()).searchParams.get("query_place_id"),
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
		config.mapsPlaceId = "";
		const byAddress = new URL(mapEmbedUrl("KEY"));
		expect(byAddress.pathname).toBe("/maps/embed/v1/place");
		expect(byAddress.searchParams.get("key")).toBe("KEY");
		expect(byAddress.searchParams.get("q")).toContain("Everett");
		config.mapsPlaceId = "ChIJtest";
		expect(new URL(mapEmbedUrl("KEY")).searchParams.get("q")).toBe(
			"place_id:ChIJtest",
		);
	});
});
