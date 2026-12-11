import { describe, expect, it } from "vitest";
import {
	buildFinancingLaunchUrl,
	isProviderEligibleForContext,
} from "../financing-providers";

describe("financing providers hub", () => {
	it("filters lenders by vehicle price, year, mileage, category, title and location", () => {
		const rules = {
			locationIds: ["loc-1"],
			minPrice: 10000,
			maxPrice: 80000,
			minYear: 2016,
			maxMileage: 100000,
			allowedCategories: ["suv", "premium"],
			excludedTitleStatuses: ["Salvage", "Rebuilt"],
		};

		expect(
			isProviderEligibleForContext(rules, {
				locationId: "loc-1",
				price: 35000,
				year: 2021,
				mileage: 42000,
				category: "suv",
				titleStatus: "Clean",
			}),
		).toBe(true);

		expect(
			isProviderEligibleForContext(rules, {
				locationId: "loc-2",
				price: 35000,
				year: 2021,
				mileage: 42000,
				category: "suv",
				titleStatus: "Clean",
			}),
		).toBe(false);

		expect(
			isProviderEligibleForContext(rules, {
				locationId: "loc-1",
				price: 35000,
				year: 2021,
				mileage: 42000,
				category: "suv",
				titleStatus: "Rebuilt",
			}),
		).toBe(false);
	});

	it("builds launch URLs with non-sensitive vehicle prefill params and custom param maps", () => {
		const url = new URL(
			buildFinancingLaunchUrl("https://apply.lender.example/start", {
				dealerCode: "AR-17836",
				handoffToken: "FIN-ABC123",
				stock: "STK1042",
				vin: "1HGCM82633A004352",
				year: 2021,
				make: "BMW",
				model: "X5",
				price: 42995,
				paramMap: { stock: "stockNumber", dealer_id: "dealerCode" },
			}),
		);
		expect(url.searchParams.get("dealerCode")).toBe("AR-17836");
		expect(url.searchParams.get("stockNumber")).toBe("STK1042");
		expect(url.searchParams.get("vin")).toBe("1HGCM82633A004352");
		expect(url.searchParams.get("ref")).toBe("FIN-ABC123");
	});
});
