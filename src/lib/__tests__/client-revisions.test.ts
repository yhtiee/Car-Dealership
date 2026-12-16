import { describe, expect, it } from "vitest";
import { SEED_VEHICLES } from "#/data/inventory.seed";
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
import {
	activePromo,
	promoDiscount,
	promoStatus,
	withActivePromo,
} from "#/types/vehicle";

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
	it("waits for the start date", () => {
		const p = {
			promoLabel: "Weekend sale",
			promoStartsAt: "2026-12-18T08:00:00Z",
			promoExpiresAt: "2026-12-21T07:59:59Z",
		};
		expect(activePromo(p, now)).toBeNull();
		expect(promoStatus(p, now)).toBe("scheduled");
		expect(promoStatus(p, new Date("2026-12-19T00:00:00Z"))).toBe("live");
		expect(promoStatus(p, new Date("2026-12-22T00:00:00Z"))).toBe("ended");
		expect(promoStatus({}, now)).toBe("none");
	});
	it("works out $ and % discounts, never below zero", () => {
		const ends = "2026-12-20T07:59:59Z";
		expect(
			activePromo(
				{
					promoType: "amount",
					promoAmount: 500,
					promoExpiresAt: ends,
					price: 20000,
				},
				now,
			),
		).toMatchObject({ label: "Save $500", discount: 500 });
		expect(
			activePromo(
				{
					promoType: "percent",
					promoAmount: 5,
					promoExpiresAt: ends,
					price: 18990,
				},
				now,
			),
		).toMatchObject({ label: "5% off", discount: 950 });
		expect(promoDiscount("amount", 50000, 20000)).toBe(20000);
		expect(promoDiscount("percent", 150, 10000)).toBe(9000);
		expect(promoDiscount("other", 500, 10000)).toBe(0);
		expect(
			activePromo(
				{
					promoType: "amount",
					promoAmount: 500,
					promoExpiresAt: ends,
					price: 20000,
					callForPrice: true,
				},
				now,
			)?.discount,
		).toBe(0);
	});
	it("applies a live discount to the public price only while it runs", () => {
		const car = {
			...SEED_VEHICLES[0],
			price: 30000,
			previousPrice: null,
			promoType: "amount" as const,
			promoAmount: 1000,
			promoLabel: "",
			promoExpiresAt: "2026-12-20T07:59:59Z",
		};
		const live = withActivePromo(car, now);
		expect(live).toMatchObject({
			price: 29000,
			previousPrice: 30000,
			regularPrice: 30000,
		});
		// Applying twice doesn't discount twice, and the badge still reads the regular price.
		expect(withActivePromo(live, now).price).toBe(29000);
		expect(activePromo(live, now)?.discount).toBe(1000);
		expect(withActivePromo(car, new Date("2026-12-21T00:00:00Z")).price).toBe(
			30000,
		);
		const textOnly = {
			...car,
			promoType: "other" as const,
			promoLabel: "Free oil change",
		};
		expect(withActivePromo(textOnly, now).price).toBe(30000);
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
