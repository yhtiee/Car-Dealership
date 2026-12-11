import { describe, expect, it } from "vitest";
import {
	buildAdfXml,
	buildWebhookPayload,
	type LeadVehicleSnapshot,
	xmlEscape,
} from "#/server/leads/adf";
import type { AdminLead } from "#/types/lead";
import { buildLeadsCsv } from "../admin/export";
import { leadSchema } from "../leads";

const lead = leadSchema.parse({
	type: "test_drive",
	name: "Jane Q. O'Doe",
	phone: "(425) 555-0199",
	email: "jane@example.com",
	consent: true,
	message: 'Is the "Sport" pkg <included> & tinted?',
	preferredDate: "2026-12-12",
	preferredTime: "10 AM – 11 AM",
	stock: "AR1042",
});

const vehicle: LeadVehicleSnapshot = {
	id: 7,
	stock: "AR1042",
	vin: "5UXCR6C05L9B12345",
	title: "2020 BMW X5 xDrive40i",
	year: 2020,
	make: "BMW",
	model: "X5",
	trim: "xDrive40i",
	price: 38900,
	url: "https://example.com/vehicle/2020-bmw-x5",
};

const createdAt = new Date("2026-12-08T18:30:00Z");

describe("ADF/XML (PRD LD-07)", () => {
	it("escapes XML special characters and strips control characters", () => {
		expect(xmlEscape(`a&b<c>"d"'e'\u0001`)).toBe(
			"a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;",
		);
	});

	it("includes the vehicle, customer and appointment", () => {
		const xml = buildAdfXml({ lead, reference: "L-ABC", createdAt, vehicle });
		expect(xml.startsWith('<?xml version="1.0"')).toBe(true);
		expect(xml).toContain('<?adf version="1.0"?>');
		expect(xml).toContain(
			"<requestdate>2026-12-08T18:30:00.000Z</requestdate>",
		);
		expect(xml).toContain('<vehicle interest="buy" status="used">');
		expect(xml).toContain("<vin>5UXCR6C05L9B12345</vin>");
		expect(xml).toContain("<stock>AR1042</stock>");
		expect(xml).toContain('<price type="asking" currency="USD">38900</price>');
		expect(xml).toContain('<name part="first">Jane</name>');
		expect(xml).toContain('<name part="last">Q. O&apos;Doe</name>');
		expect(xml).toContain("Preferred test drive: 2026-12-12 10 AM – 11 AM");
		// Customer text is escaped, never raw markup.
		expect(xml).toContain("&lt;included&gt; &amp; tinted?");
		expect(xml).not.toContain("<included>");
	});

	it("omits the vehicle block for a general enquiry", () => {
		const xml = buildAdfXml({
			lead: { ...lead, type: "contact" },
			reference: "L-1",
			createdAt,
			vehicle: null,
		});
		expect(xml).not.toContain('interest="buy"');
		expect(xml).toContain("<customer>");
	});

	it("sends a trade-in car as a trade-in vehicle", () => {
		const trade = leadSchema.parse({
			type: "trade",
			name: "Sam Lee",
			phone: "4255550100",
			email: "sam@example.com",
			consent: true,
			customerVehicle: {
				year: 2016,
				make: "Honda",
				model: "CR-V",
				mileage: 81200,
				condition: "rough",
			},
		});
		const xml = buildAdfXml({
			lead: trade,
			reference: "L-2",
			createdAt,
			vehicle: null,
		});
		expect(xml).toContain('<vehicle interest="trade-in" status="used">');
		expect(xml).toContain("<condition>poor</condition>");
	});
});

describe("webhook payload", () => {
	it("has the customer, vehicle and answers but no private photo paths", () => {
		const p = buildWebhookPayload({
			lead: {
				...lead,
				customerVehicle: {
					year: 2016,
					make: "Honda",
					model: "CR-V",
					mileage: 1,
					condition: "good",
					flags: [],
					photoCount: 1,
					photos: ["leads/00000000-0000-0000-0000-000000000000/abcdefgh.jpg"],
				},
			},
			reference: "L-ABC",
			createdAt,
			vehicle,
		});
		expect(p.event).toBe("lead.created");
		expect(p.customer.email).toBe("jane@example.com");
		expect(p.vehicle?.stock).toBe("AR1042");
		expect(p.details.preferredDate).toBe("2026-12-12");
		expect(p.details.customerVehicle?.photos).toEqual([]);
		expect(JSON.stringify(p)).not.toContain("consent");
	});
});

describe("leads CSV export", () => {
	const row: AdminLead = {
		id: "1",
		reference: "L-ABC",
		type: "test_drive",
		status: "new",
		name: "=HYPERLINK(evil)",
		email: "jane@example.com",
		phone: "+1 425 555 0199",
		contactPreference: "text",
		message: 'Line one,\n"quoted"',
		smsConsent: true,
		vehicleId: 7,
		vehicle,
		details: [
			{
				title: "Appointment",
				rows: [
					{ label: "Preferred date", value: "2026-12-12" },
					{ label: "Preferred time", value: "10 AM – 11 AM" },
				],
				tags: [],
			},
		],
		sourceUrl: "https://example.com/vehicle/x",
		landingUrl: "",
		referrer: "",
		utm: { utm_source: "google" },
		deviceType: "mobile",
		internalNotes: "",
		photos: [],
		notified: true,
		notifyError: null,
		crm: "off",
		preferredDate: "2026-12-12",
		preferredTime: "10 AM – 11 AM",
		nextFollowUpAt: "",
		followUpNote: "",
		appointmentAt: "",
		appointmentStatus: "",
		firstContactedAt: "",
		lostReason: "",
		soldVehicleId: null,
		customerKey: "1",
		isSpam: false,
		spamScore: 0,
		spamReasons: [],
		spamReviewedAt: "",
		spamReviewedBy: "",
		createdAt: "2026-12-08T18:30:00.000Z",
		updatedAt: "2026-12-08T18:30:00.000Z",
	};

	it("starts with a BOM and a header row", () => {
		const csv = buildLeadsCsv([row]);
		expect(csv.startsWith("﻿Received,Reference,Type")).toBe(true);
		// Header + one row; the message's \n stays inside its quoted cell.
		expect(csv.split("\r\n")).toHaveLength(2);
	});

	it("neutralises formulas and quotes multi-line text", () => {
		const csv = buildLeadsCsv([row]);
		expect(csv).toContain("'=HYPERLINK(evil)");
		expect(csv).toContain('"Line one,\n""quoted"""');
		expect(csv).toContain("2026-12-12,10 AM – 11 AM");
		expect(csv).toContain("AR1042");
		expect(csv).toContain("utm_source=google");
	});
});
