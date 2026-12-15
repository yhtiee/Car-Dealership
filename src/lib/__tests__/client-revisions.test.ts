import { describe, expect, it } from "vitest";
import { FALLBACK_DEALER, toDealerInfo } from "#/lib/dealer";
import { ESTIMATE_ASSUMPTIONS, ESTIMATE_DEFAULTS } from "#/lib/finance";
import { hoursSummary } from "#/lib/hours";
import {
	CONSENT_TEXT,
	containsSensitiveFinancialInfo,
	leadSchema,
} from "#/lib/leads";
import { FALLBACK_LOCATION } from "#/lib/locations";
import { disclosures } from "#/lib/site";
import { activePromo } from "#/types/vehicle";

const baseLead = {
	type: "contact" as const,
	name: "Jordan Rivera",
	phone: "(425) 555-0199",
	email: "jordan@example.com",
	message: "Hello",
	consent: true as const,
};

describe("sensitive financial info guard", () => {
	it.each([
		"my ssn is 123-45-6789",
		"123456789",
		"routing number 125000105",
		"acct # 000123456789",
		"card 4111 1111 1111 1111",
		"4111111111111111",
	])("rejects %s", (text) => {
		expect(containsSensitiveFinancialInfo(text)).toBe(true);
	});

	it.each([
		"Call me at (425) 555-0199 after 5pm",
		"425-555-0199 or 425-555-0123",
		"VIN 1HGCM82633A004352, 48,000 miles",
		"Budget around $15,000 with $2,000 down",
		"Boeing Employees' Credit Union",
	])("allows %s", (text) => {
		expect(containsSensitiveFinancialInfo(text)).toBe(false);
	});

	it("is enforced by the lead schema on free text", () => {
		const r = leadSchema.safeParse({
			...baseLead,
			message: "My SSN is 123-45-6789",
		});
		expect(r.success).toBe(false);
		const loan = leadSchema.safeParse({
			...baseLead,
			type: "trade",
			customerVehicle: {
				year: 2018,
				make: "Toyota",
				model: "Camry",
				mileage: 60000,
				condition: "good",
				hasLoan: true,
				lenderName: "BECU acct 000123456789",
			},
		});
		expect(loan.success).toBe(false);
	});
});

describe("marketing consent", () => {
	it("defaults to off and is optional", () => {
		const r = leadSchema.parse(baseLead);
		expect(r.marketingEmailConsent).toBe(false);
		expect(r.marketingSmsConsent).toBe(false);
	});

	it("states that consent is not a condition of purchase", () => {
		expect(CONSENT_TEXT.marketingEmail).toMatch(/not required to buy/i);
		expect(CONSENT_TEXT.marketingSms).toMatch(/not required to buy/i);
		expect(CONSENT_TEXT.marketingSms).toMatch(/STOP/);
	});
});

describe("payment estimate assumptions", () => {
	it("match the maths defaults", () => {
		expect(ESTIMATE_ASSUMPTIONS).toContain(
			`${Math.round(ESTIMATE_DEFAULTS.downPct * 100)}% down payment`,
		);
		expect(ESTIMATE_ASSUMPTIONS).toContain(
			`${ESTIMATE_DEFAULTS.months} monthly payments`,
		);
		expect(ESTIMATE_ASSUMPTIONS).toContain(
			`${ESTIMATE_DEFAULTS.apr.toFixed(2)}% APR`,
		);
	});

	it("uses the dealership's exact disclosure wording", () => {
		expect(disclosures.pricing).toContain("up to $200");
		expect(disclosures.pricing).toContain(
			"This fee is not required by the State of Washington.",
		);
		expect(disclosures.financing).toContain(
			"Financing approval is not guaranteed.",
		);
	});
});

describe("promotions", () => {
	const now = new Date("2026-12-15T12:00:00Z");
	it("shows a promo only before it expires", () => {
		expect(
			activePromo(
				{ promoLabel: "$500 off", promoExpiresAt: "2026-12-20T07:59:59Z" },
				now,
			)?.label,
		).toBe("$500 off");
		expect(
			activePromo(
				{ promoLabel: "$500 off", promoExpiresAt: "2026-12-01T07:59:59Z" },
				now,
			),
		).toBeNull();
	});
	it("hides promos without an expiry or label", () => {
		expect(activePromo({ promoLabel: "$500 off" }, now)).toBeNull();
		expect(
			activePromo({ promoLabel: " ", promoExpiresAt: "2027-01-01" }, now),
		).toBeNull();
	});
});

describe("dealer info", () => {
	it("falls back to the static site details", () => {
		expect(toDealerInfo(null)).toEqual(FALLBACK_DEALER);
		expect(FALLBACK_DEALER.dealerLicence).toBe("17836");
		expect(FALLBACK_DEALER.fullAddress).toBe(
			"318 SE Everett Mall Way, Suite 101, Everett, WA 98208",
		);
	});

	it("uses the hours and phone edited in Admin → Locations", () => {
		const d = toDealerInfo({
			...FALLBACK_LOCATION,
			phone: "(425) 000-1111",
			hours: [null, [9, 18], [9, 18], [9, 18], [9, 18], [9, 18], [10, 14]],
			docFeeMax: "",
		});
		expect(d.phone).toBe("(425) 000-1111");
		expect(hoursSummary(d.hours)).toBe(
			"Monday – Friday: 9 AM – 6 PM, Saturday: 10 AM – 2 PM, Sunday: Closed",
		);
		expect(d.docFeeMax).toBe("200");
	});
});
