import { describe, expect, it } from "vitest";
import { estimateMonthly, monthlyPayment, paymentBreakdown } from "../finance";

describe("finance", () => {
	it("matches the standard amortisation reference (35k, 5k down, 72 mo @ 7.49%)", () => {
		expect(monthlyPayment(30000, 7.49, 72)).toBeCloseTo(518.56, 2);
	});
	it("handles 0% APR as straight division", () => {
		expect(monthlyPayment(12000, 0, 48)).toBe(250);
	});
	it("never finances more than the price", () => {
		const b = paymentBreakdown(10000, 15000, 7.49, 60);
		expect(b.principal).toBe(0);
		expect(b.monthly).toBe(0);
	});
	it("total interest = total paid - principal", () => {
		const b = paymentBreakdown(45000, 5000, 7.49, 72);
		expect(b.interest).toBeCloseTo(b.monthly * 72 - 40000, 6);
	});
	it("card estimate uses 10% down, 72 mo, 7.49%", () => {
		expect(estimateMonthly(36900)).toBeCloseTo(
			monthlyPayment(33210, 7.49, 72),
			6,
		);
	});
});

import { principalForPayment } from "../finance";

describe("principalForPayment", () => {
	it("is the exact inverse of monthlyPayment", () => {
		const m = monthlyPayment(30000, 7.49, 72);
		expect(principalForPayment(m, 7.49, 72)).toBeCloseTo(30000, 6);
	});
	it("0% APR is payment × months", () => {
		expect(principalForPayment(500, 0, 60)).toBe(30000);
	});
});
