import { createFileRoute } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import { useMemo, useState } from "react";
import { AppointmentDialog } from "#/components/admin/crm/appointment";
import { useCrm } from "#/components/admin/crm/crm-context";
import { typeLabel } from "#/components/admin/crm/shared";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { isOpenStatus } from "#/lib/crm/follow-ups";
import {
	dealerDateKey,
	dealerDayStart,
	formatDealerDateTime,
	formatDealerDay,
	formatDealerTime,
	requestedSlot,
} from "#/lib/crm/time";
import {
	type AdminLead,
	APPOINTMENT_STATUS_LABELS,
	type AppointmentStatus,
} from "#/types/lead";

export const Route = createFileRoute("/admin/crm/appointments")({
	staticData: { isAdmin: true },
	component: CrmAppointmentsPage,
});

const PAST_DAYS = 30;

function groupByDay(leads: AdminLead[]): [string, AdminLead[]][] {
	const map = new Map<string, AdminLead[]>();
	for (const l of leads) {
		const key = dealerDateKey(new Date(l.appointmentAt));
		map.set(key, [...(map.get(key) ?? []), l]);
	}
	return [...map];
}

function CrmAppointmentsPage() {
	const { leads, openLead } = useCrm();
	const [confirming, setConfirming] = useState<AdminLead | null>(null);
	const now = new Date();
	const todayStart = dealerDayStart(now).getTime();
	const todayKey = dealerDateKey(now);

	const { upcoming, past, requests } = useMemo(() => {
		const booked = (leads ?? []).filter((l) => l.appointmentAt);
		const t = (l: AdminLead) => Date.parse(l.appointmentAt);
		return {
			upcoming: booked
				.filter(
					(l) => t(l) >= todayStart && l.appointmentStatus !== "cancelled",
				)
				.sort((a, b) => t(a) - t(b)),
			past: booked
				.filter(
					(l) =>
						(t(l) < todayStart || l.appointmentStatus === "cancelled") &&
						t(l) >= todayStart - PAST_DAYS * 86_400_000,
				)
				.sort((a, b) => t(b) - t(a)),
			requests: (leads ?? [])
				.filter(
					(l) =>
						l.type === "test_drive" &&
						!l.appointmentAt &&
						isOpenStatus(l.status),
				)
				.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
		};
	}, [leads, todayStart]);

	if (!leads) return <Skeleton className="h-48 w-full" />;

	const row = (l: AdminLead, showDay = false) => (
		<button
			key={l.id}
			type="button"
			onClick={() => openLead(l.id)}
			className="flex w-full items-center gap-3 border-b px-4 py-3 text-left last:border-b-0 hover:bg-muted/50"
		>
			<span
				className={`shrink-0 text-sm font-semibold tabular-nums ${showDay ? "w-44" : "w-20"}`}
			>
				{showDay
					? formatDealerDateTime(l.appointmentAt)
					: formatDealerTime(l.appointmentAt)}
			</span>
			<span className="min-w-0 flex-1">
				<span className="block truncate text-sm font-medium">{l.name}</span>
				<span className="block truncate text-xs text-muted-foreground">
					{l.vehicle?.title ?? typeLabel(l.type)} · {l.phone}
				</span>
			</span>
			{l.appointmentStatus && (
				<span className="shrink-0 rounded bg-muted px-1.5 py-px text-xs">
					{APPOINTMENT_STATUS_LABELS[l.appointmentStatus as AppointmentStatus]}
				</span>
			)}
		</button>
	);

	return (
		<div className="space-y-6">
			{requests.length > 0 && (
				<section className="space-y-2">
					<h3 className="text-sm font-semibold">
						Test-drive requests to confirm ({requests.length})
					</h3>
					<div className="overflow-hidden rounded-lg border border-amber-500/40 bg-card">
						{requests.map((l) => {
							const asked = requestedSlot(l.preferredDate, l.preferredTime);
							return (
								<div
									key={l.id}
									className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-b-0"
								>
									<button
										type="button"
										onClick={() => openLead(l.id)}
										className="min-w-0 flex-1 text-left"
									>
										<span className="block truncate text-sm font-medium">
											{l.name}
										</span>
										<span className="block truncate text-xs text-muted-foreground">
											{l.vehicle?.title ?? "No vehicle"} · asked for{" "}
											{asked ? formatDealerDateTime(asked) : "no time given"}
										</span>
									</button>
									<Button size="admin-sm" onClick={() => setConfirming(l)}>
										Confirm
									</Button>
								</div>
							);
						})}
					</div>
				</section>
			)}

			<section className="space-y-2">
				<h3 className="text-sm font-semibold">Upcoming</h3>
				{upcoming.length === 0 ? (
					<Card className="gap-0 py-0 shadow-none">
						<CardContent className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
							<CalendarClock className="size-6" />
							No upcoming appointments. Confirm a test drive from a lead to add
							one.
						</CardContent>
					</Card>
				) : (
					groupByDay(upcoming).map(([key, list]) => (
						<div key={key} className="space-y-1.5">
							<p className="pt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
								{key === todayKey ? "Today · " : ""}
								{formatDealerDay(list[0].appointmentAt)}
							</p>
							<div className="overflow-hidden rounded-lg border bg-card">
								{list.map((l) => row(l))}
							</div>
						</div>
					))
				)}
			</section>

			{past.length > 0 && (
				<section className="space-y-2">
					<h3 className="text-sm font-semibold">
						Past {PAST_DAYS} days and cancelled
					</h3>
					<div className="overflow-hidden rounded-lg border bg-card">
						{past.map((l) => row(l, true))}
					</div>
					<p className="text-xs text-muted-foreground">
						Open one to mark it Showed or No-show; that feeds the show rate in
						the report.
					</p>
				</section>
			)}

			{confirming && (
				<AppointmentDialog
					lead={confirming}
					open
					onOpenChange={(o) => !o && setConfirming(null)}
				/>
			)}
		</div>
	);
}
