import { describe, expect, it } from "vitest";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import { FALLBACK_LOCATION, toVehicleLocation } from "../locations";
import { generateMarketplaceFeed } from "../marketplace-feeds";

const loc = toVehicleLocation(FALLBACK_LOCATION);

describe("marketplace inventory feeds", () => {
	it("generates Google Free Vehicle Listings TSV with store_code and validation checks", () => {
		const validCar = {
			...SEED_VEHICLES[0],
			status: "available" as const,
			vin: "1HGCM82633A004352",
			price: 38995,
		};
		const missingVinCar = {
			...SEED_VEHICLES[1],
			status: "available" as const,
			vin: "",
			price: 25000,
		};

		const result = generateMarketplaceFeed({
			channel: "google_vehicle_listings",
			format: "tsv",
			baseUrl: "https://autoroyalautosales.com",
			rules: { includeStatuses: ["available"], minPhotos: 1 },
			candidates: [
				{
					vehicle: validCar,
					location: loc,
					photoUrls: ["https://cdn.example.com/1.webp"],
				},
				{
					vehicle: missingVinCar,
					location: loc,
					photoUrls: ["https://cdn.example.com/2.webp"],
				},
			],
		});

		expect(result.exportedCount).toBe(1);
		expect(result.skippedCount).toBe(1);
		expect(result.issues).toHaveLength(1);
		expect(result.issues[0].field).toBe("vin");
		expect(result.content).toContain("store_code");
		expect(result.content).toContain("in_store:EVR");
		expect(result.content).toContain("38995 USD");
	});

	it("generates CarGurus CSV and Public JSON feeds with pipe-delimited photos", () => {
		const car = {
			...SEED_VEHICLES[0],
			status: "available" as const,
			vin: "1HGCM82633A004352",
			price: 29995,
		};
		const csv = generateMarketplaceFeed({
			channel: "cargurus_free",
			format: "csv",
			baseUrl: "https://autoroyalautosales.com",
			rules: {},
			candidates: [
				{
					vehicle: car,
					location: loc,
					photoUrls: [
						"https://cdn.example.com/a.webp",
						"https://cdn.example.com/b.webp",
					],
				},
			],
		});
		expect(csv.exportedCount).toBe(1);
		expect(csv.content).toContain(
			"https://cdn.example.com/a.webp|https://cdn.example.com/b.webp",
		);

		const json = generateMarketplaceFeed({
			channel: "public_json",
			format: "json",
			baseUrl: "https://autoroyalautosales.com",
			rules: {},
			candidates: [
				{
					vehicle: car,
					location: loc,
					photoUrls: ["https://cdn.example.com/a.webp"],
				},
			],
		});
		const parsed = JSON.parse(json.content) as {
			count: number;
			vehicles: unknown[];
		};
		expect(parsed.count).toBe(1);
		expect(parsed.vehicles).toHaveLength(1);
	});
});
