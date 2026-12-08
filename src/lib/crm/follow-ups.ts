import type { AdminLead, LeadStatus } from "#/types/lead";
import { dealerDayStart, zonedParts, zonedTime } from "./time";

/** Leads still being worked (not won or lost). */
export function isOpenStatus(status: LeadStatus): boolean {
	return status !== "sold" && status !== "lost";
}

export type FollowUpState = "overdue" | "today" | "upcoming";

/**
 * Where a lead's follow-up stands in the dealer's day.
 * Overdue = an earlier day; Today = any time today (even if the hour has passed).
 */
export function followUpState(
	lead: Pick<AdminLead, "nextFollowUpAt" | "status">,
	now = new Date(),
): FollowUpState | null {
	if (!lead.nextFollowUpAt || !isOpenStatus(lead.status)) return null;
	const at = Date.parse(lead.nextFollowUpAt);
	if (Number.isNaN(at)) return null;
	if (at < dealerDayStart(now).getTime()) return "overdue";
	if (at < dealerDayStart(now, 1).getTime()) return "today";
	return "upcoming";
}

export function isFollowUpDue(
	lead: Pick<AdminLead, "nextFollowUpAt" | "status">,
	now = new Date(),
): boolean {
	const s = followUpState(lead, now);
	return s === "overdue" || s === "today";
}

/** New lead nobody has contacted yet: how long it has waited (ms), else null. */
export function waitingMs(
	lead: Pick<AdminLead, "status" | "firstContactedAt" | "createdAt">,
	now = new Date(),
): number | null {
	if (lead.status !== "new" || lead.firstContactedAt) return null;
	const created = Date.parse(lead.createdAt);
	return Number.isNaN(created) ? null : Math.max(0, now.getTime() - created);
}

/** Minutes from enquiry to first contact, or null if never contacted. */
export function firstResponseMinutes(
	lead: Pick<AdminLead, "firstContactedAt" | "createdAt">,
): number | null {
	if (!lead.firstContactedAt) return null;
	const diff = Date.parse(lead.firstContactedAt) - Date.parse(lead.createdAt);
	return Number.isNaN(diff) ? null : Math.max(0, Math.round(diff / 60_000));
}

export const FOLLOW_UP_PICKS = [
	{ id: "today", label: "Later today" },
	{ id: "tomorrow", label: "Tomorrow" },
	{ id: "3d", label: "In 3 days" },
	{ id: "week", label: "Next week" },
] as const;
export type FollowUpPick = (typeof FOLLOW_UP_PICKS)[number]["id"];

/**
 * Quick-pick reminder times in dealer time. "Later today" = 5 PM, or 2 hours from now
 * if it's already past 3 PM. The others land at 10 AM; "Next week" is next Monday.
 */
export function followUpPickTime(pick: FollowUpPick, now = new Date()): Date {
	const p = zonedParts(now);
	const at = (addDays: number, hour: number) => {
		const d = new Date(Date.UTC(p.year, p.month - 1, p.day + addDays));
		return zonedTime(
			d.getUTCFullYear(),
			d.getUTCMonth() + 1,
			d.getUTCDate(),
			hour,
		);
	};
	switch (pick) {
		case "today":
			return p.hour < 15 ? at(0, 17) : new Date(now.getTime() + 2 * 3_600_000);
		case "tomorrow":
			return at(1, 10);
		case "3d":
			return at(3, 10);
		case "week": {
			const toMonday = (8 - p.weekday) % 7 || 7;
			return at(toMonday, 10);
		}
	}
}
