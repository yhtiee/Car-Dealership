import { describe, expect, it } from "vitest";
import { SEED_VEHICLES } from "#/data/inventory.seed";
import {
	filterVehicles,
	inventorySearchSchema,
	sortVehicles,
} from "../inventory-search";

describe("inventory search", () => {
	it("parses comma lists and drops invalid values", () => {
		const s = inventorySearchSchema.parse({
			body: "SUV,Spaceship",
			price_max: "40000",
			category: "nope",
		});
		expect(s.body).toEqual(["SUV"]);
		expect(s.price_max).toBe(40000);
		expect(s.category).toBeUndefined();
	});
	it("SUV category includes wagons by body style", () => {
		const r = filterVehicles(SEED_VEHICLES, { category: "suv" });
		expect(r.every((v) => v.body === "SUV" || v.body === "Wagon")).toBe(true);
	});
	it("keyword search matches stock numbers", () => {
		expect(
			filterVehicles(SEED_VEHICLES, { q: "stk1042" }).map((v) => v.stock),
		).toEqual(["STK1042"]);
	});
	it("sorts by price ascending", () => {
		const r = sortVehicles(SEED_VEHICLES, "price_asc");
		expect(r[0].price).toBeLessThanOrEqual(r[1].price);
	});
	it("filters to cars on a live promotion", () => {
		const future = new Date(Date.now() + 86_400_000).toISOString();
		const past = new Date(Date.now() - 86_400_000).toISOString();
		const [a, b, c] = SEED_VEHICLES;
		const list = [
			{ ...a, promoLabel: "Free oil change", promoExpiresAt: future },
			{ ...b, promoLabel: "Ended", promoExpiresAt: past },
			c,
		];
		expect(filterVehicles(list, { promo: true }).map((v) => v.id)).toEqual([
			a.id,
		]);
		expect(filterVehicles(list, {})).toHaveLength(3);
		expect(inventorySearchSchema.parse({ promo: "true" }).promo).toBe(true);
		expect(
			inventorySearchSchema.parse({ promo: "nope" }).promo,
		).toBeUndefined();
	});
	it("never lists sold vehicles", () => {
		const sold = { ...SEED_VEHICLES[0], status: "sold" as const };
		expect(filterVehicles([sold], {})).toHaveLength(0);
	});
});
