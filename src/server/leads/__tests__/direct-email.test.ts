import { describe, expect, it } from "vitest";
import {
	containsBlockedSensitiveData,
	renderDirectLeadEmail,
} from "../direct-email";

describe("in-app CRM direct email", () => {
	it("blocks SSN-like patterns per PRD FS-01", () => {
		expect(containsBlockedSensitiveData("My SSN is 123-45-6789")).toBe(true);
		expect(containsBlockedSensitiveData("Call me at (425) 366-4623")).toBe(
			false,
		);
	});

	it("renders branded HTML and plain-text email with optional vehicle card", () => {
		const rendered = renderDirectLeadEmail({
			subject: "Your 2021 BMW X5 enquiry",
			body: "Hi Alex,\n\nThe X5 is available for a test drive tomorrow at 2 PM.",
			staffName: "Ismail",
			includeVehicleCard: true,
			vehicle: {
				title: "2021 BMW X5 xDrive40i",
				stock: "STK1042",
				price: 42995,
				url: "https://autoroyalautosales.com/vehicle/2021-bmw-x5",
			},
		});
		expect(rendered.subject).toBe("Your 2021 BMW X5 enquiry");
		expect(rendered.html).toContain("2021 BMW X5 xDrive40i");
		expect(rendered.html).toContain("$42,995");
		expect(rendered.html).toContain("Ismail");
		expect(rendered.text).toContain("STK1042");
	});
});
