import { Link } from "@tanstack/react-router";
import { CONSENT_TEXT } from "#/lib/leads";

/**
 * Separate, optional and unchecked marketing consents (email / SMS). Never required:
 * the form submits without them and buying a vehicle never depends on them.
 */
export function MarketingConsents({
	email,
	sms,
	onEmail,
	onSms,
}: {
	email: boolean;
	sms: boolean;
	onEmail: (checked: boolean) => void;
	onSms: (checked: boolean) => void;
}) {
	return (
		<fieldset className="grid gap-2.5 rounded-md border border-dashed p-3.5">
			<legend className="px-1 text-xs font-semibold text-muted-foreground">
				Marketing (optional)
			</legend>
			<label className="flex cursor-pointer items-start gap-3 text-sm leading-normal text-text-2">
				<input
					type="checkbox"
					className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
					checked={email}
					onChange={(e) => onEmail(e.target.checked)}
				/>
				{CONSENT_TEXT.marketingEmail}
			</label>
			<label className="flex cursor-pointer items-start gap-3 text-sm leading-normal text-text-2">
				<input
					type="checkbox"
					className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
					checked={sms}
					onChange={(e) => onSms(e.target.checked)}
				/>
				{CONSENT_TEXT.marketingSms}
			</label>
			<p className="text-xs text-muted-foreground">
				See our{" "}
				<Link to="/privacy-policy" className="underline underline-offset-2">
					Privacy Policy
				</Link>
				.
			</p>
		</fieldset>
	);
}
