import { money } from "#/lib/format";
import { LEAD_LABELS, type Lead } from "#/lib/leads";
import { site } from "#/lib/site";
import { getResend } from "#/server/auth/email";
import { getServerEnv } from "#/server/env";

import type { LeadVehicleSnapshot } from "./adf";

export type { LeadVehicleSnapshot };

function esc(value: unknown): string {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/** Strip characters that could break an email header. */
function headerSafe(value: string): string {
	return value.replace(/[\r\n]+/g, " ").slice(0, 160);
}

function shortName(name: string): string {
	const parts = name.trim().split(/\s+/);
	if (parts.length < 2) return parts[0] ?? "";
	return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

/** Human-readable rows for the type-specific answers. */
function detailRows(lead: Lead): [string, string][] {
	const rows: [string, string][] = [];
	if (lead.preferredDate || lead.preferredTime) {
		rows.push([
			"Preferred time",
			[lead.preferredDate, lead.preferredTime].filter(Boolean).join(" "),
		]);
	}
	if (lead.offerAmount) rows.push(["Offer", money(lead.offerAmount)]);
	if (lead.monthlyBudget)
		rows.push(["Monthly budget", `${money(lead.monthlyBudget)}/mo`]);
	if (lead.downPayment) rows.push(["Down payment", lead.downPayment]);
	if (lead.creditRange) rows.push(["Credit", lead.creditRange]);
	if (lead.hasTrade !== undefined)
		rows.push(["Has a trade-in", lead.hasTrade ? "Yes" : "No"]);
	if (lead.needsFinance !== undefined)
		rows.push(["Needs financing", lead.needsFinance ? "Yes" : "No"]);
	if (lead.subject) rows.push(["Subject", lead.subject]);
	const c = lead.customerVehicle;
	if (c) {
		rows.push([
			"Their car",
			`${c.year} ${c.make} ${c.model}, ${c.mileage.toLocaleString()} mi, ${c.condition}`,
		]);
		if (c.vin) rows.push(["Their VIN", c.vin]);
		if (c.askingPrice) rows.push(["Asking", money(c.askingPrice)]);
		if (c.flags.length) rows.push(["Notes", c.flags.join(", ")]);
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

function table(rows: [string, string][]): string {
	return rows
		.map(
			([k, v]) =>
				`<tr><td style="padding:6px 12px 6px 0;color:#737373;white-space:nowrap;vertical-align:top;">${esc(k)}</td><td style="padding:6px 0;color:#111;">${esc(v)}</td></tr>`,
		)
		.join("");
}

/** New-lead alert to the dealership (PRD LD-03). */
export async function sendDealerLeadNotification(args: {
	to: string[];
	lead: Lead;
	reference: string;
	vehicle: LeadVehicleSnapshot | null;
	sourceUrl: string;
	/** Lead id, for a direct "Open in CRM" link. */
	leadId?: string;
	/** Signed links to the customer's photos (expire after a week). */
	photoLinks?: string[];
	photoCount?: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	const { lead, reference, vehicle } = args;
	const crmUrl = args.leadId
		? `${site.url}/admin/crm/leads?lead=${encodeURIComponent(args.leadId)}`
		: "";
	const photoLinks = args.photoLinks ?? [];
	const photoCount = args.photoCount ?? 0;
	const photoLinksHtml = photoLinks
		.map(
			(u, i) =>
				`<a href="${esc(u)}" style="display:inline-block;margin:0 10px 6px 0;">Photo ${i + 1}</a>`,
		)
		.join("");
	const photosHtml =
		photoCount === 0
			? ""
			: `<h2 style="margin:20px 0 8px;font-size:15px;color:#111;">Photos (${photoCount})</h2>` +
				(photoLinks.length > 0
					? `<p style="margin:0 0 6px;">${photoLinksHtml}</p><p style="margin:0;font-size:12px;color:#737373;">These links expire in 7 days. The photos are always in Admin → CRM.</p>`
					: `<p style="margin:0;">View them in Admin → CRM.</p>`);
	const { RESEND_FROM } = getServerEnv();
	const label = LEAD_LABELS[lead.type];
	const subject = headerSafe(
		[
			`New lead: ${label}`,
			vehicle ? `${vehicle.title} (Stk ${vehicle.stock})` : null,
			shortName(lead.name),
		]
			.filter(Boolean)
			.join(" – "),
	);

	const contactRows: [string, string][] = [
		["Name", lead.name],
		["Phone", lead.phone],
		["Email", lead.email],
		["Prefers", lead.contactPreference],
		["Texts OK", lead.smsConsent ? "Yes" : "No"],
	];
	const vehicleRows: [string, string][] = vehicle
		? [
				["Vehicle", vehicle.title],
				["Stock", vehicle.stock],
				["VIN", vehicle.vin || "—"],
				["Price at enquiry", money(vehicle.price)],
			]
		: [];

	const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Inter,-apple-system,'Segoe UI',sans-serif;font-size:14px;">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e5e5;border-radius:10px;padding:24px;">
<p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#737373;">${esc(site.name)} · ${esc(reference)}</p>
<h1 style="margin:0 0 16px;font-size:20px;color:#111;">${esc(label)}</h1>
${crmUrl ? `<p style="margin:0 0 16px;"><a href="${esc(crmUrl)}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:8px 14px;border-radius:6px;">Open in CRM</a></p>` : ""}
<table style="border-collapse:collapse;">${table(contactRows)}</table>
${vehicle ? `<h2 style="margin:20px 0 8px;font-size:15px;color:#111;">Vehicle</h2><table style="border-collapse:collapse;">${table(vehicleRows)}</table><p style="margin:8px 0 0;"><a href="${esc(vehicle.url)}">Open the listing</a></p>` : ""}
${detailRows(lead).length ? `<h2 style="margin:20px 0 8px;font-size:15px;color:#111;">Details</h2><table style="border-collapse:collapse;">${table(detailRows(lead))}</table>` : ""}
${photosHtml}
${lead.message ? `<h2 style="margin:20px 0 8px;font-size:15px;color:#111;">Message</h2><p style="margin:0;white-space:pre-wrap;color:#111;">${esc(lead.message)}</p>` : ""}
<p style="margin:20px 0 0;font-size:12px;color:#737373;">Sent from ${esc(args.sourceUrl || site.url)}. Reply to this email to answer the customer directly. All leads are in Admin → CRM.</p>
</div></body></html>`;

	const text = [
		`${label} (${reference})`,
		...(crmUrl ? [`Open in CRM: ${crmUrl}`] : []),
		"",
		...contactRows.map(([k, v]) => `${k}: ${v}`),
		...(vehicle
			? ["", ...vehicleRows.map(([k, v]) => `${k}: ${v}`), vehicle.url]
			: []),
		...(detailRows(lead).length
			? ["", ...detailRows(lead).map(([k, v]) => `${k}: ${v}`)]
			: []),
		...(photoCount > 0
			? [
					"",
					`Photos (${photoCount}):`,
					...photoLinks,
					"Links expire in 7 days. Photos are also in Admin → CRM.",
				]
			: []),
		...(lead.message ? ["", "Message:", lead.message] : []),
	].join("\n");

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: args.to,
			replyTo: lead.email,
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

/** Confirmation to the customer (PRD LD-04). */
export async function sendCustomerLeadAutoReply(args: {
	lead: Lead;
	reference: string;
	vehicle: LeadVehicleSnapshot | null;
	replyTo: string | undefined;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	const { lead, reference, vehicle } = args;
	const { RESEND_FROM } = getServerEnv();
	const first = lead.name.trim().split(/\s+/)[0] ?? "";
	const about = vehicle ? ` about the ${vehicle.title}` : "";
	const phoneLine = site.phone
		? `If it's urgent, call us on ${site.phone}.`
		: "";

	const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Inter,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e5e5;border-radius:10px;padding:24px;color:#111;">
<p style="margin:0 0 12px;">Hi ${esc(first)},</p>
<p style="margin:0 0 12px;">Thanks for getting in touch with ${esc(site.name)}. We've received your request${esc(about)} and a member of our team will reply soon, usually within one business day.</p>
${phoneLine ? `<p style="margin:0 0 12px;">${esc(phoneLine)}</p>` : ""}
<p style="margin:0 0 12px;color:#737373;font-size:13px;">Your reference: ${esc(reference)}</p>
<p style="margin:0;">${esc(site.name)}<br/>${esc(site.address.street)}, ${esc(site.address.city)}, ${esc(site.address.region)}</p>
</div></body></html>`;
	const text = `Hi ${first},\n\nThanks for getting in touch with ${site.name}. We've received your request${about} and a member of our team will reply soon, usually within one business day.\n${phoneLine}\n\nYour reference: ${reference}\n\n${site.name}`;

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [lead.email],
			replyTo: args.replyTo,
			subject: headerSafe(`We received your request – ${site.name}`),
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

/** CRM: tells the customer their test drive is booked (sent only when the dealer ticks the box). */
export async function sendAppointmentConfirmation(args: {
	to: string;
	name: string;
	vehicleTitle: string | null;
	when: string;
	replyTo?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const first = args.name.trim().split(/\s+/)[0] ?? "";
	const what = args.vehicleTitle
		? `your test drive of the ${args.vehicleTitle}`
		: "your visit";
	const address = `${site.address.street}, ${site.address.city}, ${site.address.region} ${site.address.postalCode}`;
	const phoneLine = site.phone
		? `Need to change the time? Call or text us on ${site.phone}.`
		: "Need to change the time? Just reply to this email.";
	const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Inter,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e5e5e5;border-radius:10px;padding:24px;color:#111;">
<p style="margin:0 0 12px;">Hi ${esc(first)},</p>
<p style="margin:0 0 12px;">You're booked: ${esc(what)} on <strong>${esc(args.when)}</strong>.</p>
<p style="margin:0 0 12px;">Where: ${esc(site.name)}, ${esc(address)} (<a href="${esc(site.mapsDirections)}">directions</a>)<br/>Please bring a valid driver's licence.</p>
<p style="margin:0 0 12px;">${esc(phoneLine)}</p>
<p style="margin:0;">${esc(site.name)}</p>
</div></body></html>`;
	const text = `Hi ${first},

You're booked: ${what} on ${args.when}.

Where: ${site.name}, ${address}
Directions: ${site.mapsDirections}
Please bring a valid driver's licence.

${phoneLine}

${site.name}`;
	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [args.to],
			replyTo: args.replyTo,
			subject: headerSafe(`Your test drive is booked – ${site.name}`),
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
