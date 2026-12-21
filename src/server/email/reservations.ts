import { money } from "#/lib/format";
import { fullAddress, site } from "#/lib/site";
import { getResend } from "#/server/auth/email";
import {
	calloutCard,
	emailButton,
	esc,
	headerSafe,
	helloGreeting,
	kvTable,
	referencePill,
	renderEmailShell,
	sectionHeading,
} from "#/server/email/layout";
import { getServerEnv } from "#/server/env";

/**
 * Emails sent once Stripe confirms a reservation deposit (PRD FX-07):
 * an alert to the dealership and a simple receipt to the buyer.
 */

export interface ReservationPaidEmailArgs {
	reference: string;
	customer: { name: string; email: string; phone: string };
	vehicle: {
		id?: number;
		title?: string;
		stock?: string;
		vin?: string;
		slug?: string;
		price?: number;
	};
	amountCents: number;
	paidAt: Date;
	holdExpiresAt: Date;
	refundable: boolean;
	policySummary?: string;
	/** Card used, e.g. { brand: "visa", last4: "4242" }. Omitted when Stripe didn't say. */
	paymentMethod?: { brand: string; last4: string } | null;
	/** Stripe charge (or payment intent) ID shown as the transaction ID. */
	transactionId?: string | null;
	/** Buyer's private reservation page (Checkout success URL, includes the token). */
	receiptUrl?: string | null;
	leadId?: string | null;
}

type Rendered = { subject: string; html: string; text: string };
type SendResult = { ok: true } | { ok: false; error: string };

const base = () => site.url.replace(/\/$/, "");

export function pacificDateTime(d: Date): string {
	return d.toLocaleString("en-US", {
		weekday: "short",
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
		timeZone: "America/Los_Angeles",
		timeZoneName: "short",
	});
}

const BRAND_LABELS: Record<string, string> = {
	visa: "Visa",
	mastercard: "Mastercard",
	amex: "American Express",
	discover: "Discover",
	diners: "Diners Club",
	jcb: "JCB",
	unionpay: "UnionPay",
};

export function paymentMethodLabel(
	pm: ReservationPaidEmailArgs["paymentMethod"],
): string {
	if (!pm?.last4) return "";
	const brand =
		BRAND_LABELS[pm.brand.toLowerCase()] ??
		(pm.brand ? pm.brand[0].toUpperCase() + pm.brand.slice(1) : "Card");
	return `${brand} •••• ${pm.last4}`;
}

const vehicleTitle = (v: ReservationPaidEmailArgs["vehicle"]) =>
	v.title?.trim() || "your vehicle";

const listingUrl = (v: ReservationPaidEmailArgs["vehicle"]) =>
	v.slug ? `${base()}/vehicle/${encodeURIComponent(v.slug)}` : base();

/* ---------- 1. Dealership alert ---------- */

export function renderDealerReservationPaidEmail(
	args: ReservationPaidEmailArgs,
): Rendered {
	const { vehicle, customer } = args;
	const title = vehicleTitle(vehicle);
	const amount = money(args.amountCents / 100);
	const subject = headerSafe(
		`Deposit paid: ${title}${vehicle.stock ? ` (${vehicle.stock})` : ""}`,
	);
	const hold = pacificDateTime(args.holdExpiresAt);
	const leadUrl = args.leadId
		? `${base()}/admin/crm/leads?lead=${encodeURIComponent(args.leadId)}`
		: "";

	const customerRows: [string, string][] = [
		["Name", customer.name],
		["Phone", customer.phone],
		["Email", customer.email],
	];
	const vehicleRows: [string, string][] = [
		["Vehicle", title],
		["Stock #", vehicle.stock ?? ""],
		["VIN", vehicle.vin ?? ""],
		["Listed price", vehicle.price ? money(vehicle.price) : ""],
	];
	const depositRows: [string, string][] = [
		["Deposit", amount],
		["Paid", pacificDateTime(args.paidAt)],
		["Held until", hold],
		["Refundable", args.refundable ? "Yes" : "No"],
		["Payment", paymentMethodLabel(args.paymentMethod)],
	];

	const buttons = [
		emailButton("Open reservations", `${base()}/admin/reservations`, "dark"),
		leadUrl ? emailButton("Open lead", leadUrl, "outline") : "",
	]
		.filter(Boolean)
		.join("&nbsp;&nbsp;");

	const bodyHtml = `<p style="margin:0 0 6px;font-size:15px;line-height:1.6;color:#18181B;">
	${esc(customer.name)} paid a ${esc(amount)} deposit online. The car is marked <b>Reserved</b> on the website until ${esc(hold)}.
</p>
<p style="margin:0 0 4px;">${referencePill(args.reference)}</p>
${sectionHeading("Customer")}${kvTable(customerRows)}
${sectionHeading("Vehicle")}${kvTable(vehicleRows)}
${sectionHeading("Deposit")}${kvTable(depositRows)}
<p style="margin:22px 0 4px;line-height:2.4;">${buttons}</p>
<p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#52525B;">Reply to this email to reach the customer directly.</p>`;

	const html = renderEmailShell({
		preheader: `${customer.name} reserved ${title} with a ${amount} deposit.`,
		headerStyle: "compact",
		headerTag: "Reservation",
		eyebrow: "Deposit paid",
		title: `${title} is reserved`,
		bodyHtml,
		footerNote:
			"Extend the hold, mark the car sold or refund the deposit from Admin &rarr; Reservations.",
	});

	const lines = (rows: [string, string][]) =>
		rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
	const text = [
		`${customer.name} paid a ${amount} deposit online for ${title}. It is reserved until ${hold}.`,
		"",
		`Reference: ${args.reference}`,
		"",
		...lines(customerRows),
		"",
		...lines(vehicleRows),
		"",
		...lines(depositRows),
		"",
		`Reservations: ${base()}/admin/reservations`,
		...(leadUrl ? [`Lead: ${leadUrl}`] : []),
	].join("\n");

	return { subject, html, text };
}

export async function sendDealerReservationPaid(
	args: ReservationPaidEmailArgs & { to: string[] },
): Promise<SendResult> {
	if (args.to.length === 0)
		return { ok: false, error: "No dealership recipients configured" };
	const { subject, html, text } = renderDealerReservationPaidEmail(args);
	return send({
		to: args.to,
		replyTo: args.customer.email,
		subject,
		html,
		text,
	});
}

/* ---------- 2. Buyer receipt ---------- */

export function renderCustomerReservationReceiptEmail(
	args: ReservationPaidEmailArgs,
): Rendered {
	const { vehicle, customer } = args;
	const title = vehicleTitle(vehicle);
	const amount = money(args.amountCents / 100);
	const hold = pacificDateTime(args.holdExpiresAt);
	const greeting = helloGreeting(customer.name);
	const subject = headerSafe(
		`Receipt for your reservation deposit: ${title} (${args.reference})`,
	);

	const item = [
		`Vehicle reservation deposit: ${title}`,
		vehicle.stock ? `Stock ${vehicle.stock}` : "",
		vehicle.vin ? `VIN ${vehicle.vin}` : "",
	]
		.filter(Boolean)
		.join(", ");

	const receiptRows: [string, string][] = [
		["Receipt no.", args.reference],
		["Date paid", pacificDateTime(args.paidAt)],
		["Paid to", `${site.name}, ${fullAddress}`],
		["Item", item],
		["Payment method", paymentMethodLabel(args.paymentMethod)],
		["Transaction ID", args.transactionId ?? ""],
	];

	const refundLine = args.refundable
		? "Your deposit is fully refundable under the reservation terms you accepted."
		: "This deposit is non-refundable under the reservation terms you accepted.";

	const receiptUrl = args.receiptUrl || listingUrl(vehicle);
	const buttons = [
		emailButton(
			args.receiptUrl ? "View your reservation" : "View the vehicle",
			receiptUrl,
			"dark",
		),
		site.phone && site.tel
			? emailButton(`Call ${site.phone}`, `tel:${site.tel}`, "outline")
			: "",
	]
		.filter(Boolean)
		.join("&nbsp;&nbsp;");

	const totalRow = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;margin-top:4px;">
<tr>
	<td style="padding:12px 16px 2px 0;border-top:2px solid #18181B;font-size:14px;font-weight:700;color:#0A0A0A;">Amount paid</td>
	<td align="right" style="padding:12px 0 2px;border-top:2px solid #18181B;font-size:18px;font-weight:700;color:#0A0A0A;font-variant-numeric:tabular-nums;">${esc(amount)} USD</td>
</tr>
</table>`;

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(greeting)}</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#27272A;">
	Your deposit is received and the ${esc(title)} is held for you until <b>${esc(hold)}</b>.
</p>

${sectionHeading("Receipt")}
${calloutCard(`${kvTable(receiptRows)}${totalRow}`)}

<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#3F3F46;">${esc(refundLine)} Please keep this email as your receipt.</p>

${sectionHeading("Next steps")}
<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#3F3F46;">
	Call us or reply to this email to arrange a time to see the car before your hold ends. Please bring a photo ID and quote reference ${esc(args.reference)}.
</p>

${buttons ? `<p style="margin:22px 0 8px;line-height:2.4;">${buttons}</p>` : ""}`;

	const html = renderEmailShell({
		preheader: `Receipt ${args.reference}: ${amount} deposit paid. Held until ${hold}.`,
		headerStyle: "banner",
		eyebrow: "Reservation confirmed",
		title: "Your reservation is confirmed",
		bodyHtml,
		showDealershipFooter: true,
	});

	const text = [
		greeting,
		"",
		`Your deposit is received and the ${title} is held for you until ${hold}.`,
		"",
		"RECEIPT",
		...receiptRows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
		`Amount paid: ${amount} USD`,
		"",
		`${refundLine} Please keep this email as your receipt.`,
		"",
		`Next steps: call us or reply to this email to arrange a time to see the car before your hold ends. Please bring a photo ID and quote reference ${args.reference}.`,
		"",
		`${args.receiptUrl ? "Your reservation" : "Vehicle"}: ${receiptUrl}`,
		...(site.phone ? [`Phone: ${site.phone}`] : []),
		"",
		site.name,
		fullAddress,
	].join("\n");

	return { subject, html, text };
}

export async function sendCustomerReservationReceipt(
	args: ReservationPaidEmailArgs & { replyTo?: string },
): Promise<SendResult> {
	const { subject, html, text } = renderCustomerReservationReceiptEmail(args);
	return send({
		to: [args.customer.email],
		replyTo: args.replyTo,
		subject,
		html,
		text,
	});
}

async function send(msg: {
	to: string[];
	replyTo?: string;
	subject: string;
	html: string;
	text: string;
}): Promise<SendResult> {
	try {
		const { RESEND_FROM } = getServerEnv();
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			...msg,
		});
		if (error) return { ok: false, error: error.message || "Resend error" };
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Email delivery error",
		};
	}
}
