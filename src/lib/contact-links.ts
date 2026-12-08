import { site } from "#/lib/site";
import { trackContactClickFn } from "#/server/leads.functions";

/** Pre-filled text message so the dealer knows which car the customer means (PRD CM-02). */
export function vehicleSmsMessage(
	v: { fullTitle: string; stock: string },
	url: string,
): string {
	return `Hi, I'm interested in the ${v.fullTitle} (Stock ${v.stock}): ${url}`;
}

/**
 * `sms:` link to the business texting number. Opens the phone's default messaging app.
 * `?&body=` works on both iOS (reads `&body`) and Android (reads `?body`).
 */
export function smsHref(body?: string): string {
	return body
		? `sms:${site.sms}?&body=${encodeURIComponent(body)}`
		: `sms:${site.sms}`;
}

/** Record a Call / Text tap about a vehicle. Fire-and-forget: never delays the tap. */
export function trackContact(kind: "call" | "text", stock?: string): void {
	if (!stock) return;
	void trackContactClickFn({ data: { kind, stock } }).catch(() => {});
}
