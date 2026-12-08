import { cn } from "cn";
import {
	AlertTriangle,
	Camera,
	Mail,
	MessageSquare,
	Phone,
} from "lucide-react";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { followUpState } from "#/lib/crm/follow-ups";
import type { AdminLead } from "#/types/lead";
import { useCrm } from "./crm-context";
import {
	initials,
	LeadSignals,
	phoneDigits,
	StatusPill,
	typeLabel,
	when,
} from "./shared";
import { StatusControl } from "./status-control";

/** Desktop table. Rows open the lead panel. */
export function LeadTable({
	leads,
	counts,
}: {
	leads: AdminLead[];
	counts: Map<string, number>;
}) {
	const { openLead } = useCrm();
	const now = new Date();
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead>Received</TableHead>
					<TableHead>Customer</TableHead>
					<TableHead>Type</TableHead>
					<TableHead>Vehicle</TableHead>
					<TableHead>Status</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{leads.map((l) => (
					<TableRow
						key={l.id}
						className={cn(
							"cursor-pointer",
							followUpState(l, now) === "overdue" && "bg-red-500/[0.04]",
						)}
						onClick={() => openLead(l.id)}
					>
						<TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
							{when(l.createdAt)}
						</TableCell>
						<TableCell>
							<div className="font-medium">{l.name}</div>
							<div className="text-xs text-muted-foreground">{l.phone}</div>
						</TableCell>
						<TableCell className="max-w-72">
							<div className="whitespace-nowrap">
								{typeLabel(l.type)}
								{l.photos.length > 0 && (
									<span className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-muted-foreground">
										<Camera className="size-3.5" />
										{l.photos.length}
									</span>
								)}
								{l.notifyError && (
									<AlertTriangle className="ml-1.5 inline size-3.5 text-amber-500" />
								)}
							</div>
							<LeadSignals
								lead={l}
								returning={(counts.get(l.customerKey) ?? 1) > 1}
								now={now}
								className="mt-1"
							/>
						</TableCell>
						<TableCell className="max-w-64 truncate">
							{l.vehicle ? `${l.vehicle.title} · ${l.vehicle.stock}` : "—"}
						</TableCell>
						<TableCell>
							<StatusPill status={l.status} />
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/** One lead on a phone (also used on the board): tap the top to open it. */
export function LeadCard({
	lead,
	returning,
	compact = false,
}: {
	lead: AdminLead;
	returning?: boolean;
	/** Board columns: no status menu (the column is the status) and no contact row. */
	compact?: boolean;
}) {
	const { openLead } = useCrm();
	const digits = phoneDigits(lead.phone);
	const car = lead.vehicle
		? `${lead.vehicle.title} · ${lead.vehicle.stock}`
		: null;
	const overdue = followUpState(lead) === "overdue";
	return (
		<div
			className={cn(
				"rounded-lg border bg-card p-3.5 transition-colors",
				overdue && "border-red-500/40",
			)}
		>
			<button
				type="button"
				onClick={() => openLead(lead.id)}
				className="flex w-full items-start gap-3 text-left"
			>
				<span className="relative grid size-10 shrink-0 place-items-center rounded-md bg-muted text-sm font-semibold text-muted-foreground">
					{initials(lead.name)}
					{lead.status === "new" && (
						<span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-brand ring-2 ring-card" />
					)}
				</span>
				<span className="min-w-0 flex-1">
					<span className="flex items-start justify-between gap-2">
						<span className="line-clamp-1 text-sm font-semibold leading-snug">
							{lead.name}
						</span>
						{!compact && <StatusPill status={lead.status} />}
					</span>
					<span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground tabular-nums">
						<span>{typeLabel(lead.type)}</span>
						<span aria-hidden>·</span>
						<span>{when(lead.createdAt)}</span>
						{lead.photos.length > 0 && (
							<span className="inline-flex items-center gap-0.5">
								<span aria-hidden>·</span>
								<Camera className="size-3.5" />
								{lead.photos.length}
							</span>
						)}
					</span>
					{car && (
						<span className="mt-0.5 line-clamp-1 text-[13px]">{car}</span>
					)}
					<LeadSignals lead={lead} returning={returning} className="mt-1.5" />
				</span>
			</button>

			{!compact && (
				<div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
					<StatusControl lead={lead} triggerClassName="h-8 w-[150px] text-xs" />
					<div className="flex items-center gap-1.5">
						{[
							{
								href: `tel:${digits}`,
								Icon: Phone,
								label: `Call ${lead.name}`,
							},
							{
								href: `sms:${digits}`,
								Icon: MessageSquare,
								label: `Text ${lead.name}`,
							},
							{
								href: `mailto:${lead.email}`,
								Icon: Mail,
								label: `Email ${lead.name}`,
							},
						].map(({ href, Icon, label }) => (
							<a
								key={href}
								href={href}
								aria-label={label}
								className="grid size-8 place-items-center rounded-md border text-muted-foreground transition-colors hover:text-foreground"
							>
								<Icon className="size-3.5" />
							</a>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
