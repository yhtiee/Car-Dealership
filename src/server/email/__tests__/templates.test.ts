import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "#/lib/crm/templates";
import type { Lead } from "#/lib/leads";
import { renderAdminOtpEmail } from "#/server/auth/email";
import { helloGreeting } from "#/server/email/layout";
import {
	renderAppointmentConfirmationEmail,
	renderCustomerLeadAutoReplyEmail,
	renderDealerLeadNotificationEmail,
} from "#/server/leads/email";

const sampleLead: Lead = {
	type: "test_drive",
	name: "Jordan Rivera",
	phone: "(425) 555-0199",
	email: "jordan@example.com",
	contactPreference: "text",
	message: 'Interested in seeing the car Saturday <script>alert("x")</script>',
	consent: true,
	smsConsent: true,
	marketingEmailConsent: false,
	marketingSmsConsent: false,
	preferredDate: "2026-12-14",
	preferredTime: "11 AM – 12 PM",
};

const sampleVehicle = {
	id: 7,
	stock: "STK1042",
	vin: "5UXCR6C08M9F00001",
	title: "2021 BMW X5 xDrive40i",
	year: 2021,
	make: "BMW",
	model: "X5",
	price: 42900,
	url: "https://car-dealership-rho.vercel.app/vehicle/2021-bmw-x5",
};

describe("editorial email templates", () => {
	it("always opens greetings with Hello, never Hi", () => {
		expect(helloGreeting("Jordan Rivera")).toBe("Hello Jordan,");
		expect(helloGreeting("")).toBe("Hello,");
		for (const tpl of DEFAULT_TEMPLATES) {
			expect(tpl.body.startsWith("Hello ")).toBe(true);
		}
	});

	it("renders customer confirmation with Hello, banner, and vehicle summary", () => {
		const email = renderCustomerLeadAutoReplyEmail({
			lead: sampleLead,
			reference: "L-98AB",
			vehicle: sampleVehicle,
		});
		expect(email.text.startsWith("Hello Jordan,")).toBe(true);
		expect(email.html).toContain("Hello Jordan,");
		expect(email.html).not.toMatch(/\bHi Jordan,/);
		expect(email.html).toContain("/brand/email-banner.jpg");
		expect(email.html).toContain("2021 BMW X5 xDrive40i");
		expect(email.html).toContain("L-98AB");
	});

	it("renders appointment confirmation with Hello, banner, and directions", () => {
		const email = renderAppointmentConfirmationEmail({
			name: "Jordan Rivera",
			vehicleTitle: "2021 BMW X5 xDrive40i",
			when: "Mon, Dec 14 at 11:00 AM",
		});
		expect(email.text.startsWith("Hello Jordan,")).toBe(true);
		expect(email.html).toContain("Hello Jordan,");
		expect(email.html).toContain("/brand/email-banner.jpg");
		expect(email.html).toContain("Mon, Dec 14 at 11:00 AM");
		expect(email.html).toContain("Get directions");
	});

	it("renders dealer alert with Hello, banner, escaped message, and CRM link", () => {
		const email = renderDealerLeadNotificationEmail({
			lead: sampleLead,
			reference: "L-98AB",
			vehicle: sampleVehicle,
			sourceUrl: "https://car-dealership-rho.vercel.app/vehicle/2021-bmw-x5",
			leadId: "00000000-0000-4000-8000-000000000001",
			photoLinks: ["https://example.com/p1.jpg"],
			photoCount: 1,
		});
		expect(email.text.startsWith("Hello,")).toBe(true);
		expect(email.html).toContain("/brand/email-banner.jpg");
		expect(email.html).toContain("Open in CRM");
		expect(email.html).toContain("Photo 1");
		expect(email.html).not.toContain("<script>");
		expect(email.html).toContain("&lt;script&gt;");
	});

	it("renders admin 2FA code with Hello, compact header, and formatted code", () => {
		const email = renderAdminOtpEmail({
			code: "482910",
			purpose: "login",
		});
		expect(email.text.startsWith("Hello,")).toBe(true);
		expect(email.html).toContain("Hello,");
		expect(email.html).toContain("482 910");
		expect(email.html).toContain("/brand/logo-on-dark.png");
	});
});
