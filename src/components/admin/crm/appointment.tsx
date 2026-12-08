import { CalendarCheck, CalendarClock, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { followUpPickTime } from "#/lib/crm/follow-ups";
import {
	formatDealerDateTime,
	fromDealerInputValue,
	requestedSlot,
	toDealerInputValue,
} from "#/lib/crm/time";
import { setAppointmentFn } from "#/server/admin-leads.functions";
import {
	type AdminLead,
	APPOINTMENT_STATUS_LABELS,
	type AppointmentStatus,
} from "#/types/lead";
import { useCrm } from "./crm-context";

function defaultTime(lead: AdminLead): string {
	if (lead.appointmentAt) return toDealerInputValue(lead.appointmentAt);
	const asked = requestedSlot(lead.preferredDate, lead.preferredTime);
	if (asked && asked.getTime() > Date.now()) return toDealerInputValue(asked);
	return toDealerInputValue(followUpPickTime("tomorrow"));
}

/** Confirm or move a test drive / visit. */
export function AppointmentDialog({
	lead,
	open,
	onOpenChange,
}: {
	lead: AdminLead;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { apply } = useCrm();
	const [value, setValue] = useState(() => defaultTime(lead));
	const [notify, setNotify] = useState(false);
	const [saving, setSaving] = useState(false);
	const asked = requestedSlot(lead.preferredDate, lead.preferredTime);
	const at = fromDealerInputValue(value);

	const save = async () => {
		if (!at) return;
		setSaving(true);
		try {
			const res = await setAppointmentFn({
				data: {
					leadId: lead.id,
					at: at.toISOString(),
					status: "scheduled",
					notifyCustomer: notify,
				},
			});
			apply(res);
			if (res.emailError)
				toast.warning(`Saved, but the email failed${res.emailError}`);
			else
				toast.success(
					`Booked for ${formatDealerDateTime(at)}${notify ? " · customer emailed" : ""}`,
				);
			onOpenChange(false);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{lead.appointmentAt ? "Move appointment" : "Confirm test drive"}
					</DialogTitle>
					<DialogDescription>
						{lead.name}
						{lead.vehicle ? ` · ${lead.vehicle.title}` : ""}
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					{asked && (
						<p className="text-sm text-muted-foreground">
							They asked for {formatDealerDateTime(asked)}.
						</p>
					)}
					<div className="space-y-1">
						<label htmlFor={`appt-${lead.id}`} className="text-sm font-medium">
							Date and time (dealership time)
						</label>
						<Input
							id={`appt-${lead.id}`}
							type="datetime-local"
							value={value}
							onChange={(e) => setValue(e.target.value)}
						/>
					</div>
					<label
						htmlFor={`appt-notify-${lead.id}`}
						className="flex items-start gap-2.5 text-sm"
					>
						<Checkbox
							id={`appt-notify-${lead.id}`}
							checked={notify}
							onCheckedChange={(v) => setNotify(v === true)}
							className="mt-0.5"
						/>
						<span>
							Email {lead.email} a confirmation
							<span className="block text-xs text-muted-foreground">
								Time, address, directions and "bring your licence".
							</span>
						</span>
					</label>
				</div>
				<DialogFooter>
					<Button
						variant="outline"
						size="admin"
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button size="admin" onClick={save} disabled={!at || saving}>
						{saving && <Loader2 className="size-3.5 animate-spin" />}
						Save appointment
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

/** Appointment block in the lead panel: confirm, move, or record how it went. */
export function AppointmentSection({ lead }: { lead: AdminLead }) {
	const { apply } = useCrm();
	const [dialog, setDialog] = useState(false);
	const [saving, setSaving] = useState<AppointmentStatus | null>(null);
	const asked = requestedSlot(lead.preferredDate, lead.preferredTime);
	const closed = lead.status === "sold" || lead.status === "lost";

	const mark = async (status: AppointmentStatus) => {
		setSaving(status);
		try {
			apply(
				await setAppointmentFn({
					data: { leadId: lead.id, at: null, status, notifyCustomer: false },
				}),
			);
			toast.success(`Appointment: ${APPOINTMENT_STATUS_LABELS[status]}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(null);
		}
	};

	if (!lead.appointmentAt && !asked && closed) return null;

	return (
		<section className="space-y-2 rounded-md border p-3">
			<h3 className="flex items-center gap-1.5 text-sm font-semibold">
				<CalendarClock className="size-4 text-muted-foreground" />
				Appointment
			</h3>
			{lead.appointmentAt ? (
				<p className="text-sm">
					<span className="font-medium">
						{formatDealerDateTime(lead.appointmentAt)}
					</span>
					{lead.appointmentStatus && (
						<span className="ml-2 rounded bg-muted px-1.5 py-px text-xs">
							{
								APPOINTMENT_STATUS_LABELS[
									lead.appointmentStatus as AppointmentStatus
								]
							}
						</span>
					)}
				</p>
			) : asked ? (
				<p className="text-sm">
					Asked for{" "}
					<span className="font-medium">{formatDealerDateTime(asked)}</span>{" "}
					<span className="text-muted-foreground">(not confirmed)</span>
				</p>
			) : (
				<p className="text-sm text-muted-foreground">None booked.</p>
			)}
			<div className="flex flex-wrap gap-1.5">
				<Button
					size="admin-sm"
					variant={lead.appointmentAt ? "outline" : "default"}
					onClick={() => setDialog(true)}
				>
					<CalendarCheck className="size-3.5" />
					{lead.appointmentAt
						? "Move"
						: asked
							? "Confirm test drive"
							: "Book appointment"}
				</Button>
				{lead.appointmentAt &&
					lead.appointmentStatus === "scheduled" &&
					(["showed", "no_show", "cancelled"] as const).map((s) => (
						<Button
							key={s}
							size="admin-sm"
							variant="outline"
							disabled={saving !== null}
							onClick={() => mark(s)}
						>
							{saving === s && <Loader2 className="size-3.5 animate-spin" />}
							{APPOINTMENT_STATUS_LABELS[s]}
						</Button>
					))}
			</div>
			{dialog && (
				<AppointmentDialog lead={lead} open={dialog} onOpenChange={setDialog} />
			)}
		</section>
	);
}
