/**
 * Curated set of common disposable / throwaway email domains (PRD §12.3).
 * Used as a weighted spam signal rather than a hard block so real buyers
 * using a privacy alias are never silently dropped without review.
 */
const DISPOSABLE_DOMAINS = new Set([
	"10minutemail.com",
	"10minutemail.net",
	"10minutemail.org",
	"20minutemail.com",
	"bccto.me",
	"burnermail.io",
	"dispostable.com",
	"dropmail.me",
	"emailondeck.com",
	"fakeinbox.com",
	"fakemail.net",
	"getairmail.com",
	"getnada.com",
	"guerrillamail.biz",
	"guerrillamail.com",
	"guerrillamail.de",
	"guerrillamail.info",
	"guerrillamail.net",
	"guerrillamail.org",
	"guerrillamailblock.com",
	"harakirimail.com",
	"inboxkitten.com",
	"jetable.org",
	"mailcatch.com",
	"maildrop.cc",
	"mailinator.com",
	"mailinator.net",
	"mailinator.org",
	"mailnesia.com",
	"mailsac.com",
	"mailtemp.info",
	"mintemail.com",
	"mohmal.com",
	"moakt.com",
	"mytemp.email",
	"nada.email",
	"nada.ltd",
	"nowmymail.com",
	"pokemail.net",
	"putthisinyourspamdatabase.com",
	"sharklasers.com",
	"spam4.me",
	"spambox.us",
	"spamfree24.org",
	"spamgourmet.com",
	"spamhole.com",
	"spaml.com",
	"temp-mail.io",
	"temp-mail.org",
	"tempail.com",
	"tempinbox.com",
	"tempmail.com",
	"tempmail.dev",
	"tempmail.net",
	"tempmailo.com",
	"tempr.email",
	"throwawaymail.com",
	"tmpmail.net",
	"tmpmail.org",
	"trashmail.at",
	"trashmail.com",
	"trashmail.de",
	"trashmail.me",
	"trashmail.net",
	"trashmail.org",
	"wegwerfmail.de",
	"wegwerfmail.net",
	"yopmail.com",
	"yopmail.fr",
	"yopmail.net",
]);

export function emailDomain(email: string): string {
	const at = email.trim().toLowerCase().lastIndexOf("@");
	if (at < 0) return "";
	return email
		.trim()
		.toLowerCase()
		.slice(at + 1);
}

/** True when the email's domain (or parent domain) is a known throwaway mail host. */
export function isDisposableEmail(email: string): boolean {
	const domain = emailDomain(email);
	if (!domain) return false;
	if (DISPOSABLE_DOMAINS.has(domain)) return true;
	const parts = domain.split(".");
	if (parts.length > 2) {
		const root = parts.slice(-2).join(".");
		if (DISPOSABLE_DOMAINS.has(root)) return true;
	}
	return false;
}
