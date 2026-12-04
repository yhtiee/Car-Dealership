import { Resend } from "resend";
import { getServerEnv } from "#/server/env";

let resendClient: Resend | null = null;

export function getResend(): Resend {
	if (!resendClient) {
		const { RESEND_API_KEY } = getServerEnv();
		resendClient = new Resend(RESEND_API_KEY);
	}
	return resendClient;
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
	const formatted = `${code.slice(0, 3)} ${code.slice(3)}`;
	const subject =
		purpose === "login"
			? `${formatted} — Your Auto Royal Admin Sign-In Code`
			: `${formatted} — Auto Royal Security Confirmation Code`;
	const heading =
		purpose === "login"
			? "Sign-in verification code"
			: (actionLabel ?? "Confirm sensitive admin action");

	const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background:#0a0a0a;color:#fafafa;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <div style="max-width:440px;margin:0 auto;background:#141414;border:1px solid #262626;border-radius:12px;padding:28px;">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#d4af37;font-weight:600;">Auto Royal Admin</p>
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#fafafa;">${heading}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#a3a3a3;">
        Use the 6-digit verification code below to continue. This code expires in 5 minutes.
      </p>
      <div style="background:#0a0a0a;border:1px solid #2e2e2e;border-radius:8px;padding:18px;text-align:center;font-size:30px;font-weight:700;letter-spacing:0.22em;color:#fafafa;">
        ${formatted}
      </div>
      <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#737373;">
        If you did not request this code, ignore this email and consider updating your Auto Royal Admin password.
      </p>
    </div>
  </body>
</html>`.trim();

	const text = `Auto Royal Admin — ${heading}\n\nYour 6-digit verification code: ${formatted}\n\nThis code expires in 5 minutes. If you did not request this code, ignore this email.`;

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
