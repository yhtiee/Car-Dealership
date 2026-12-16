import { getDb } from "#/server/db";
import { adminUsersTable } from "#/server/db/schema";
import { getServerEnv } from "#/server/env";
import { getLocationRowById } from "#/server/locations";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Who gets dealership alert emails (new leads, ended promotions): the location's own
 * notification list, else LEAD_NOTIFY_EMAILS, else every admin user.
 */
export async function dealerNotifyRecipients(
	locationId?: string | null,
): Promise<string[]> {
	if (locationId) {
		const loc = await getLocationRowById(locationId);
		const perLoc = (loc?.leadNotifyEmails ?? [])
			.map((e) => e.trim())
			.filter((e) => EMAIL_RE.test(e));
		if (perLoc.length > 0) return perLoc;
	}
	const configured = getServerEnv()
		.LEAD_NOTIFY_EMAILS.split(",")
		.map((e) => e.trim())
		.filter((e) => EMAIL_RE.test(e));
	if (configured.length > 0) return configured;
	const owners = await getDb()
		.select({ email: adminUsersTable.email })
		.from(adminUsersTable);
	return owners.map((o) => o.email);
}
