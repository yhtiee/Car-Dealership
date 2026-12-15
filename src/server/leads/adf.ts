import { LEAD_LABELS, type Lead } from "#/lib/leads";
import {
	FALLBACK_LOCATION,
	locationFullAddress,
	locationStreetLine,
	type VehicleLocation,
} from "#/lib/locations";
import { site } from "#/lib/site";

/**
 * Pure builders for the CRM hand-off (PRD LD-07). No I/O here, so they are unit-tested.
 * ADF (Auto-lead Data Format) 1.0 is the XML most dealer CRMs read from a lead inbox.
 */

export interface LeadVehicleSnapshot {
	stock: string;
	vin: string;
	title: string;
	price: number;
	url: string;
	/** Added 2026-12-08; older leads only have the fields above. */
	id?: number;
	year?: number;
	make?: string;
	model?: string;
	trim?: string;
}

export interface CrmLeadContext {
	lead: Lead;
	reference: string;
	createdAt: Date;
	vehicle: LeadVehicleSnapshot | null;
	/** Dealership lot handling this lead (defaults to primary site location). */
	location?: VehicleLocation | null;
}

export function xmlEscape(value: unknown): string {
	return (
		String(value ?? "")
			// Characters XML 1.0 forbids outright.
			// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
			.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&apos;")
	);
}

function splitName(name: string): { first: string; last: string } {
	const parts = name.trim().split(/\s+/);
	return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

/** Everything the CRM can't hold in a structured field, as readable lines. */
export function leadCommentLines(lead: Lead, reference: string): string[] {
	const lines = [`${LEAD_LABELS[lead.type]} (ref ${reference})`];
	if (lead.subject) lines.push(`Topic: ${lead.subject}`);
	if (lead.preferredDate || lead.preferredTime)
		lines.push(
			`Preferred test drive: ${[lead.preferredDate, lead.preferredTime].filter(Boolean).join(" ")}`,
		);
	if (lead.offerAmount) lines.push(`Offer: $${lead.offerAmount}`);
	if (lead.creditRange)
		lines.push(`Credit (self-reported): ${lead.creditRange}`);
	if (lead.downPayment) lines.push(`Down payment: ${lead.downPayment}`);
	if (lead.monthlyBudget) lines.push(`Monthly budget: $${lead.monthlyBudget}`);
	if (lead.hasTrade !== undefined)
		lines.push(`Has a trade-in: ${lead.hasTrade ? "yes" : "no"}`);
	if (lead.needsFinance !== undefined)
		lines.push(`Needs financing: ${lead.needsFinance ? "yes" : "no"}`);
	const w = lead.wantedVehicle;
	if (w) {
		const want = [
			w.yearMin ? `${w.yearMin}+` : "",
			w.make,
			w.model,
			w.bodyStyle,
		]
			.filter(Boolean)
			.join(" ");
		lines.push(`Looking for: ${want || "any"}`);
		if (w.maxBudget) lines.push(`Budget up to: ${w.maxBudget}`);
		if (w.maxMileage) lines.push(`Mileage up to: ${w.maxMileage}`);
		if (w.timeframe) lines.push(`Timeframe: ${w.timeframe}`);
	}
	const c = lead.customerVehicle;
	if (c) {
		lines.push(`Customer's car condition: ${c.condition}`);
		if (c.flags.length) lines.push(`Customer says: ${c.flags.join(", ")}`);
		if (c.askingPrice) lines.push(`Asking price: $${c.askingPrice}`);
		if (c.photoCount) lines.push(`Photos: ${c.photoCount} (see Admin → CRM)`);
	}
	lines.push(
		`Prefers: ${lead.contactPreference}. Texts OK: ${lead.smsConsent ? "yes" : "no"}.`,
	);
	if (lead.message) lines.push("", lead.message);
	return lines;
}

export function buildAdfXml({
	lead,
	reference,
	createdAt,
	vehicle,
	location,
}: CrmLeadContext): string {
	const loc = location ?? FALLBACK_LOCATION;
	const vendorName = loc.name || site.name;
	const vendorPhone = loc.phone || site.phone;
	const x = xmlEscape;
	const { first, last } = splitName(lead.name);
	const tag = (name: string, value: unknown, attrs = "") =>
		value === undefined || value === null || value === ""
			? ""
			: `<${name}${attrs}>${x(value)}</${name}>`;

	const vehicleXml = vehicle
		? [
				`<vehicle interest="buy" status="used">`,
				tag("year", vehicle.year),
				tag("make", vehicle.make),
				tag("model", vehicle.model),
				tag("trim", vehicle.trim),
				tag("vin", vehicle.vin),
				tag("stock", vehicle.stock),
				vehicle.price > 0
					? tag("price", vehicle.price, ` type="asking" currency="USD"`)
					: "",
				tag("comments", `${vehicle.title} ${vehicle.url}`),
				"</vehicle>",
			].join("")
		: "";

	const c = lead.customerVehicle;
	const tradeXml = c
		? [
				`<vehicle interest="${lead.type === "sell" ? "sell" : "trade-in"}" status="used">`,
				tag("year", c.year),
				tag("make", c.make),
				tag("model", c.model),
				tag("vin", c.vin),
				tag("odometer", c.mileage, ` status="original" units="mi"`),
				// ADF conditions: excellent | good | fair | poor.
				tag("condition", c.condition === "rough" ? "poor" : c.condition),
				"</vehicle>",
			].join("")
		: "";

	return [
		`<?xml version="1.0" encoding="UTF-8"?>`,
		`<?adf version="1.0"?>`,
		"<adf>",
		`<prospect status="new">`,
		tag("id", reference, ` sequence="1" source="${x(site.name)}"`),
		tag("requestdate", createdAt.toISOString()),
		vehicleXml,
		tradeXml,
		"<customer>",
		"<contact>",
		tag("name", first, ` part="first"`),
		tag("name", last, ` part="last"`),
		tag("email", lead.email),
		tag("phone", lead.phone, ` type="voice" time="nopreference"`),
		"</contact>",
		tag("comments", leadCommentLines(lead, reference).join("\n")),
		"</customer>",
		"<vendor>",
		tag("vendorname", vendorName),
		"<contact>",
		tag("name", vendorName, ` part="full"`),
		vendorPhone ? tag("phone", vendorPhone, ` type="voice"`) : "",
		"<address>",
		tag("street", locationStreetLine(loc), ` line="1"`),
		tag("city", loc.city),
		tag("regioncode", loc.region),
		tag("postalcode", loc.postalCode),
		tag("country", loc.country),
		"</address>",
		"</contact>",
		"</vendor>",
		"<provider>",
		tag("name", `${site.name} website`, ` part="full"`),
		tag("service", LEAD_LABELS[lead.type]),
		tag("url", site.url),
		"</provider>",
		"</prospect>",
		"</adf>",
	]
		.filter(Boolean)
		.join("\n");
}

/** JSON body for LEAD_WEBHOOK_URL. Stable shape: add fields, never rename. */
export function buildWebhookPayload(
	ctx: CrmLeadContext & {
		attribution?: Lead["attribution"];
	},
) {
	const { lead, reference, createdAt, vehicle } = ctx;
	const {
		type,
		name,
		email,
		phone,
		contactPreference,
		message,
		smsConsent,
		marketingEmailConsent,
		marketingSmsConsent,
		attribution: _a,
		consent: _c,
		website: _w,
		stock: _s,
		...details
	} = lead;
	if (details.customerVehicle) {
		// Photo paths are private storage keys; the CRM gets the count only.
		const { photos: _p, ...car } = details.customerVehicle;
		details.customerVehicle = { ...car, photos: [] };
	}
	const loc = ctx.location ?? FALLBACK_LOCATION;
	return {
		event: "lead.created" as const,
		version: 1,
		reference,
		type,
		typeLabel: LEAD_LABELS[type],
		createdAt: createdAt.toISOString(),
		dealer: {
			name: loc.name || site.name,
			code: loc.code,
			address: locationFullAddress(loc),
			url: site.url,
		},
		customer: {
			name,
			email,
			phone,
			contactPreference,
			smsConsent,
			marketingEmailConsent,
			marketingSmsConsent,
		},
		message,
		vehicle,
		details,
		attribution: ctx.attribution ?? null,
	};
}
