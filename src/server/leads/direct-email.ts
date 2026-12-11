import { money } from "#/lib/format";
import {
	FALLBACK_LOCATION,
	locationFullAddress,
	type VehicleLocation,
} from "#/lib/locations";
import { site } from "#/lib/site";
import {
	calloutCard,
	emailButton,
	esc,
	headerSafe,
	renderEmailShell,
} from "#/server/email/layout";

const SSN_PATTERN = /\b\d{3}-\d{2}-\d{4}\b/;

/** PRD FS-01 / FS-02 guard: block SSN-like numbers in outbound dealer emails. */
export function containsBlockedSensitiveData(text: string): boolean {
	return SSN_PATTERN.test(text);
}

export interface DirectLeadEmailInput {
	subject: string;
	body: string;
	staffName: string;
	vehicle?: {
		title: string;
		stock: string;
		price: number;
		url: string;
	} | null;
	includeVehicleCard?: boolean;
	location?: VehicleLocation | null;
}

export function renderDirectLeadEmail(input: DirectLeadEmailInput): {
	subject: string;
	html: string;
	text: string;
} {
	const loc = input.location ?? FALLBACK_LOCATION;
	const subject = headerSafe(input.subject.trim());
	const paragraphs = input.body
		.trim()
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean);

	const bodyParagraphsHtml = paragraphs
		.map(
			(p) =>
				`<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(p).replace(/\n/g, "<br />")}</p>`,
		)
		.join("\n");

	const vehicleCardHtml =
		input.includeVehicleCard && input.vehicle
			? calloutCard(
					`<p style="margin:0 0 4px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#71717A;">Vehicle of interest</p>
<p style="margin:0 0 4px;font-size:16px;font-weight:600;color:#0A0A0A;">${esc(input.vehicle.title)}</p>
<p style="margin:0 0 12px;font-size:13px;color:#52525B;">Stock ${esc(input.vehicle.stock)}${input.vehicle.price > 0 ? ` &nbsp;·&nbsp; ${esc(money(input.vehicle.price))}` : ""}</p>
${emailButton("View vehicle", input.vehicle.url, "dark")}`,
				)
			: "";

	const signatureHtml = `<p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#27272A;">
	<strong>${esc(input.staffName)}</strong><br />
	${esc(loc.name || site.name)}${loc.phone ? ` &nbsp;·&nbsp; ${esc(loc.phone)}` : ""}
</p>`;

	const html = renderEmailShell({
		preheader: paragraphs[0]?.slice(0, 120) ?? subject,
		headerStyle: "compact",
		headerTag: loc.name || site.name,
		eyebrow: "Direct message",
		title: subject,
		bodyHtml: `${bodyParagraphsHtml}${vehicleCardHtml}${signatureHtml}`,
		footerNote: `Reply directly to this email to reach ${input.staffName} at ${loc.name || site.name}.`,
		showDealershipFooter: true,
	});

	const textLines = [
		input.body.trim(),
		"",
		...(input.includeVehicleCard && input.vehicle
			? [
					`Vehicle: ${input.vehicle.title} (Stock ${input.vehicle.stock}${input.vehicle.price > 0 ? `, ${money(input.vehicle.price)}` : ""})`,
					input.vehicle.url,
					"",
				]
			: []),
		`${input.staffName}`,
		`${loc.name || site.name}`,
		locationFullAddress(loc),
		...(loc.phone ? [loc.phone] : []),
	];

	return { subject, html, text: textLines.join("\n") };
}
