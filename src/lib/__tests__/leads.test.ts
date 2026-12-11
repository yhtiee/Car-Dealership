import { describe, expect, it } from "vitest";
import { leadSchema } from "../leads";

const base = {
	type: "availability",
	name: "Jane Doe",
	phone: "(425) 555-0199",
	email: "jane@example.com",
	consent: true,
} as const;

describe("lead schema", () => {
	it("accepts a minimal valid lead", () => {
		expect(leadSchema.safeParse(base).success).toBe(true);
	});
	it("rejects SSN-looking text (PRD FS-01)", () => {
		expect(
			leadSchema.safeParse({ ...base, message: "my ssn is 123-45-6789" })
				.success,
		).toBe(false);
	});
	it("requires consent", () => {
		expect(leadSchema.safeParse({ ...base, consent: false }).success).toBe(
			false,
		);
	});
	it("accepts a filled honeypot so the server can silently quarantine it", () => {
		expect(
			leadSchema.safeParse({
				...base,
				website: "http://spam",
				turnstileToken: "tok_123",
				formStartedAt: Date.now() - 5000,
			}).success,
		).toBe(true);
	});
	it("accepts a trade-in with the customer's vehicle", () => {
		const r = leadSchema.safeParse({
			...base,
			type: "trade",
			customerVehicle: {
				year: "2016",
				make: "Honda",
				model: "CR-V EX",
				mileage: "81200",
				condition: "good",
			},
		});
		expect(r.success).toBe(true);
	});
});
