import { describe, expect, it } from "vitest";
import { isVinFormat, normaliseVin, vinCheckDigitValid } from "../vin";

describe("vin", () => {
	it("accepts a known-valid VIN check digit", () => {
		expect(vinCheckDigitValid("1M8GDM9AXKP042788")).toBe(true);
	});
	it("rejects a wrong check digit", () => {
		expect(vinCheckDigitValid("1M8GDM9A1KP042788")).toBe(false);
	});
	it("rejects I, O and Q", () => {
		expect(isVinFormat("1M8GDM9AXKP04278O")).toBe(false);
	});
	it("normalises input", () => {
		expect(normaliseVin(" 1m8-gdm9axkp042788 extra")).toBe("1M8GDM9AXKP042788");
	});
});
