import { site } from "#/lib/site";
import { getResend } from "#/server/auth/email";
import {
	emailButton,
	esc,
	kvTable,
	renderEmailShell,
	sectionHeading,
} from "#/server/email/layout";
import { getServerEnv } from "#/server/env";

export interface EndedPromotion {
	vehicleId: number;
	title: string;
	stock: string;
	offer: string;
	endedAt: Date;
}

const endedLabel = (d: Date) =>
	d.toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "America/Los_Angeles",
	});

/** "Promotions ended" summary for the dealership (one email per expiry run). */
export function renderPromotionsEndedEmail(cars: EndedPromotion[]): {
	subject: string;
	html: string;
	text: string;
} {
	const n = cars.length;
	const subject =
		n === 1 ? `Promotion ended: ${cars[0].title}` : `${n} promotions ended`;
	const base = site.url.replace(/\/$/, "");
	const intro =
		n === 1
			? "This promotion reached its expiry date. It has been removed from the website and the car is back at its regular price."
			: "These promotions reached their expiry date. They have been removed from the website and the cars are back at their regular prices.";

	const body = [
		`<p style="margin:0 0 4px;font-size:15px;line-height:1.6;color:#18181B;">${esc(intro)}</p>`,
		...cars.map(
			(c) =>
				`${sectionHeading(c.title)}${kvTable([
					["Stock", c.stock],
					["Offer", c.offer],
					["Ended", endedLabel(c.endedAt)],
				])}<p style="margin:10px 0 0;">${emailButton(
					"Edit this car",
					`${base}/admin/inventory/${c.vehicleId}`,
					"outline",
				)}</p>`,
		),
	].join("\n");

	const html = renderEmailShell({
		preheader:
			n === 1
				? `${cars[0].title}: "${cars[0].offer}" has ended.`
				: `${n} promotions have ended and were removed from the website.`,
		headerStyle: "compact",
		headerTag: "Inventory",
		eyebrow: "Promotions",
		title: n === 1 ? "A promotion has ended" : `${n} promotions have ended`,
		bodyHtml: body,
		footerNote:
			"You can set a new promotion from the car's Pricing &amp; Status tab in Admin.",
	});

	const text = [
		intro,
		"",
		...cars.map(
			(c) =>
				`${c.title} (${c.stock})\n  Offer: ${c.offer}\n  Ended: ${endedLabel(c.endedAt)}\n  Edit: ${base}/admin/inventory/${c.vehicleId}`,
		),
	].join("\n");

	return { subject, html, text };
}

export async function sendPromotionsEndedEmail(
	to: string[],
	cars: EndedPromotion[],
): Promise<{ ok: true } | { ok: false; error: string }> {
	if (to.length === 0 || cars.length === 0) return { ok: true };
	try {
		const { RESEND_FROM } = getServerEnv();
		const { subject, html, text } = renderPromotionsEndedEmail(cars);
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to,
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
