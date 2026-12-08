import type { Lead } from "#/lib/leads";
import { hmacSha256 } from "#/server/auth/crypto";
import { getResend } from "#/server/auth/email";
import { getServerEnv } from "#/server/env";
import { buildAdfXml, buildWebhookPayload, type CrmLeadContext } from "./adf";

/**
 * CRM hand-off (PRD LD-07): every new lead goes to a JSON webhook and/or an ADF/XML
 * lead inbox, so a CRM can be connected later from env settings alone.
 * Both are off while their env var is empty and never throw.
 */

export type CrmResult =
	| { ok: true; sent: boolean }
	| { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function adfRecipients(): string[] {
	return getServerEnv()
		.LEAD_ADF_EMAILS.split(",")
		.map((e) => e.trim())
		.filter((e) => EMAIL_RE.test(e));
}

async function sendAdfEmail(ctx: CrmLeadContext): Promise<CrmResult> {
	const to = adfRecipients();
	if (to.length === 0) return { ok: true, sent: false };
	try {
		const { RESEND_FROM } = getServerEnv();
		const xml = buildAdfXml(ctx);
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to,
			// CRMs parse the plain-text body; keep it as the bare XML.
			subject: `ADF lead ${ctx.reference}`,
			text: xml,
		});
		if (error)
			return { ok: false, error: `adf: ${error.message || "Resend error"}` };
		return { ok: true, sent: true };
	} catch (err) {
		return {
			ok: false,
			error: `adf: ${err instanceof Error ? err.message : "delivery error"}`,
		};
	}
}

async function postWebhook(
	ctx: CrmLeadContext & { attribution?: Lead["attribution"] },
): Promise<CrmResult> {
	const { LEAD_WEBHOOK_URL, LEAD_WEBHOOK_SECRET } = getServerEnv();
	const url = LEAD_WEBHOOK_URL.trim();
	if (!url) return { ok: true, sent: false };
	if (!/^https:\/\//i.test(url))
		return {
			ok: false,
			error: "webhook: LEAD_WEBHOOK_URL must start with https://",
		};
	const body = JSON.stringify(buildWebhookPayload(ctx));
	const headers: Record<string, string> = {
		"content-type": "application/json",
		"user-agent": "AutoRoyal-Leads/1",
	};
	if (LEAD_WEBHOOK_SECRET)
		headers["x-autoroyal-signature"] =
			`sha256=${hmacSha256(LEAD_WEBHOOK_SECRET, body)}`;
	try {
		const res = await fetch(url, {
			method: "POST",
			headers,
			body,
			signal: AbortSignal.timeout(5000),
		});
		if (!res.ok) return { ok: false, error: `webhook: HTTP ${res.status}` };
		return { ok: true, sent: true };
	} catch (err) {
		return {
			ok: false,
			error: `webhook: ${err instanceof Error ? err.message : "request failed"}`,
		};
	}
}

/** Send to every configured CRM channel. `sent` = at least one channel delivered and none failed. */
export async function deliverLeadToCrm(
	ctx: CrmLeadContext & { attribution?: Lead["attribution"] },
): Promise<{ sent: boolean; errors: string[] }> {
	const results = await Promise.all([postWebhook(ctx), sendAdfEmail(ctx)]);
	const errors = results.flatMap((r) => (r.ok ? [] : [r.error]));
	const delivered = results.some((r) => r.ok && r.sent);
	return { sent: delivered && errors.length === 0, errors };
}

/** True when at least one CRM channel is configured (for the admin status label). */
export function crmConfigured(): boolean {
	const env = getServerEnv();
	return Boolean(env.LEAD_WEBHOOK_URL.trim() || adfRecipients().length);
}
