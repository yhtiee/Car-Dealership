import { createFileRoute, Link } from "@tanstack/react-router";
import {
	AlertTriangle,
	Inbox,
	Loader2,
	Mail,
	MessageSquare,
	Phone,
	RefreshCw,
	Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { Skeleton } from "#/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Textarea } from "#/components/ui/textarea";
import { money } from "#/lib/format";
import { LEAD_LABELS, LEAD_TYPES, type LeadType } from "#/lib/leads";
import {
	listAdminLeadsFn,
	updateAdminLeadFn,
} from "#/server/admin-leads.functions";
import {
	type AdminLead,
	LEAD_STATUS_LABELS,
	LEAD_STATUSES,
	type LeadStatus,
} from "#/types/lead";

export const Route = createFileRoute("/admin/leads")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Leads — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminLeadsPage,
});

const STATUS_STYLE: Record<LeadStatus, string> = {
	new: "bg-brand/15 text-brand",
	contacted: "bg-muted text-foreground",
	appointment: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
	sold: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
	lost: "bg-muted text-muted-foreground",
};

function typeLabel(type: string): string {
	return (LEAD_TYPES as readonly string[]).includes(type)
		? LEAD_LABELS[type as LeadType]
		: type;
}

function when(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

function StatusPill({ status }: { status: LeadStatus }) {
	return (
		<span
			className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}
		>
			{LEAD_STATUS_LABELS[status]}
		</span>
	);
}

function AdminLeadsPage() {
	const [leads, setLeads] = useState<AdminLead[] | null>(null);
	const [loading, setLoading] = useState(false);
	const [statusFilter, setStatusFilter] = useState<"all" | LeadStatus>("all");
	const [typeFilter, setTypeFilter] = useState<"all" | string>("all");
	const [query, setQuery] = useState("");
	const [openId, setOpenId] = useState<string | null>(null);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			setLeads(await listAdminLeadsFn());
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not load leads");
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		load();
	}, [load]);

	const filtered = useMemo(() => {
		if (!leads) return [];
		const q = query.trim().toLowerCase();
		return leads.filter(
			(l) =>
				(statusFilter === "all" || l.status === statusFilter) &&
				(typeFilter === "all" || l.type === typeFilter) &&
				(!q ||
					[l.name, l.email, l.phone, l.reference, l.vehicle?.title ?? ""]
						.join(" ")
						.toLowerCase()
						.includes(q)),
		);
	}, [leads, statusFilter, typeFilter, query]);

	const newCount = leads?.filter((l) => l.status === "new").length ?? 0;
	const failedCount = leads?.filter((l) => l.notifyError).length ?? 0;
	const open = leads?.find((l) => l.id === openId) ?? null;

	const patchLocal = (id: string, patch: Partial<AdminLead>) =>
		setLeads((prev) =>
			prev ? prev.map((l) => (l.id === id ? { ...l, ...patch } : l)) : prev,
		);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 className="text-lg font-semibold">Leads</h2>
					<p className="text-sm text-muted-foreground">
						Every website enquiry, newest first.{" "}
						{leads && `${leads.length} total · ${newCount} new.`}
					</p>
				</div>
				<Button
					variant="outline"
					size="admin"
					onClick={load}
					disabled={loading}
				>
					{loading ? (
						<Loader2 className="size-3.5 animate-spin" />
					) : (
						<RefreshCw className="size-3.5" />
					)}
					Refresh
				</Button>
			</div>

			{failedCount > 0 && (
				<div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
					<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
					<span>
						{failedCount} {failedCount === 1 ? "lead" : "leads"} had an email
						problem (alert or customer confirmation). They are all saved here;
						open one to see the error. Check the Resend sender domain if this
						keeps happening.
					</span>
				</div>
			)}

			<div className="flex flex-wrap gap-2">
				<div className="relative min-w-52 flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search name, email, phone, vehicle, reference"
						className="h-9 pl-9"
					/>
				</div>
				<Select
					value={statusFilter}
					onValueChange={(v) => setStatusFilter(v as "all" | LeadStatus)}
				>
					<SelectTrigger className="h-9 w-40">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All statuses</SelectItem>
						{LEAD_STATUSES.map((s) => (
							<SelectItem key={s} value={s}>
								{LEAD_STATUS_LABELS[s]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select value={typeFilter} onValueChange={setTypeFilter}>
					<SelectTrigger className="h-9 w-48">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All types</SelectItem>
						{LEAD_TYPES.map((t) => (
							<SelectItem key={t} value={t}>
								{LEAD_LABELS[t]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			<Card className="gap-0 py-0 shadow-none">
				<CardContent className="p-0">
					{!leads ? (
						<div className="space-y-2 p-4">
							{["a", "b", "c", "d"].map((k) => (
								<Skeleton key={k} className="h-10 w-full" />
							))}
						</div>
					) : filtered.length === 0 ? (
						<div className="flex flex-col items-center gap-2 py-14 text-center text-sm text-muted-foreground">
							<Inbox className="size-6" />
							{leads.length === 0
								? "No leads yet. Website enquiries will appear here."
								: "No leads match these filters."}
						</div>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Received</TableHead>
									<TableHead>Customer</TableHead>
									<TableHead>Type</TableHead>
									<TableHead className="hidden md:table-cell">
										Vehicle
									</TableHead>
									<TableHead>Status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{filtered.map((l) => (
									<TableRow
										key={l.id}
										className="cursor-pointer"
										onClick={() => setOpenId(l.id)}
									>
										<TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
											{when(l.createdAt)}
										</TableCell>
										<TableCell>
											<div className="font-medium">{l.name}</div>
											<div className="text-xs text-muted-foreground">
												{l.phone}
											</div>
										</TableCell>
										<TableCell className="whitespace-nowrap">
											{typeLabel(l.type)}
											{l.notifyError && (
												<AlertTriangle className="ml-1.5 inline size-3.5 text-amber-500" />
											)}
										</TableCell>
										<TableCell className="hidden max-w-64 truncate md:table-cell">
											{l.vehicle
												? `${l.vehicle.title} · ${l.vehicle.stock}`
												: "—"}
										</TableCell>
										<TableCell>
											<StatusPill status={l.status} />
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Sheet
				open={open !== null}
				onOpenChange={(o) => {
					if (!o) setOpenId(null);
				}}
			>
				<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
					{open && (
						<LeadDetail key={open.id} lead={open} onPatched={patchLocal} />
					)}
				</SheetContent>
			</Sheet>
		</div>
	);
}

function LeadDetail({
	lead,
	onPatched,
}: {
	lead: AdminLead;
	onPatched: (id: string, patch: Partial<AdminLead>) => void;
}) {
	const [notes, setNotes] = useState(lead.internalNotes);
	const [saving, setSaving] = useState(false);

	const save = async (patch: { status?: LeadStatus; notes?: string }) => {
		setSaving(true);
		try {
			await updateAdminLeadFn({
				data: {
					id: lead.id,
					status: patch.status,
					internalNotes: patch.notes,
				},
			});
			onPatched(lead.id, {
				...(patch.status ? { status: patch.status } : {}),
				...(patch.notes !== undefined ? { internalNotes: patch.notes } : {}),
			});
			toast.success(patch.status ? "Status updated" : "Notes saved");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	const detailRows = Object.entries(lead.details);
	const utm = Object.entries(lead.utm);
	const digits = lead.phone.replace(/[^\d+]/g, "");

	return (
		<div className="space-y-5 px-4 pb-6">
			<SheetHeader className="px-0">
				<SheetTitle>{lead.name}</SheetTitle>
				<SheetDescription>
					{typeLabel(lead.type)} · {lead.reference} · {when(lead.createdAt)}
				</SheetDescription>
			</SheetHeader>

			<div className="flex flex-wrap gap-2">
				<Button asChild size="admin-sm" variant="outline">
					<a href={`tel:${digits}`}>
						<Phone className="size-3.5" />
						{lead.phone}
					</a>
				</Button>
				<Button asChild size="admin-sm" variant="outline">
					<a href={`sms:${digits}`}>
						<MessageSquare className="size-3.5" />
						Text
					</a>
				</Button>
				<Button asChild size="admin-sm" variant="outline">
					<a href={`mailto:${lead.email}`}>
						<Mail className="size-3.5" />
						{lead.email}
					</a>
				</Button>
			</div>
			<p className="text-xs text-muted-foreground">
				Prefers {lead.contactPreference} ·{" "}
				{lead.smsConsent ? "OK to text" : "No texting consent"} · Sent from a{" "}
				{lead.deviceType}
			</p>

			<div className="space-y-1.5">
				<Label className="text-sm">Status</Label>
				<Select
					value={lead.status}
					onValueChange={(v) => save({ status: v as LeadStatus })}
					disabled={saving}
				>
					<SelectTrigger className="h-9 w-full">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{LEAD_STATUSES.map((s) => (
							<SelectItem key={s} value={s}>
								{LEAD_STATUS_LABELS[s]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{lead.vehicle && (
				<div className="rounded-md border p-3 text-sm">
					<div className="font-medium">{lead.vehicle.title}</div>
					<div className="text-muted-foreground">
						Stock {lead.vehicle.stock} · VIN {lead.vehicle.vin || "—"} ·{" "}
						{money(lead.vehicle.price)} at enquiry
					</div>
					{lead.vehicleId && (
						<Link
							to="/admin/inventory/$id"
							params={{ id: String(lead.vehicleId) }}
							className="mt-1 inline-block text-brand underline-offset-4 hover:underline"
						>
							Open vehicle in admin
						</Link>
					)}
				</div>
			)}

			{lead.message && (
				<div className="space-y-1">
					<h3 className="text-sm font-semibold">Message</h3>
					<p className="text-sm whitespace-pre-wrap">{lead.message}</p>
				</div>
			)}

			{detailRows.length > 0 && (
				<div className="space-y-1">
					<h3 className="text-sm font-semibold">Details</h3>
					<dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
						{detailRows.map(([k, v]) => (
							<div key={k} className="contents">
								<dt className="text-muted-foreground">{k}</dt>
								<dd>{v}</dd>
							</div>
						))}
					</dl>
				</div>
			)}

			<div className="space-y-1.5">
				<Label htmlFor="lead-notes" className="text-sm">
					Internal notes
				</Label>
				<Textarea
					id="lead-notes"
					value={notes}
					onChange={(e) => setNotes(e.target.value)}
					rows={4}
					placeholder="Only visible to admins"
				/>
				<div className="flex justify-end">
					<Button
						size="admin-sm"
						onClick={() => save({ notes })}
						disabled={saving || notes === lead.internalNotes}
					>
						Save notes
					</Button>
				</div>
			</div>

			<div className="space-y-1 border-t pt-4 text-xs text-muted-foreground">
				<h3 className="text-sm font-semibold text-foreground">Source</h3>
				<p className="break-all">Page: {lead.sourceUrl || "—"}</p>
				<p className="break-all">First page: {lead.landingUrl || "—"}</p>
				<p className="break-all">Referrer: {lead.referrer || "Direct"}</p>
				{utm.length > 0 && (
					<p>Campaign: {utm.map(([k, v]) => `${k}=${v}`).join(", ")}</p>
				)}
				<p>
					Email alert:{" "}
					{lead.notified ? (
						<Badge variant="secondary" className="rounded-md text-xs">
							sent
						</Badge>
					) : (
						"not sent"
					)}
					{lead.notifyError && (
						<span className="block text-amber-600 dark:text-amber-400">
							{lead.notifyError}
						</span>
					)}
				</p>
			</div>
		</div>
	);
}
