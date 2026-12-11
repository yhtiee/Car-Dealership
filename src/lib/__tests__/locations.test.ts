import { describe, expect, it } from "vitest";
import {
	FALLBACK_LOCATION,
	locationCityLabel,
	locationFullAddress,
	locationSlug,
	locationStreetLine,
	normaliseHours,
} from "../locations";

describe("locations helpers", () => {
	it("formats street, city and full address", () => {
		expect(locationStreetLine(FALLBACK_LOCATION)).toBe(
			"318 SE Everett Mall Way, Suite 101",
		);
		expect(locationCityLabel(FALLBACK_LOCATION)).toBe("Everett, WA");
		expect(locationFullAddress(FALLBACK_LOCATION)).toBe(
			"318 SE Everett Mall Way, Suite 101, Everett, WA 98208",
		);
	});

	it("handles missing suite cleanly", () => {
		const loc = { ...FALLBACK_LOCATION, suite: "", street: "100 Main St" };
		expect(locationStreetLine(loc)).toBe("100 Main St");
		expect(locationFullAddress(loc)).toBe("100 Main St, Everett, WA 98208");
	});

	it("normalises URL slugs", () => {
		expect(locationSlug("Auto Royal — Bellevue, WA!")).toBe(
			"auto-royal-bellevue-wa",
		);
	});

	it("validates hours arrays and rejects invalid ranges", () => {
		const hours = normaliseHours([
			null,
			[9, 18],
			[18, 9], // invalid: open >= close
			[10, 17],
			[10, 17],
			[10, 17],
			[10, 16],
		]);
		expect(hours[0]).toBeNull();
		expect(hours[1]).toEqual([9, 18]);
		expect(hours[2]).toBeNull();
		expect(hours[6]).toEqual([10, 16]);
	});
});
