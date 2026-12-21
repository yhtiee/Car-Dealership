import { describe, expect, it } from "vitest";
import {
	paymentMethodLabel,
	type ReservationPaidEmailArgs,
	renderCustomerReservationReceiptEmail,
	renderDealerReservationPaidEmail,
} from "#/server/email/reservations";

const args: ReservationPaidEmailArgs = {
	reference: "RES-QNH95GW4",
	customer: {
		name: 'Jordan <script>alert("x")</script> Rivera',
		email: "jordan@example.com",
		phone: "(425) 555-0199",
	},
	vehicle: {
		id: 7,
		title: "2018 Ford F-150 XLT SuperCrew",
		stock: "STK1079",
		vin: "1FTEW1EP0JFA00001",
		slug: "2018-ford-f-150-xlt-supercrew-stk1079",
		price: 28900,
	},
	amountCents: 300000,
	paidAt: new Date("2026-12-21T20:41:05Z"),
	holdExpiresAt: new Date("2026-12-23T20:41:05Z"),
	refundable: true,
	paymentMethod: { brand: "visa", last4: "4242" },
	transactionId: "ch_test_123",
	receiptUrl:
		"https://autoroyalautosales.com/reservation/RES-QNH95GW4?token=abc123",
	leadId: "8d3c4a1e-0000-4000-8000-000000000001",
};

describe("reservation receipt email (buyer)", () => {
	const out = renderCustomerReservationReceiptEmail(args);

	it("has a receipt subject with vehicle and reference", () => {
		expect(out.subject).toBe(
			"Receipt for your reservation deposit: 2018 Ford F-150 XLT SuperCrew (RES-QNH95GW4)",
		);
	});

	it("lists the receipt lines", () => {
		for (const part of [
			"Receipt no.",
			"RES-QNH95GW4",
			"Date paid",
			"Vehicle reservation deposit: 2018 Ford F-150 XLT SuperCrew, Stock STK1079, VIN 1FTEW1EP0JFA00001",
			"$3,000",
			"Visa •••• 4242",
			"ch_test_123",
		]) {
			expect(out.html).toContain(part);
			expect(out.text).toContain(part);
		}
		expect(out.text).toContain("Amount paid: $3,000");
	});

	it("shows the hold expiry in Pacific time", () => {
		expect(out.text).toContain("Dec 23, 2026");
		expect(out.text).toMatch(/12:41\s?PM PST/);
	});

	it("links to the private reservation page", () => {
		expect(out.html).toContain("View your reservation");
		expect(out.html).toContain("token=abc123");
	});

	it("escapes the customer's name", () => {
		expect(out.html).not.toContain("<script>");
	});

	it("leaves out the payment method when Stripe didn't return one", () => {
		const bare = renderCustomerReservationReceiptEmail({
			...args,
			paymentMethod: null,
			transactionId: null,
		});
		expect(bare.html).not.toContain("Payment method");
		expect(bare.text).not.toContain("Payment method");
		expect(bare.text).not.toContain("Transaction ID");
	});

	it("falls back to the listing when there is no receipt link", () => {
		const noLink = renderCustomerReservationReceiptEmail({
			...args,
			receiptUrl: null,
		});
		expect(noLink.html).toContain("View the vehicle");
		expect(noLink.html).toContain(
			"/vehicle/2018-ford-f-150-xlt-supercrew-stk1079",
		);
	});

	it("words a non-refundable deposit correctly", () => {
		const nr = renderCustomerReservationReceiptEmail({
			...args,
			refundable: false,
		});
		expect(nr.text).toContain("non-refundable");
	});
});

describe("deposit paid email (dealership)", () => {
	const out = renderDealerReservationPaidEmail(args);

	it("names the car and stock in the subject", () => {
		expect(out.subject).toBe(
			"Deposit paid: 2018 Ford F-150 XLT SuperCrew (STK1079)",
		);
	});

	it("includes customer, deposit, reference and admin links", () => {
		expect(out.html).toContain("jordan@example.com");
		expect(out.html).toContain("RES-QNH95GW4");
		expect(out.html).toContain("/admin/reservations");
		expect(out.html).toContain(
			"/admin/crm/leads?lead=8d3c4a1e-0000-4000-8000-000000000001",
		);
		expect(out.text).toContain("Deposit: $3,000");
		expect(out.html).not.toContain("<script>");
	});
});

describe("paymentMethodLabel", () => {
	it("formats known and unknown brands", () => {
		expect(paymentMethodLabel({ brand: "amex", last4: "0005" })).toBe(
			"American Express •••• 0005",
		);
		expect(paymentMethodLabel({ brand: "link", last4: "1111" })).toBe(
			"Link •••• 1111",
		);
		expect(paymentMethodLabel(null)).toBe("");
	});
});
