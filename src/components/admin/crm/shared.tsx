import { cn } from "cn";
import { AlarmClock, CalendarClock, Hourglass, Repeat } from "lucide-react";
import { followUpState, waitingMs } from "#/lib/crm/follow-ups";
import {
	formatDealerDateTime,
	requestedSlot,
	shortDuration,
} from "#/lib/crm/time";
import { LEAD_LABELS, LEAD_TYPES, type LeadType } from "#/lib/leads";
import {
	type AdminLead,
	LEAD_STATUS_LABELS,
	type LeadStatus,
} from "#/types/lead";

export const STATUS_STYLE: Record<LeadStatus, string> = {
	new: "bg-brand/15 text-brand",
	contacted: "bg-muted text-foreground",
	appointment: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
	sold: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
	lost: "bg-muted text-muted-foreground",
};

export function typeLabel(type: string): string {
	return (LEAD_TYPES as readonly string[]).includes(type)
		? LEAD_LABELS[type as LeadType]
		: type;
}

/** "Dec 8, 2:15 PM" in the admin's own time zone (for when things were received). */
export function when(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

export function initials(name: string): string {
	const parts = name.trim().split(/\s+/);
	return (
		(
			(parts[0]?.[0] ?? "") +
			(parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
		).toUpperCase() || "?"
	);
}

export function phoneDigits(phone: string): string {
	return phone.replace(/[^\d+]/g, "");
}

export function StatusPill({ status }: { status: LeadStatus }) {
	return (
		<span
			className={`inline-flex shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}
		>
			{LEAD_STATUS_LABELS[status]}
		</span>
	);
}

/** The confirmed appointment, else the customer's requested slot (marked "requested"). */
export function appointmentLabel(lead: AdminLead): {
	text: string;
	confirmed: boolean;
} | null {
	if (lead.appointmentAt && lead.appointmentStatus !== "cancelled")
		return { text: formatDealerDateTime(lead.appointmentAt), confirmed: true };
	if (lead.type === "test_drive" && lead.preferredDate) {
		const slot = requestedSlot(lead.preferredDate, lead.preferredTime);
		return slot ? { text: formatDealerDateTime(slot), confirmed: false } : null;
	}
	return null;
}

const chip =
	"inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap";

/**
 * The small signals that tell the dealer what needs doing:
 * waiting for first contact, follow-up due, appointment, returning customer.
 */
export function LeadSignals({
	lead,
	returning,
	now = new Date(),
	className,
}: {
	lead: AdminLead;
	returning?: boolean;
	now?: Date;
	className?: string;
}) {
	const wait = waitingMs(lead, now);
	const fu = followUpState(lead, now);
	const appt = appointmentLabel(lead);
	const items = [
		wait !== null && (
			<span
				key="wait"
				className={cn(
					chip,
					wait > 3_600_000
						? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
						: "bg-muted text-muted-foreground",
				)}
				title="New lead, not contacted yet"
			>
				<Hourglass className="size-3" />
				Waiting {shortDuration(wait)}
			</span>
		),
		fu && fu !== "upcoming" && (
			<span
				key="fu"
				className={cn(
					chip,
					fu === "overdue"
						? "bg-red-500/15 text-red-700 dark:text-red-300"
						: "bg-brand/15 text-brand",
				)}
				title={lead.followUpNote || "Follow-up"}
			>
				<AlarmClock className="size-3" />
				{fu === "overdue" ? "Follow-up overdue" : "Follow up today"}
			</span>
		),
		appt && lead.status !== "sold" && lead.status !== "lost" && (
			<span
				key="appt"
				className={cn(
					chip,
					appt.confirmed
						? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
						: "bg-muted text-muted-foreground",
				)}
				title={
					appt.confirmed
						? "Confirmed appointment"
						: "Requested time (not confirmed)"
				}
			>
				<CalendarClock className="size-3" />
				{appt.confirmed ? appt.text : `Asked for ${appt.text}`}
			</span>
		),
		returning && (
			<span
				key="ret"
				className={cn(
					chip,
					"bg-violet-500/15 text-violet-700 dark:text-violet-300",
				)}
				title="This customer has other enquiries"
			>
				<Repeat className="size-3" />
				Returning
			</span>
		),
	].filter(Boolean);
	if (!items.length) return null;
	return <span className={cn("flex flex-wrap gap-1", className)}>{items}</span>;
}

/** How many enquiries each customer has, to show the "Returning" chip. */
export function customerCounts(leads: AdminLead[]): Map<string, number> {
	const m = new Map<string, number>();
	for (const l of leads) m.set(l.customerKey, (m.get(l.customerKey) ?? 0) + 1);
	return m;
}
