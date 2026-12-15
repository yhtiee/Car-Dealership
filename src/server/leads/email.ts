import { money } from "#/lib/format";
import { LEAD_LABELS, type Lead, type LeadType } from "#/lib/leads";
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

import type { LeadVehicleSnapshot } from "./adf";

export type { LeadVehicleSnapshot };

function shortName(name: string): string {
	const parts = name.trim().split(/\s+/);
	if (parts.length < 2) return parts[0] ?? "";
	return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function phoneHref(phone: string): string {
	const digits = phone.replace(/[^\d+]/g, "");
	return digits ? `tel:${digits}` : "";
}

/** Human-readable rows for the type-specific answers. */
function detailRows(lead: Lead): [string, string][] {
	const rows: [string, string][] = [];
	if (lead.preferredDate || lead.preferredTime) {
		rows.push([
			"Preferred time",
			[lead.preferredDate, lead.preferredTime].filter(Boolean).join(" · "),
		]);
	}
	if (lead.offerAmount) rows.push(["Offer", money(lead.offerAmount)]);
	if (lead.monthlyBudget)
		rows.push(["Monthly budget", `${money(lead.monthlyBudget)}/mo`]);
	if (lead.downPayment) rows.push(["Down payment", lead.downPayment]);
	if (lead.creditRange)
		rows.push(["Credit range", lead.creditRange.replace(/_/g, " ")]);
	if (lead.hasTrade !== undefined)
		rows.push(["Trade-in", lead.hasTrade ? "Yes" : "No"]);
	if (lead.needsFinance !== undefined)
		rows.push(["Financing", lead.needsFinance ? "Yes" : "No"]);
	if (lead.subject) rows.push(["Topic", lead.subject]);
	const c = lead.customerVehicle;
	if (c) {
		rows.push([
			"Their vehicle",
			`${c.year} ${c.make} ${c.model} · ${c.mileage.toLocaleString()} mi (${c.condition})`,
		]);
		if (c.vin) rows.push(["VIN", c.vin]);
		if (c.askingPrice) rows.push(["Asking price", money(c.askingPrice)]);
		if (c.flags.length) rows.push(["Condition notes", c.flags.join(", ")]);
	}
	const w = lead.wantedVehicle;
	if (w) {
		const wanted = [w.make, w.model].filter(Boolean).join(" ") || "Any";
		rows.push(["Looking for", wanted]);
		if (w.yearMin) rows.push(["Year from", String(w.yearMin)]);
		if (w.bodyStyle) rows.push(["Body style", w.bodyStyle]);
		if (w.maxBudget) rows.push(["Budget", w.maxBudget]);
		if (w.maxMileage) rows.push(["Max mileage", w.maxMileage]);
		if (w.timeframe) rows.push(["Timeframe", w.timeframe]);
	}
	return rows;
}

const CUSTOMER_HEADLINE: Record<
	LeadType,
	{ eyebrow: string; title: string; nextStep: string }
> = {
	availability: {
		eyebrow: "Availability enquiry",
		title: "We have your enquiry",
		nextStep:
			"We are checking the current status on the lot and will get back to you shortly, usually within one business day.",
	},
	test_drive: {
		eyebrow: "Test drive request",
		title: "We received your test drive request",
		nextStep:
			"A member of our team will confirm your time window shortly so the vehicle is pulled up and ready when you arrive.",
	},
	offer: {
		eyebrow: "Offer received",
		title: "We received your offer",
		nextStep:
			"We will review your numbers and follow up directly with a response or a quick call, usually the same business day.",
	},
	finance: {
		eyebrow: "Financing inquiry",
		title: "We received your financing inquiry",
		nextStep:
			"A member of our team will reach out within one business day to talk through your options. This inquiry is not a credit application and does not affect your credit. All financing is subject to credit approval and lender requirements; approval is not guaranteed. You are always welcome to use your own bank or credit union.",
	},
	contact: {
		eyebrow: "Message received",
		title: "We have your message",
		nextStep:
			"A member of our team in Everett will reply shortly, usually within one business day.",
	},
	sell: {
		eyebrow: "Sell your car",
		title: "We received your vehicle details",
		nextStep:
			"We are reviewing your car and will get back to you within one business day with a preliminary, no-obligation offer. All preliminary offers are subject to physical inspection, ownership verification, title verification and applicable loan payoff confirmation.",
	},
	trade: {
		eyebrow: "Trade-in valuation",
		title: "We received your trade-in details",
		nextStep:
			"We are reviewing your current vehicle and will follow up within one business day with a preliminary trade-in value. All preliminary offers are subject to physical inspection, ownership verification, title verification and applicable loan payoff confirmation.",
	},
	quote: {
		eyebrow: "Vehicle search",
		title: "We received your quote request",
		nextStep:
			"We will look through our inventory and upcoming arrivals and reply within one business day with matching options.",
	},
};

/* ---------- 1. Dealer Lead Alert (Internal, PRD LD-03) ---------- */

export interface DealerLeadEmailArgs {
	lead: Lead;
	reference: string;
	vehicle: LeadVehicleSnapshot | null;
	sourceUrl: string;
	leadId?: string;
	photoLinks?: string[];
	photoCount?: number;
}

export function renderDealerLeadNotificationEmail(args: DealerLeadEmailArgs): {
	subject: string;
	html: string;
	text: string;
} {
	const { lead, reference, vehicle } = args;
	const crmUrl = args.leadId
		? `${site.url}/admin/crm/leads?lead=${encodeURIComponent(args.leadId)}`
		: "";
	const photoLinks = args.photoLinks ?? [];
	const photoCount = args.photoCount ?? 0;
	const label = LEAD_LABELS[lead.type];

	const subject = headerSafe(
		[
			`New lead: ${label}`,
			vehicle ? `${vehicle.title} (Stk ${vehicle.stock})` : null,
			shortName(lead.name),
		]
			.filter(Boolean)
			.join(" — "),
	);

	const contactRows: [string, string][] = [
		["Customer", lead.name],
		["Phone", lead.phone],
		["Email", lead.email],
		["Preferred contact", lead.contactPreference],
		["Texts about this inquiry", lead.smsConsent ? "Opted in" : "No"],
		[
			"Marketing consent",
			[
				lead.marketingEmailConsent ? "Email" : "",
				lead.marketingSmsConsent ? "Text" : "",
			]
				.filter(Boolean)
				.join(" + ") || "None",
		],
	];
	const vehicleRows: [string, string][] = vehicle
		? [
				["Vehicle", vehicle.title],
				["Stock #", vehicle.stock],
				["VIN", vehicle.vin || "—"],
				["Listed price", money(vehicle.price)],
			]
		: [];
	const extras = detailRows(lead);

	const telLink = phoneHref(lead.phone);
	const actionButtons = [
		crmUrl ? emailButton("Open in CRM", crmUrl, "gold") : "",
		telLink ? emailButton(`Call ${lead.phone}`, telLink, "outline") : "",
		emailButton("Reply by email", `mailto:${lead.email}`, "outline"),
	]
		.filter(Boolean)
		.join("&nbsp;&nbsp;");

	const photosHtml =
		photoCount === 0
			? ""
			: `${sectionHeading(`Customer photos (${photoCount})`)}${
					photoLinks.length > 0
						? `<p style="margin:0 0 8px;">${photoLinks
								.map(
									(u, i) =>
										`<a href="${esc(u)}" target="_blank" rel="noopener" style="display:inline-block;margin:0 8px 8px 0;padding:6px 12px;border:1px solid #E4E4E7;border-radius:6px;background:#FAFAFA;font-size:13px;font-weight:500;color:#0A0A0A;text-decoration:none;">Photo ${i + 1} ↗</a>`,
								)
								.join("")}</p>
<p style="margin:0;font-size:12px;color:#71717A;">Photo links expire in 7 days. Originals remain available in Admin → CRM.</p>`
						: `<p style="margin:0;font-size:14px;color:#52525B;">View uploaded photos inside Admin → CRM.</p>`
				}`;

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#27272A;">
	${esc(helloGreeting())} a new <strong>${esc(label.toLowerCase())}</strong> arrived from <strong>${esc(lead.name)}</strong>${vehicle ? ` regarding the <strong>${esc(vehicle.title)}</strong>` : ""}.
</p>
<p style="margin:0 0 22px;font-size:13px;color:#71717A;">Reference &nbsp;${referencePill(reference)}</p>
<p style="margin:0 0 24px;line-height:2.4;">${actionButtons}</p>

${sectionHeading("Contact")}
${kvTable(contactRows)}

${
	vehicle
		? `${sectionHeading("Vehicle of interest")}
${kvTable(vehicleRows)}
<p style="margin:10px 0 0;font-size:13px;"><a href="${esc(vehicle.url)}" target="_blank" rel="noopener" style="color:#8A6510;font-weight:600;text-decoration:none;">View public listing →</a></p>`
		: ""
}

${extras.length ? `${sectionHeading("Enquiry details")}${kvTable(extras)}` : ""}

${
	lead.message
		? `${sectionHeading("Customer message")}${calloutCard(`<span style="white-space:pre-wrap;">${esc(lead.message)}</span>`)}`
		: ""
}

${photosHtml}`;

	const html = renderEmailShell({
		preheader: `${lead.name} (${lead.phone}) · ${vehicle ? vehicle.title : label} · Ref ${reference}`,
		headerStyle: "banner",
		eyebrow: `New lead · ${reference}`,
		title: label,
		bodyHtml,
		footerNote: `Submitted from ${args.sourceUrl || site.url}. Reply directly to this email to respond to ${lead.name}, or manage this enquiry in Admin → CRM.`,
		showDealershipFooter: false,
	});

	const text = [
		`${helloGreeting()}`,
		"",
		`A new ${label.toLowerCase()} arrived from ${lead.name} (Reference ${reference}).`,
		...(crmUrl ? [`Open in CRM: ${crmUrl}`] : []),
		"",
		...contactRows.map(([k, v]) => `${k}: ${v}`),
		...(vehicle
			? [
					"",
					"Vehicle:",
					...vehicleRows.map(([k, v]) => `${k}: ${v}`),
					vehicle.url,
				]
			: []),
		...(extras.length
			? ["", "Details:", ...extras.map(([k, v]) => `${k}: ${v}`)]
			: []),
		...(photoCount > 0
			? [
					"",
					`Photos (${photoCount}):`,
					...photoLinks,
					"Links expire in 7 days. Originals remain available in Admin → CRM.",
				]
			: []),
		...(lead.message ? ["", "Message:", lead.message] : []),
	].join("\n");

	return { subject, html, text };
}

/** New-lead alert to the dealership (PRD LD-03). */
export async function sendDealerLeadNotification(
	args: DealerLeadEmailArgs & { to: string[] },
): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const { subject, html, text } = renderDealerLeadNotificationEmail(args);

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: args.to,
			replyTo: args.lead.email,
			subject,
			html,
			text,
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

/* ---------- 2. Customer Enquiry Confirmation (PRD LD-04) ---------- */

export interface CustomerAutoReplyArgs {
	lead: Lead;
	reference: string;
	vehicle: LeadVehicleSnapshot | null;
}

export function renderCustomerLeadAutoReplyEmail(args: CustomerAutoReplyArgs): {
	subject: string;
	html: string;
	text: string;
} {
	const { lead, reference, vehicle } = args;
	const greeting = helloGreeting(lead.name);
	const copy = CUSTOMER_HEADLINE[lead.type];

	const subject = headerSafe(
		vehicle
			? `${copy.title} — ${vehicle.title} · ${site.name}`
			: `${copy.title} — ${site.name}`,
	);

	const summaryRows: [string, string][] = [];
	if (vehicle) {
		summaryRows.push(["Vehicle", vehicle.title]);
		summaryRows.push(["Stock #", vehicle.stock]);
		if (vehicle.price > 0)
			summaryRows.push(["Listed price", money(vehicle.price)]);
	}
	if (lead.preferredDate || lead.preferredTime) {
		summaryRows.push([
			"Requested time",
			[lead.preferredDate, lead.preferredTime].filter(Boolean).join(" · "),
		]);
	}
	if (lead.offerAmount) {
		summaryRows.push(["Your offer", money(lead.offerAmount)]);
	}
	if (lead.customerVehicle) {
		const c = lead.customerVehicle;
		summaryRows.push([
			"Your vehicle",
			`${c.year} ${c.make} ${c.model} · ${c.mileage.toLocaleString()} mi`,
		]);
	}
	if (lead.wantedVehicle) {
		const w = lead.wantedVehicle;
		const wanted = [w.make, w.model].filter(Boolean).join(" ");
		if (wanted) summaryRows.push(["Looking for", wanted]);
		if (w.maxBudget) summaryRows.push(["Budget", w.maxBudget]);
	}
	summaryRows.push(["Reference", reference]);

	const ctaButtons = [
		vehicle ? emailButton("View vehicle listing", vehicle.url, "dark") : "",
		site.phone && site.tel
			? emailButton(`Call ${site.phone}`, `tel:${site.tel}`, "outline")
			: "",
	]
		.filter(Boolean)
		.join("&nbsp;&nbsp;");

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(greeting)}</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#27272A;">
	Thank you for reaching out to ${esc(site.name)}. ${esc(copy.nextStep)}
</p>

${calloutCard(kvTable(summaryRows))}

${ctaButtons ? `<p style="margin:22px 0 18px;line-height:2.4;">${ctaButtons}</p>` : ""}

<p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#52525B;">
	${
		site.phone
			? `Have a quick question in the meantime? Reply directly to this email or call us at <a href="tel:${esc(site.tel ?? site.phone)}" style="color:#0A0A0A;font-weight:600;text-decoration:none;">${esc(site.phone)}</a>.`
			: "Have a quick question in the meantime? Simply reply directly to this email."
	}
</p>`;

	const html = renderEmailShell({
		preheader: `Reference ${reference} · ${copy.nextStep}`,
		headerStyle: "banner",
		eyebrow: copy.eyebrow,
		title: copy.title,
		bodyHtml,
		showDealershipFooter: true,
	});

	const text = [
		greeting,
		"",
		`Thank you for reaching out to ${site.name}. ${copy.nextStep}`,
		"",
		...summaryRows.map(([k, v]) => `${k}: ${v}`),
		...(vehicle ? [`Listing: ${vehicle.url}`] : []),
		"",
		site.phone
			? `Need a faster answer? Reply to this email or call us at ${site.phone}.`
			: "Need a faster answer? Reply directly to this email.",
		"",
		`${site.name}`,
		fullAddress,
		`Directions: ${site.mapsDirections}`,
	].join("\n");

	return { subject, html, text };
}

/** Confirmation to the customer (PRD LD-04). */
export async function sendCustomerLeadAutoReply(
	args: CustomerAutoReplyArgs & { replyTo: string | undefined },
): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const { subject, html, text } = renderCustomerLeadAutoReplyEmail(args);

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [args.lead.email],
			replyTo: args.replyTo,
			subject,
			html,
			text,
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

/* ---------- 3. Appointment / Test-Drive Confirmation ---------- */

export interface AppointmentEmailArgs {
	name: string;
	vehicleTitle: string | null;
	when: string;
}

export function renderAppointmentConfirmationEmail(
	args: AppointmentEmailArgs,
): {
	subject: string;
	html: string;
	text: string;
} {
	const greeting = helloGreeting(args.name);
	const what = args.vehicleTitle
		? `your test drive of the ${args.vehicleTitle}`
		: "your showroom visit";

	const subject = headerSafe(
		args.vehicleTitle
			? `Appointment confirmed — ${args.vehicleTitle} · ${site.name}`
			: `Your appointment is confirmed — ${site.name}`,
	);

	const rows: [string, string][] = [
		["Date & time", args.when],
		...(args.vehicleTitle
			? ([["Vehicle", args.vehicleTitle]] as [string, string][])
			: []),
		["Location", `${site.name}, ${fullAddress}`],
		["What to bring", "A valid driver's license"],
	];

	const buttons = [
		emailButton("Get directions", site.mapsDirections, "dark"),
		site.phone && site.tel
			? emailButton(`Call ${site.phone}`, `tel:${site.tel}`, "outline")
			: "",
	]
		.filter(Boolean)
		.join("&nbsp;&nbsp;");

	const phoneNote = site.phone
		? `Need to adjust the time? Reply to this email or call or text us at ${site.phone}.`
		: "Need to adjust the time? Simply reply to this email and we will update it for you.";

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(greeting)}</p>
<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#27272A;">
	We have confirmed ${esc(what)}. Here are the details for your visit:
</p>

${calloutCard(kvTable(rows))}

<p style="margin:22px 0 18px;line-height:2.4;">${buttons}</p>

<p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#52525B;">${esc(phoneNote)}</p>`;

	const html = renderEmailShell({
		preheader: `Confirmed for ${args.when} at ${fullAddress}.`,
		headerStyle: "banner",
		eyebrow: "Appointment confirmed",
		title: args.vehicleTitle
			? "Your test drive is booked"
			: "Your visit is confirmed",
		bodyHtml,
		showDealershipFooter: true,
	});

	const text = [
		greeting,
		"",
		`We have confirmed ${what}.`,
		"",
		...rows.map(([k, v]) => `${k}: ${v}`),
		`Directions: ${site.mapsDirections}`,
		"",
		phoneNote,
		"",
		site.name,
	].join("\n");

	return { subject, html, text };
}

/** CRM: tells the customer their test drive is booked (sent only when the dealer ticks the box). */
export async function sendAppointmentConfirmation(
	args: AppointmentEmailArgs & { to: string; replyTo?: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const { subject, html, text } = renderAppointmentConfirmationEmail(args);

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [args.to],
			replyTo: args.replyTo,
			subject,
			html,
			text,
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
