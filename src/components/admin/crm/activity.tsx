import { cn } from "cn";
import {
	AlarmClock,
	CalendarClock,
	CircleDot,
	Loader2,
	Mail,
	MessageSquare,
	Phone,
	Sparkles,
	StickyNote,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { Textarea } from "#/components/ui/textarea";
import {
	FOLLOW_UP_PICKS,
	type FollowUpPick,
	followUpPickTime,
} from "#/lib/crm/follow-ups";
import { addLeadActivityFn } from "#/server/admin-leads.functions";
import {
	ACTIVITY_OUTCOME_LABELS,
	type ActivityKind,
	type ActivityOutcome,
	type LeadActivity,
} from "#/types/lead";
import { useCrm } from "./crm-context";

const KIND_ICON: Record<ActivityKind, typeof Phone> = {
	call: Phone,
	text: MessageSquare,
	email: Mail,
	note: StickyNote,
	status: CircleDot,
	appointment: CalendarClock,
	follow_up: AlarmClock,
	system: Sparkles,
};

const KIND_LABEL: Record<ActivityKind, string> = {
	call: "Call",
	text: "Text",
	email: "Email",
	note: "Note",
	status: "Status",
	appointment: "Appointment",
	follow_up: "Follow-up",
	system: "",
};

function stamp(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

/** Everything that happened on a lead (or a customer's leads), newest first. */
export function ActivityTimeline({
	items,
	leadLabel,
}: {
	items: LeadActivity[] | undefined;
	/** On the customer sheet: which enquiry each entry belongs to. */
	leadLabel?: (leadId: string) => string;
}) {
	if (!items)
		return (
			<div className="space-y-2">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-10 w-full" />
			</div>
		);
	if (items.length === 0)
		return <p className="text-sm text-muted-foreground">Nothing logged yet.</p>;
	return (
		<ol className="relative space-y-3 border-l pl-4">
			{items.map((a) => {
				const Icon = KIND_ICON[a.kind] ?? CircleDot;
				const muted = a.kind === "system" || a.kind === "status";
				return (
					<li key={a.id} className="relative">
						<span className="absolute top-0.5 -left-[25px] grid size-[18px] place-items-center rounded-full border bg-background">
							<Icon className="size-2.5 text-muted-foreground" />
						</span>
						<div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
							{KIND_LABEL[a.kind] && (
								<span className="font-semibold text-foreground">
									{KIND_LABEL[a.kind]}
								</span>
							)}
							{a.outcome && (
								<span className="rounded bg-muted px-1.5 py-px text-foreground">
									{ACTIVITY_OUTCOME_LABELS[a.outcome as ActivityOutcome] ??
										a.outcome}
								</span>
							)}
							<span className="tabular-nums">{stamp(a.createdAt)}</span>
							{leadLabel && <span>· {leadLabel(a.leadId)}</span>}
						</div>
						{a.body && (
							<p
								className={cn(
									"mt-0.5 text-sm whitespace-pre-wrap break-words",
									muted && "text-muted-foreground",
								)}
							>
								{a.body}
							</p>
						)}
					</li>
				);
			})}
		</ol>
	);
}

type LogKind = "call" | "text" | "email" | "note";
const LOG_KINDS: { id: LogKind; label: string; Icon: typeof Phone }[] = [
	{ id: "call", label: "Call", Icon: Phone },
	{ id: "text", label: "Text", Icon: MessageSquare },
	{ id: "email", label: "Email", Icon: Mail },
	{ id: "note", label: "Note", Icon: StickyNote },
];
const OUTCOMES: Record<Exclude<LogKind, "note">, ActivityOutcome[]> = {
	call: ["reached", "voicemail", "no_answer"],
	text: ["sent", "replied"],
	email: ["sent", "replied"],
};

/** Log a call / text / email / note, and optionally set the next follow-up in the same step. */
export function LogActivity({ leadId }: { leadId: string }) {
	const { apply } = useCrm();
	const [kind, setKind] = useState<LogKind>("call");
	const [outcome, setOutcome] = useState<ActivityOutcome>("reached");
	const [body, setBody] = useState("");
	const [next, setNext] = useState<FollowUpPick | "keep" | "clear">("keep");
	const [saving, setSaving] = useState(false);

	const pickKind = (k: LogKind) => {
		setKind(k);
		if (k !== "note") setOutcome(OUTCOMES[k][0]);
	};

	const save = async () => {
		if (kind === "note" && !body.trim()) {
			toast.error("Write a note first.");
			return;
		}
		setSaving(true);
		try {
			const result = await addLeadActivityFn({
				data: {
					leadId,
					kind,
					outcome: kind === "note" ? undefined : outcome,
					body: body.trim(),
					nextFollowUpAt:
						next === "keep"
							? undefined
							: next === "clear"
								? null
								: followUpPickTime(next).toISOString(),
				},
			});
			apply(result);
			setBody("");
			setNext("keep");
			toast.success(
				kind === "note"
					? "Note added"
					: `${LOG_KINDS.find((k) => k.id === kind)?.label} logged`,
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	const pill =
		"inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";

	return (
		<div className="space-y-2.5 rounded-md border p-3">
			<fieldset className="flex flex-wrap gap-1.5" aria-label="What happened">
				{LOG_KINDS.map(({ id, label, Icon }) => (
					<button
						key={id}
						type="button"
						aria-pressed={kind === id}
						onClick={() => pickKind(id)}
						className={pill}
					>
						<Icon className="size-3.5" />
						{label}
					</button>
				))}
			</fieldset>
			{kind !== "note" && (
				<fieldset className="flex flex-wrap gap-1.5" aria-label="Outcome">
					{OUTCOMES[kind].map((o) => (
						<button
							key={o}
							type="button"
							aria-pressed={outcome === o}
							onClick={() => setOutcome(o)}
							className={cn(pill, "h-7 rounded-full")}
						>
							{ACTIVITY_OUTCOME_LABELS[o]}
						</button>
					))}
				</fieldset>
			)}
			<Textarea
				value={body}
				onChange={(e) => setBody(e.target.value)}
				rows={2}
				placeholder={
					kind === "note"
						? "Note (only admins see this)"
						: "What was said? (optional)"
				}
				aria-label="Details"
			/>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<label className="flex items-center gap-2 text-xs text-muted-foreground">
					Next follow-up
					<select
						value={next}
						onChange={(e) => setNext(e.target.value as typeof next)}
						className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
					>
						<option value="keep">Leave as is</option>
						{FOLLOW_UP_PICKS.map((p) => (
							<option key={p.id} value={p.id}>
								{p.label}
							</option>
						))}
						<option value="clear">No follow-up</option>
					</select>
				</label>
				<Button size="admin-sm" onClick={save} disabled={saving}>
					{saving && <Loader2 className="size-3.5 animate-spin" />}
					{kind === "note" ? "Add note" : "Log it"}
				</Button>
			</div>
		</div>
	);
}
