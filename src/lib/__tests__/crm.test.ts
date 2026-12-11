import { describe, expect, it } from "vitest";
import type { AdminLead } from "#/types/lead";
import { buildLeadsCsv } from "../admin/export";
import {
	buildCustomers,
	customerKeys,
	normalisePhone,
	withCustomerKeys,
} from "../crm/customers";
import {
	firstResponseMinutes,
	followUpPickTime,
	followUpState,
	waitingMs,
} from "../crm/follow-ups";
import { computeLeadReport, leadSource } from "../crm/report";
import {
	DEFAULT_TEMPLATES,
	renderTemplate,
	templateValues,
} from "../crm/templates";
import {
	dealerDayStart,
	formatDealerDateTime,
	fromDealerInputValue,
	parseHourLabel,
	requestedSlot,
	toDealerInputValue,
	zonedParts,
} from "../crm/time";

let seq = 0;
function lead(p: Partial<AdminLead> = {}): AdminLead {
	seq++;
	return {
		id: `00000000-0000-0000-0000-${String(seq).padStart(12, "0")}`,
		reference: `L-${seq}`,
		type: "availability",
		status: "new",
		name: "Jane Doe",
		email: `jane${seq}@example.com`,
		phone: `425555${String(1000 + seq)}`,
		contactPreference: "call",
		message: "",
		smsConsent: false,
		vehicleId: null,
		vehicle: null,
		details: [],
		sourceUrl: "",
		landingUrl: "",
		referrer: "",
		utm: {},
		deviceType: "mobile",
		internalNotes: "",
		photos: [],
		notified: true,
		notifyError: null,
		crm: "off",
		preferredDate: "",
		preferredTime: "",
		nextFollowUpAt: "",
		followUpNote: "",
		appointmentAt: "",
		appointmentStatus: "",
		firstContactedAt: "",
		lostReason: "",
		soldVehicleId: null,
		customerKey: "",
		isSpam: false,
		spamScore: 0,
		spamReasons: [],
		spamReviewedAt: "",
		spamReviewedBy: "",
		createdAt: "2026-12-01T18:00:00.000Z",
		updatedAt: "2026-12-01T18:00:00.000Z",
		...p,
	};
}

describe("dealer time zone (America/Los_Angeles)", () => {
	it("builds and reads wall-clock times", () => {
		const d = requestedSlot("2026-12-12", "10 AM – 11 AM");
		expect(d?.toISOString()).toBe("2026-12-12T18:00:00.000Z"); // PST = UTC-8
		const summer = requestedSlot("2026-07-04", "1:30 PM");
		expect(summer?.toISOString()).toBe("2026-07-04T20:30:00.000Z"); // PDT = UTC-7
		expect(parseHourLabel("12 PM")).toEqual({ hour: 12, minute: 0 });
		expect(parseHourLabel("12 AM")).toEqual({ hour: 0, minute: 0 });
	});
	it("round-trips datetime-local values in dealer time", () => {
		const v = "2026-12-12T09:45";
		const d = fromDealerInputValue(v);
		expect(d && toDealerInputValue(d)).toBe(v);
		expect(d && formatDealerDateTime(d)).toContain("9:45");
	});
	it("finds the start of the dealer's day, not the server's", () => {
		// 03:00 UTC on Dec 9 is still Dec 8 in Everett.
		const start = dealerDayStart(new Date("2026-12-09T03:00:00Z"));
		expect(start.toISOString()).toBe("2026-12-08T08:00:00.000Z");
	});
});

describe("follow-ups", () => {
	const now = new Date("2026-12-08T20:00:00Z"); // Tue 12 PM in Everett
	it("classifies overdue / today / upcoming by the dealer's day", () => {
		expect(
			followUpState(lead({ nextFollowUpAt: "2026-12-07T23:00:00Z" }), now),
		).toBe("overdue");
		// Earlier today counts as "today", not overdue.
		expect(
			followUpState(lead({ nextFollowUpAt: "2026-12-08T17:00:00Z" }), now),
		).toBe("today");
		// 7:59 PM local today.
		expect(
			followUpState(lead({ nextFollowUpAt: "2026-12-09T03:59:00Z" }), now),
		).toBe("today");
		expect(
			followUpState(lead({ nextFollowUpAt: "2026-12-09T08:00:00Z" }), now),
		).toBe("upcoming");
	});
	it("ignores follow-ups on closed leads", () => {
		expect(
			followUpState(
				lead({ status: "sold", nextFollowUpAt: "2026-12-01T00:00:00Z" }),
				now,
			),
		).toBeNull();
	});
	it("quick picks land on sensible dealer times", () => {
		const local = (d: Date) => zonedParts(d);
		expect(local(followUpPickTime("today", now))).toMatchObject({
			day: 8,
			hour: 17,
		});
		expect(local(followUpPickTime("tomorrow", now))).toMatchObject({
			day: 9,
			hour: 10,
		});
		// Tuesday → next Monday the 14th.
		expect(local(followUpPickTime("week", now))).toMatchObject({
			day: 14,
			hour: 10,
			weekday: 1,
		});
		// After 3 PM, "later today" is two hours from now.
		const late = new Date("2026-12-09T00:30:00Z"); // 4:30 PM local
		expect(followUpPickTime("today", late).getTime() - late.getTime()).toBe(
			2 * 3_600_000,
		);
	});
	it("measures waiting time and first response", () => {
		const l = lead({ createdAt: "2026-12-08T18:00:00Z" });
		expect(waitingMs(l, now)).toBe(2 * 3_600_000);
		expect(
			waitingMs({ ...l, firstContactedAt: "2026-12-08T18:30:00Z" }, now),
		).toBeNull();
		expect(
			firstResponseMinutes({ ...l, firstContactedAt: "2026-12-08T18:30:00Z" }),
		).toBe(30);
	});
});

describe("customers", () => {
	it("normalises phones to the last 10 digits", () => {
		expect(normalisePhone("+1 (425) 555-0199")).toBe("4255550199");
		expect(normalisePhone("425.555.0199")).toBe("4255550199");
		expect(normalisePhone("555-0199")).toBe("");
	});
	it("groups by email (any case) or phone, and chains links", () => {
		const a = lead({
			email: "Sam@Example.com",
			phone: "4255550100",
			createdAt: "2026-11-01T00:00:00Z",
		});
		const b = lead({
			email: "sam@example.com",
			phone: "2065550111",
			createdAt: "2026-11-05T00:00:00Z",
		});
		const c = lead({
			email: "other@x.com",
			phone: "(206) 555-0111",
			createdAt: "2026-11-09T00:00:00Z",
		});
		const d = lead({ email: "d@x.com", phone: "3605550000" });
		const keys = customerKeys([c, a, d, b]);
		expect(keys.get(a.id)).toBe(a.id); // earliest lead is the key
		expect(keys.get(b.id)).toBe(a.id);
		expect(keys.get(c.id)).toBe(a.id); // via b's phone
		expect(keys.get(d.id)).toBe(d.id);
	});
	it("builds a customer with all enquiries and the furthest stage", () => {
		const leads = withCustomerKeys([
			lead({
				email: "kim@x.com",
				status: "lost",
				vehicle: { stock: "A1", vin: "", title: "Car A", price: 1, url: "" },
				createdAt: "2026-11-01T00:00:00Z",
			}),
			lead({
				email: "KIM@x.com",
				status: "appointment",
				vehicle: { stock: "B2", vin: "", title: "Car B", price: 1, url: "" },
				createdAt: "2026-12-01T00:00:00Z",
			}),
		]);
		const [c] = buildCustomers(leads);
		expect(c.leads).toHaveLength(2);
		expect(c.bestStatus).toBe("appointment");
		expect(c.openCount).toBe(1);
		expect(c.vehicles.map((v) => v.stock)).toEqual(["B2", "A1"]);
	});
});

describe("reply templates", () => {
	it("fills placeholders and never leaves a raw {key} for known keys", () => {
		const values = templateValues({
			name: "Jamie Rivera",
			vehicle: {
				stock: "S1",
				vin: "",
				title: "2021 Tesla Model Y",
				price: 34900,
				url: "",
			},
			appointmentAt: "",
		});
		const text = renderTemplate(DEFAULT_TEMPLATES[0].body, values);
		expect(text).toContain("Hello Jamie,");
		expect(text).toContain("2021 Tesla Model Y (stock S1)");
		expect(text).not.toMatch(/\{(first_name|vehicle|stock|dealer|phone)\}/);
	});
	it("reads naturally when there's no vehicle and keeps unknown placeholders visible", () => {
		const values = templateValues({
			name: "",
			vehicle: null,
			appointmentAt: "",
		});
		expect(
			renderTemplate(
				"Hi {first_name}, about the {vehicle} (stock {stock}).",
				values,
			),
		).toBe("Hi there, about the car you asked about.");
		expect(renderTemplate("Hello {nickname}", values)).toBe("Hello {nickname}");
	});
});

describe("lead report", () => {
	const now = new Date("2026-12-08T20:00:00Z");
	it("computes conversion, response times, show rate and breakdowns", () => {
		const leads = [
			lead({
				status: "sold",
				createdAt: "2026-12-01T18:00:00Z",
				firstContactedAt: "2026-12-01T18:10:00Z",
				utm: { utm_source: "Facebook" },
			}),
			lead({
				status: "lost",
				lostReason: "Price",
				createdAt: "2026-12-02T18:00:00Z",
				firstContactedAt: "2026-12-02T19:00:00Z",
				referrer: "https://www.google.com/",
			}),
			lead({
				status: "appointment",
				createdAt: "2026-12-03T18:00:00Z",
				firstContactedAt: "2026-12-03T18:30:00Z",
				appointmentAt: "2026-12-05T18:00:00Z",
				appointmentStatus: "showed",
			}),
			lead({
				status: "new",
				createdAt: "2026-12-04T18:00:00Z",
				appointmentAt: "2026-12-06T18:00:00Z",
				appointmentStatus: "no_show",
			}),
			lead({ status: "sold", createdAt: "2026-01-01T18:00:00Z" }), // outside 30 days
		];
		const r = computeLeadReport(leads, "30d", now);
		expect(r.total).toBe(4);
		expect(r.sold).toBe(1);
		expect(r.conversionRate).toBe(25);
		expect(r.medianResponseMin).toBe(30);
		expect(r.avgResponseMin).toBe(33);
		expect(r.showRate).toBe(50);
		expect(r.lostReasons).toEqual([{ label: "Price", count: 1 }]);
		expect(r.bySource).toEqual([
			{ label: "direct", count: 2 },
			{ label: "facebook", count: 1 },
			{ label: "google", count: 1 },
		]);
	});
	it("buckets sources", () => {
		expect(leadSource({ utm: {}, referrer: "" })).toBe("direct");
		expect(leadSource({ utm: {}, referrer: "https://m.facebook.com/x" })).toBe(
			"facebook",
		);
		expect(
			leadSource(
				{
					utm: {},
					referrer: "https://car-dealership-rho.vercel.app/inventory",
				},
				"car-dealership-rho.vercel.app",
			),
		).toBe("direct");
		expect(leadSource({ utm: {}, referrer: "https://www.cars.com/a" })).toBe(
			"cars.com",
		);
	});
});

describe("leads CSV (CRM columns)", () => {
	it("includes follow-up, appointment, outcome and first response", () => {
		const csv = buildLeadsCsv([
			lead({
				status: "lost",
				lostReason: "Price",
				createdAt: "2026-12-01T18:00:00Z",
				firstContactedAt: "2026-12-01T18:45:00Z",
				nextFollowUpAt: "",
				appointmentAt: "2026-12-05T18:00:00Z",
				appointmentStatus: "no_show",
			}),
		]);
		const [header, row] = csv.replace("﻿", "").split("\r\n");
		for (const col of [
			"Next follow-up",
			"Appointment",
			"Appointment status",
			"Lost reason",
			"Sold vehicle ID",
			"First response (min)",
		])
			expect(header).toContain(col);
		expect(row).toContain("Price");
		expect(row).toContain("No-show");
		expect(row.endsWith(",45")).toBe(true); // last column
	});
});
