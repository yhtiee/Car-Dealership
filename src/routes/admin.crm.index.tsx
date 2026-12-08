import { createFileRoute, Link } from "@tanstack/react-router";
import {
	AlarmClock,
	CalendarClock,
	CheckCircle2,
	Hourglass,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCrm } from "#/components/admin/crm/crm-context";
import { LeadReport } from "#/components/admin/crm/lead-report";
import { appointmentLabel, typeLabel } from "#/components/admin/crm/shared";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { followUpState, isOpenStatus, waitingMs } from "#/lib/crm/follow-ups";
import {
	dealerDateKey,
	dealerDayStart,
	formatDealerDateTime,
	formatDealerTime,
	requestedSlot,
	shortDuration,
} from "#/lib/crm/time";
import type { AdminLead } from "#/types/lead";

export const Route = createFileRoute("/admin/crm/")({
	staticData: { isAdmin: true },
	component: CrmToday,
});

function CrmToday() {
	const { leads } = useCrm();
	if (!leads)
		return (
			<div className="grid gap-3 lg:grid-cols-3">
				{["a", "b", "c"].map((k) => (
					<Skeleton key={k} className="h-48 w-full" />
				))}
			</div>
		);

	const now = new Date();
	const waiting = leads
		.filter((l) => waitingMs(l, now) !== null)
		.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
	const due = leads
		.filter((l) => {
			const s = followUpState(l, now);
			return s === "overdue" || s === "today";
		})
		.sort(
			(a, b) => Date.parse(a.nextFollowUpAt) - Date.parse(b.nextFollowUpAt),
		);
	const weekEnd = dealerDayStart(now, 7).getTime();
	const todayStart = dealerDayStart(now).getTime();
	const appts = leads
		.filter(
			(l) =>
				l.appointmentAt &&
				l.appointmentStatus === "scheduled" &&
				Date.parse(l.appointmentAt) >= todayStart &&
				Date.parse(l.appointmentAt) < weekEnd,
		)
		.sort((a, b) => Date.parse(a.appointmentAt) - Date.parse(b.appointmentAt));
	const unconfirmed = leads.filter((l) => {
		if (l.type !== "test_drive" || l.appointmentAt || !isOpenStatus(l.status))
			return false;
		const slot = requestedSlot(l.preferredDate, l.preferredTime);
		return slot !== null && slot.getTime() >= todayStart;
	});
	const todayKey = dealerDateKey(now);

	return (
		<div className="space-y-8">
			<div className="grid gap-3 lg:grid-cols-3">
				<TodayCard
					icon={<Hourglass className="size-4" />}
					title="Waiting for a first reply"
					count={waiting.length}
					empty="Everyone has been contacted."
					more={{ to: "/admin/crm/leads", label: "All leads" }}
				>
					{waiting.slice(0, 6).map((l) => (
						<Row
							key={l.id}
							lead={l}
							right={`${shortDuration(waitingMs(l, now) ?? 0)}`}
							urgent={(waitingMs(l, now) ?? 0) > 3_600_000}
						/>
					))}
				</TodayCard>

				<TodayCard
					icon={<AlarmClock className="size-4" />}
					title="Follow-ups due"
					count={due.length}
					empty="No follow-ups due today."
					more={{
						to: "/admin/crm/leads",
						label: "Due list",
						search: { due: true },
					}}
				>
					{due.slice(0, 6).map((l) => (
						<Row
							key={l.id}
							lead={l}
							sub={l.followUpNote || undefined}
							right={
								followUpState(l, now) === "overdue"
									? "Overdue"
									: formatDealerTime(l.nextFollowUpAt)
							}
							urgent={followUpState(l, now) === "overdue"}
						/>
					))}
				</TodayCard>

				<TodayCard
					icon={<CalendarClock className="size-4" />}
					title="Appointments this week"
					count={appts.length}
					empty={
						unconfirmed.length
							? "None confirmed yet."
							: "No appointments this week."
					}
					more={{ to: "/admin/crm/appointments", label: "Calendar" }}
				>
					{appts.slice(0, 6).map((l) => (
						<Row
							key={l.id}
							lead={l}
							right={
								dealerDateKey(new Date(l.appointmentAt)) === todayKey
									? `Today ${formatDealerTime(l.appointmentAt)}`
									: formatDealerDateTime(l.appointmentAt)
							}
						/>
					))}
					{unconfirmed.length > 0 && (
						<p className="pt-1 text-xs text-amber-700 dark:text-amber-300">
							{unconfirmed.length} test-drive{" "}
							{unconfirmed.length === 1 ? "request needs" : "requests need"}{" "}
							confirming.
						</p>
					)}
				</TodayCard>
			</div>

			<LeadReport leads={leads} />
		</div>
	);
}

function TodayCard({
	icon,
	title,
	count,
	empty,
	more,
	children,
}: {
	icon: ReactNode;
	title: string;
	count: number;
	empty: string;
	more: { to: string; label: string; search?: Record<string, unknown> };
	children: ReactNode;
}) {
	return (
		<Card className="gap-2 py-4 shadow-none">
			<CardHeader className="flex-row items-center justify-between gap-2 px-4">
				<CardTitle className="flex items-center gap-2 text-sm font-semibold">
					<span className="text-muted-foreground">{icon}</span>
					{title}
				</CardTitle>
				<span className="rounded-full bg-muted px-2 text-xs font-semibold leading-5 tabular-nums">
					{count}
				</span>
			</CardHeader>
			<CardContent className="space-y-1 px-2">
				{count === 0 ? (
					<p className="flex items-center gap-1.5 px-2 py-3 text-sm text-muted-foreground">
						<CheckCircle2 className="size-4 text-emerald-500" />
						{empty}
					</p>
				) : null}
				{children}
				<Link
					to={more.to}
					search={more.search as never}
					className="block px-2 pt-1 text-xs text-brand underline-offset-4 hover:underline"
				>
					{more.label} →
				</Link>
			</CardContent>
		</Card>
	);
}

function Row({
	lead,
	right,
	sub,
	urgent,
}: {
	lead: AdminLead;
	right: string;
	sub?: string;
	urgent?: boolean;
}) {
	const { openLead } = useCrm();
	const appt = appointmentLabel(lead);
	return (
		<button
			type="button"
			onClick={() => openLead(lead.id)}
			className="flex w-full items-start justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted/60"
		>
			<span className="min-w-0">
				<span className="block truncate text-sm font-medium">{lead.name}</span>
				<span className="block truncate text-xs text-muted-foreground">
					{sub ??
						[
							typeLabel(lead.type),
							lead.vehicle?.title ?? (appt ? appt.text : null),
						]
							.filter(Boolean)
							.join(" · ")}
				</span>
			</span>
			<span
				className={
					urgent
						? "shrink-0 text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums"
						: "shrink-0 text-xs text-muted-foreground tabular-nums"
				}
			>
				{right}
			</span>
		</button>
	);
}
