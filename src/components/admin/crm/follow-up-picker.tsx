import { cn } from "cn";
import { AlarmClock, Loader2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import {
	FOLLOW_UP_PICKS,
	followUpPickTime,
	followUpState,
} from "#/lib/crm/follow-ups";
import {
	formatDealerDateTime,
	fromDealerInputValue,
	toDealerInputValue,
} from "#/lib/crm/time";
import { setFollowUpFn } from "#/server/admin-leads.functions";
import type { AdminLead } from "#/types/lead";
import { useCrm } from "./crm-context";

/** "Remind me to get back to this customer": quick picks, a custom time and a short note. */
export function FollowUpPicker({ lead }: { lead: AdminLead }) {
	const { apply } = useCrm();
	const [open, setOpen] = useState(false);
	const [note, setNote] = useState(lead.followUpNote);
	const [custom, setCustom] = useState(
		lead.nextFollowUpAt ? toDealerInputValue(lead.nextFollowUpAt) : "",
	);
	const [saving, setSaving] = useState(false);
	const state = followUpState(lead);
	const closed = lead.status === "sold" || lead.status === "lost";

	const save = async (at: Date | null) => {
		setSaving(true);
		try {
			apply(
				await setFollowUpFn({
					data: { leadId: lead.id, at: at ? at.toISOString() : null, note },
				}),
			);
			toast.success(
				at ? `Follow-up: ${formatDealerDateTime(at)}` : "Follow-up cleared",
			);
			setOpen(false);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="flex flex-wrap items-center gap-2">
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger asChild>
					<Button
						size="admin-sm"
						variant="outline"
						disabled={closed}
						className={cn(
							state === "overdue" &&
								"border-red-500/50 text-red-700 dark:text-red-300",
							state === "today" && "border-brand/50 text-brand",
						)}
					>
						<AlarmClock className="size-3.5" />
						{lead.nextFollowUpAt
							? `Follow up ${formatDealerDateTime(lead.nextFollowUpAt)}`
							: "Set follow-up"}
					</Button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-72 space-y-3">
					<div className="grid grid-cols-2 gap-1.5">
						{FOLLOW_UP_PICKS.map((p) => (
							<Button
								key={p.id}
								size="admin-sm"
								variant="outline"
								disabled={saving}
								onClick={() => save(followUpPickTime(p.id))}
							>
								{p.label}
							</Button>
						))}
					</div>
					<div className="space-y-1">
						<label
							htmlFor={`fu-at-${lead.id}`}
							className="text-xs text-muted-foreground"
						>
							Or pick a time (dealership time)
						</label>
						<div className="flex gap-1.5">
							<Input
								id={`fu-at-${lead.id}`}
								type="datetime-local"
								value={custom}
								onChange={(e) => setCustom(e.target.value)}
								className="h-8 text-xs"
							/>
							<Button
								size="admin-sm"
								disabled={saving || !fromDealerInputValue(custom)}
								onClick={() => save(fromDealerInputValue(custom))}
							>
								{saving ? <Loader2 className="size-3.5 animate-spin" /> : "Set"}
							</Button>
						</div>
					</div>
					<div className="space-y-1">
						<label
							htmlFor={`fu-note-${lead.id}`}
							className="text-xs text-muted-foreground"
						>
							Reminder note (optional)
						</label>
						<Input
							id={`fu-note-${lead.id}`}
							value={note}
							maxLength={300}
							onChange={(e) => setNote(e.target.value)}
							placeholder="e.g. Ask if the trade-in numbers work"
							className="h-8 text-xs"
						/>
					</div>
				</PopoverContent>
			</Popover>
			{lead.nextFollowUpAt && !closed && (
				<Button
					size="admin-sm"
					variant="ghost"
					onClick={() => save(null)}
					disabled={saving}
					aria-label="Clear follow-up"
				>
					<X className="size-3.5" />
				</Button>
			)}
			{lead.followUpNote && lead.nextFollowUpAt && (
				<p className="w-full text-xs text-muted-foreground">
					“{lead.followUpNote}”
				</p>
			)}
		</div>
	);
}
