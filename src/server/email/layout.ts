import { hoursSummary } from "#/lib/hours";
import { fullAddress, site } from "#/lib/site";

/**
 * Shared editorial email layout system for Auto Royal LLC.
 * Built with table-based primitives and inline styles for consistent rendering
 * across Gmail, Apple Mail, Outlook, and mobile clients.
 *
 * Palette matches web/src/styles.css:
 *   Obsidian: #0A0A0A | Gold accent: #D4AF37 | Gold text on light: #8A6510
 *   Paper canvas: #F4F4F5 | Card: #FFFFFF | Hairline: #E4E4E7 | Ink: #18181B
 */

const FONT_STACK =
	"-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO_STACK =
	"'SFMono-Regular', Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

export function esc(value: unknown): string {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/** Strip line breaks that could inject extra SMTP headers. */
export function headerSafe(value: string): string {
	return value.replace(/[\r\n]+/g, " ").slice(0, 160);
}

/** Always opens with "Hello" (never "Hi"). */
export function helloGreeting(name?: string): string {
	const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
	return first ? `Hello ${first},` : "Hello,";
}

export function bannerImageUrl(): string {
	return `${site.url.replace(/\/$/, "")}/brand/email-banner.jpg`;
}

export function logoOnDarkUrl(): string {
	return `${site.url.replace(/\/$/, "")}/brand/logo-on-dark.png`;
}

/** Key-value spec table with clean hairline dividers and tabular numerals. */
export function kvTable(rows: [string, string][]): string {
	const clean = rows.filter(([, v]) => v.trim().length > 0);
	if (clean.length === 0) return "";
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;width:100%;">
${clean
	.map(
		([label, value], idx) => `<tr>
	<td style="padding:10px 16px 10px 0;${idx > 0 ? "border-top:1px solid #F0F0F2;" : ""}font-family:${FONT_STACK};font-size:13px;line-height:1.45;color:#71717A;white-space:nowrap;vertical-align:top;width:136px;">${esc(label)}</td>
	<td style="padding:10px 0;${idx > 0 ? "border-top:1px solid #F0F0F2;" : ""}font-family:${FONT_STACK};font-size:14px;line-height:1.45;color:#0A0A0A;font-weight:500;vertical-align:top;font-variant-numeric:tabular-nums;">${esc(value)}</td>
</tr>`,
	)
	.join("\n")}
</table>`;
}

/** Section divider with understated uppercase tracking label. */
export function sectionHeading(label: string): string {
	return `<p style="margin:24px 0 8px;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#8A6510;">${esc(label)}</p>`;
}

/** Subtle architectural callout card with a champagne-gold left rule. */
export function calloutCard(innerHtml: string): string {
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0;border-collapse:collapse;background:#FAFAFA;border:1px solid #E4E4E7;border-left:3px solid #D4AF37;border-radius:8px;">
<tr><td style="padding:16px 18px;font-family:${FONT_STACK};font-size:14px;line-height:1.6;color:#18181B;">${innerHtml}</td></tr>
</table>`;
}

/** Primary CTA button (gold or obsidian) that renders cleanly in Outlook & Gmail. */
export function emailButton(
	label: string,
	href: string,
	variant: "dark" | "gold" | "outline" = "dark",
): string {
	const styles =
		variant === "gold"
			? "background:#D4AF37;color:#0A0A0A;border:1px solid #D4AF37;"
			: variant === "outline"
				? "background:#FFFFFF;color:#0A0A0A;border:1px solid #D4D4D8;"
				: "background:#0A0A0A;color:#FAFAFA;border:1px solid #0A0A0A;";
	return `<a href="${esc(href)}" target="_blank" rel="noopener" style="display:inline-block;padding:11px 18px;border-radius:8px;font-family:${FONT_STACK};font-size:14px;font-weight:600;line-height:1.2;text-decoration:none;${styles}">${esc(label)}</a>`;
}

/** Monospace reference pill for quick scanning and phone follow-up. */
export function referencePill(reference: string): string {
	return `<span style="display:inline-block;padding:3px 9px;border-radius:6px;background:#F4F4F5;border:1px solid #E4E4E7;font-family:${MONO_STACK};font-size:12px;font-weight:600;letter-spacing:0.06em;color:#18181B;">${esc(reference)}</span>`;
}

export interface EmailShellOptions {
	/** Hidden inbox preview text shown beside the subject line. */
	preheader: string;
	/** "banner" shows the 600x180 studio banner; "compact" shows the dark obsidian logo bar. */
	headerStyle: "banner" | "compact";
	/** Small uppercase label above the headline (e.g. "Enquiry confirmation"). */
	eyebrow?: string;
	/** Main email headline. */
	title: string;
	/** Optional right-aligned label in compact header mode (e.g. "SECURITY"). */
	headerTag?: string;
	/** Main HTML content inside the white editorial body. */
	bodyHtml: string;
	/** Optional footer note above the dealership signature. */
	footerNote?: string;
	/** Include public showroom address, phone, hours, and directions in the footer. */
	showDealershipFooter?: boolean;
}

export function renderEmailShell(opts: EmailShellOptions): string {
	const safePreheader = esc(opts.preheader);
	const preheaderPad = "&nbsp;&zwnj;".repeat(48);

	const headerHtml =
		opts.headerStyle === "banner"
			? `<tr>
	<td style="padding:0;background:#0A0A0A;line-height:0;font-size:0;">
		<a href="${esc(site.url)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;">
			<img src="${esc(bannerImageUrl())}" alt="${esc(site.name)} — ${esc(site.slogan)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;background:#0A0A0A;color:#D4AF37;font-family:${FONT_STACK};font-size:18px;font-weight:600;" />
		</a>
	</td>
</tr>`
			: `<tr>
	<td style="padding:20px 32px;background:#0A0A0A;border-bottom:2px solid #D4AF37;">
		<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
			<tr>
				<td style="vertical-align:middle;">
					<a href="${esc(site.url)}" target="_blank" rel="noopener" style="display:inline-block;text-decoration:none;">
						<img src="${esc(logoOnDarkUrl())}" alt="${esc(site.name)}" height="24" style="display:block;height:24px;width:auto;border:0;color:#FAFAFA;font-family:${FONT_STACK};font-size:15px;font-weight:700;" />
					</a>
				</td>
				${
					opts.headerTag
						? `<td align="right" style="vertical-align:middle;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#A1A1AA;">${esc(opts.headerTag)}</td>`
						: ""
				}
			</tr>
		</table>
	</td>
</tr>`;

	const dealershipFooter = opts.showDealershipFooter
		? `<p style="margin:0 0 6px;font-family:${FONT_STACK};font-size:13px;font-weight:600;color:#18181B;">${esc(site.name)}</p>
<p style="margin:0 0 8px;font-family:${FONT_STACK};font-size:12px;line-height:1.55;color:#71717A;">
	${esc(fullAddress)}<br />
	${esc(hoursSummary(site.hours))} (Pacific)${site.phone ? ` &nbsp;·&nbsp; <a href="tel:${esc(site.tel ?? site.phone)}" style="color:#52525B;text-decoration:none;">${esc(site.phone)}</a>` : ""}
</p>
<p style="margin:0;font-family:${FONT_STACK};font-size:12px;line-height:1.5;color:#71717A;">
	<a href="${esc(site.url)}" style="color:#8A6510;text-decoration:none;">Website</a>
	&nbsp;·&nbsp;
	<a href="${esc(site.url)}/inventory" style="color:#8A6510;text-decoration:none;">Inventory</a>
	&nbsp;·&nbsp;
	<a href="${esc(site.mapsDirections)}" style="color:#8A6510;text-decoration:none;">Directions</a>
</p>`
		: `<p style="margin:0;font-family:${FONT_STACK};font-size:12px;line-height:1.55;color:#71717A;">${esc(site.name)} &nbsp;·&nbsp; ${esc(site.address.city)}, ${esc(site.address.region)}</p>`;

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width,initial-scale=1" />
	<meta name="x-apple-disable-message-reformatting" />
	<title>${esc(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background:#F4F4F5;-webkit-font-smoothing:antialiased;font-family:${FONT_STACK};color:#18181B;">
	<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#F4F4F5;">${safePreheader}${preheaderPad}</div>
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background:#F4F4F5;border-collapse:collapse;">
		<tr>
			<td align="center" style="padding:28px 14px;">
				<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;overflow:hidden;border-collapse:separate;">
					${headerHtml}
					<tr>
						<td style="padding:32px 32px 28px;">
							${opts.eyebrow ? `<p style="margin:0 0 6px;font-family:${FONT_STACK};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:#8A6510;">${esc(opts.eyebrow)}</p>` : ""}
							<h1 style="margin:0 0 20px;font-family:${FONT_STACK};font-size:22px;font-weight:600;line-height:1.25;letter-spacing:-0.02em;color:#0A0A0A;">${esc(opts.title)}</h1>
							${opts.bodyHtml}
						</td>
					</tr>
					<tr>
						<td style="padding:20px 32px 24px;background:#FAFAFA;border-top:1px solid #E4E4E7;">
							${opts.footerNote ? `<p style="margin:0 0 12px;font-family:${FONT_STACK};font-size:12px;line-height:1.55;color:#71717A;">${opts.footerNote}</p>` : ""}
							${dealershipFooter}
						</td>
					</tr>
				</table>
			</td>
		</tr>
	</table>
</body>
</html>`;
}
