import { Resend } from "resend";
import { site } from "#/lib/site";
import {
	emailButton,
	esc,
	headerSafe,
	helloGreeting,
	renderEmailShell,
} from "#/server/email/layout";
import { getServerEnv } from "#/server/env";

let resendClient: Resend | null = null;

export function getResend(): Resend {
	if (!resendClient) {
		const { RESEND_API_KEY } = getServerEnv();
		resendClient = new Resend(RESEND_API_KEY);
	}
	return resendClient;
}

export function renderAdminOtpEmail({
	code,
	purpose,
	actionLabel,
}: {
	code: string;
	purpose: "login" | "step_up";
	actionLabel?: string;
}): { subject: string; html: string; text: string } {
	const formatted = `${code.slice(0, 3)} ${code.slice(3)}`;
	const subject = headerSafe(
		purpose === "login"
			? `${formatted} — Your ${site.name} Admin sign-in code`
			: `${formatted} — ${site.name} security verification code`,
	);
	const title =
		purpose === "login"
			? "Sign-in verification code"
			: (actionLabel ?? "Confirm sensitive admin action");

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(helloGreeting())}</p>
<p style="margin:0 0 20px;font-size:15px;line-height:1.65;color:#27272A;">
	Enter the 6-digit verification code below to continue. For your security, this code expires in <strong>5 minutes</strong> and can only be used once.
</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;border-collapse:collapse;background:#0A0A0A;border:1px solid #27272A;border-radius:10px;">
	<tr>
		<td align="center" style="padding:22px 16px;font-family:'SFMono-Regular',Menlo,Monaco,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:0.24em;color:#FAFAFA;font-variant-numeric:tabular-nums;">
			${esc(formatted)}
		</td>
	</tr>
</table>

<p style="margin:0;font-size:13px;line-height:1.6;color:#71717A;">
	If you did not request this code, you can safely ignore this email and consider updating your admin password in Settings.
</p>`;

	const html = renderEmailShell({
		preheader: `Your verification code is ${formatted}. Expires in 5 minutes.`,
		headerStyle: "compact",
		headerTag: "Admin security",
		eyebrow:
			purpose === "login"
				? "Two-factor authentication"
				: "Step-up verification",
		title,
		bodyHtml,
		footerNote:
			"Never share this code with anyone. Auto Royal staff will never ask you for a verification code.",
		showDealershipFooter: false,
	});

	const text = [
		helloGreeting(),
		"",
		`${title}`,
		"",
		`Your 6-digit verification code: ${formatted}`,
		"",
		"This code expires in 5 minutes and can only be used once.",
		"If you did not request this code, ignore this email and consider updating your admin password.",
	].join("\n");

	return { subject, html, text };
}

export async function sendAdminOtpEmail({
	to,
	code,
	purpose,
	actionLabel,
}: {
	to: string;
	code: string;
	purpose: "login" | "step_up";
	actionLabel?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const { subject, html, text } = renderAdminOtpEmail({
		code,
		purpose,
		actionLabel,
	});

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [to],
			subject,
			html,
			text,
		});
		if (error) {
			console.error("[resend] Failed to send OTP email:", error);
			return {
				ok: false,
				error:
					error.message ||
					"Failed to send verification email. Verify your sender domain in Resend.",
			};
		}
		return { ok: true };
	} catch (err) {
		const msg = err instanceof Error ? err.message : "Email delivery error";
		console.error("[resend] Exception sending OTP email:", err);
		return { ok: false, error: msg };
	}
}

export async function sendStaffInviteEmail({
	to,
	inviteeName,
	inviterName,
	roleLabel,
	acceptUrl,
}: {
	to: string;
	inviteeName: string;
	inviterName: string;
	roleLabel: string;
	acceptUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
	const { RESEND_FROM } = getServerEnv();
	const subject = headerSafe(
		`You're invited to ${site.name} Admin (${roleLabel})`,
	);

	const bodyHtml = `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#18181B;">${esc(helloGreeting(inviteeName))}</p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#27272A;">
	<strong>${esc(inviterName)}</strong> invited you to join <strong>${esc(site.name)} Admin</strong> as <strong>${esc(roleLabel)}</strong>.
</p>
<p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#52525B;">
	Click the button below to set your password and activate your account. This invitation link expires in <strong>48 hours</strong> and can only be used once.
</p>
<p style="margin:0 0 22px;">${emailButton("Accept invitation", acceptUrl, "dark")}</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#71717A;word-break:break-all;">
	Or paste this link into your browser: ${esc(acceptUrl)}
</p>`;

	const html = renderEmailShell({
		preheader: `${inviterName} invited you to join ${site.name} Admin as ${roleLabel}.`,
		headerStyle: "compact",
		headerTag: "Team invitation",
		eyebrow: "Auto Royal Admin",
		title: `Join as ${roleLabel}`,
		bodyHtml,
		footerNote:
			"If you weren't expecting this invitation, you can safely ignore this email.",
		showDealershipFooter: false,
	});

	const text = [
		helloGreeting(inviteeName),
		"",
		`${inviterName} invited you to join ${site.name} Admin as ${roleLabel}.`,
		"",
		`Accept your invitation (expires in 48 hours): ${acceptUrl}`,
		"",
		"If you weren't expecting this invitation, you can ignore this email.",
	].join("\n");

	try {
		const { error } = await getResend().emails.send({
			from: RESEND_FROM,
			to: [to],
			subject,
			html,
			text,
		});
		if (error) {
			return {
				ok: false,
				error: error.message || "Failed to send invitation email.",
			};
		}
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : "Email delivery error",
		};
	}
}
