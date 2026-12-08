import { createFileRoute } from "@tanstack/react-router";
import {
	AlertTriangle,
	Download,
	Inbox,
	Kanban,
	List,
	Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { useCrm } from "#/components/admin/crm/crm-context";
import { LeadBoard } from "#/components/admin/crm/lead-board";
import { LeadCard, LeadTable } from "#/components/admin/crm/lead-list";
import { customerCounts } from "#/components/admin/crm/shared";
import { AdminPagination } from "#/components/admin/pagination-bar";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import {
	buildLeadsCsv,
	timestampSlug,
	triggerBrowserDownload,
} from "#/lib/admin/export";
import { isFollowUpDue } from "#/lib/crm/follow-ups";
import { LEAD_LABELS, LEAD_TYPES } from "#/lib/leads";
import {
	LEAD_STATUS_LABELS,
	LEAD_STATUSES,
	type LeadStatus,
} from "#/types/lead";

export const Route = createFileRoute("/admin/crm/leads")({
	staticData: { isAdmin: true },
	/**
	 * ?vehicle=<stock> from "N leads on this vehicle"; ?lead=<id> from the dealer email;
	 * ?due=true from the Today tab.
	 */
	validateSearch: z.object({
		vehicle: z.string().max(20).optional().catch(undefined),
		lead: z.string().uuid().optional().catch(undefined),
		due: z.boolean().optional().catch(undefined),
	}),
	component: CrmLeadsPage,
});

const DATE_RANGES = {
	all: { label: "All time", days: null },
	today: { label: "Today", days: 0 },
	"7d": { label: "Last 7 days", days: 7 },
	"30d": { label: "Last 30 days", days: 30 },
	"90d": { label: "Last 90 days", days: 90 },
} as const;
type DateRange = keyof typeof DATE_RANGES;

/** Start of the range in ms ("Today" = local midnight). */
function rangeStart(range: DateRange, now = new Date()): number | null {
	const days = DATE_RANGES[range].days;
	if (days === null) return null;
	const d = new Date(now);
	d.setHours(0, 0, 0, 0);
	return d.getTime() - days * 86_400_000;
}

const NO_VEHICLE = "__none";
type View = "list" | "board";
const VIEW_KEY = "crm:leads-view";

function CrmLeadsPage() {
	const { leads, openLead } = useCrm();
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const [statusFilter, setStatusFilter] = useState<"all" | "open" | LeadStatus>(
		"all",
	);
	const [typeFilter, setTypeFilter] = useState<string>("all");
	const [dateRange, setDateRange] = useState<DateRange>("all");
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(25);
	const [view, setView] = useState<View>("list");
	const vehicleFilter = search.vehicle ?? "all";
	const dueOnly = search.due === true;

	useEffect(() => {
		const saved = window.localStorage.getItem(VIEW_KEY);
		if (saved === "board" || saved === "list") setView(saved);
	}, []);
	const changeView = (v: View) => {
		setView(v);
		window.localStorage.setItem(VIEW_KEY, v);
	};

	// Open the lead from a ?lead= link (dealer email "Open in CRM"), once it's loaded.
	useEffect(() => {
		if (!search.lead || !leads) return;
		if (leads.some((l) => l.id === search.lead)) openLead(search.lead);
		else toast.error("That lead wasn't found.");
		navigate({ search: (p) => ({ ...p, lead: undefined }), replace: true });
	}, [search.lead, leads, openLead, navigate]);

	const setSearch = (patch: { vehicle?: string; due?: boolean }) =>
		navigate({ search: (p) => ({ ...p, ...patch }), replace: true });

	const filtered = useMemo(() => {
		if (!leads) return [];
		const q = query.trim().toLowerCase();
		const since = rangeStart(dateRange);
		const now = new Date();
		return leads.filter(
			(l) =>
				(statusFilter === "all" ||
					(statusFilter === "open"
						? l.status !== "sold" && l.status !== "lost"
						: l.status === statusFilter)) &&
				(typeFilter === "all" || l.type === typeFilter) &&
				(since === null || Date.parse(l.createdAt) >= since) &&
				(!dueOnly || isFollowUpDue(l, now)) &&
				(vehicleFilter === "all" ||
					(vehicleFilter === NO_VEHICLE
						? !l.vehicle
						: l.vehicle?.stock.toLowerCase() ===
							vehicleFilter.toLowerCase())) &&
				(!q ||
					[l.name, l.email, l.phone, l.reference, l.vehicle?.title ?? ""]
						.join(" ")
						.toLowerCase()
						.includes(q)),
		);
	}, [
		leads,
		statusFilter,
		typeFilter,
		dateRange,
		dueOnly,
		vehicleFilter,
		query,
	]);

	const counts = useMemo(() => customerCounts(leads ?? []), [leads]);

	const vehicleOptions = useMemo(() => {
		const byStock = new Map<string, { title: string; count: number }>();
		for (const l of leads ?? []) {
			if (!l.vehicle) continue;
			const cur = byStock.get(l.vehicle.stock) ?? {
				title: l.vehicle.title,
				count: 0,
			};
			cur.count++;
			byStock.set(l.vehicle.stock, cur);
		}
		const opts = [...byStock.entries()]
			.map(([stock, v]) => ({ stock, ...v }))
			.sort((a, b) => b.count - a.count);
		if (
			vehicleFilter !== "all" &&
			vehicleFilter !== NO_VEHICLE &&
			!opts.some((o) => o.stock.toLowerCase() === vehicleFilter.toLowerCase())
		)
			opts.unshift({ stock: vehicleFilter, title: vehicleFilter, count: 0 });
		return opts;
	}, [leads, vehicleFilter]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
	const safePage = Math.min(page, totalPages);
	const paged = useMemo(
		() => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
		[filtered, safePage, pageSize],
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: back to page 1 when filters change
	useEffect(
		() => setPage(1),
		[statusFilter, typeFilter, query, dateRange, vehicleFilter, dueOnly],
	);

	const newCount = leads?.filter((l) => l.status === "new").length ?? 0;
	const failedCount = leads?.filter((l) => l.notifyError).length ?? 0;

	const exportCsv = () => {
		if (filtered.length === 0) return;
		triggerBrowserDownload(
			buildLeadsCsv(filtered),
			`auto-royal-leads-${timestampSlug()}.csv`,
			"text/csv;charset=utf-8",
		);
		toast.success(
			`Exported ${filtered.length} ${filtered.length === 1 ? "lead" : "leads"}`,
		);
	};

	const pagination = (
		<AdminPagination
			page={safePage}
			pageSize={pageSize}
			totalItems={filtered.length}
			onPageChange={setPage}
			onPageSizeChange={(n) => {
				setPageSize(n);
				setPage(1);
			}}
			itemLabel="leads"
		/>
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-sm text-muted-foreground">
					{leads ? `${leads.length} total · ${newCount} new` : "Loading…"}
				</p>
				<div className="flex flex-wrap gap-2">
					<fieldset
						className="inline-flex rounded-md border p-0.5"
						aria-label="View"
					>
						{(
							[
								{ id: "list", label: "List", Icon: List },
								{ id: "board", label: "Board", Icon: Kanban },
							] as const
						).map(({ id, label, Icon }) => (
							<button
								key={id}
								type="button"
								aria-pressed={view === id}
								onClick={() => changeView(id)}
								className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
							>
								<Icon className="size-3.5" />
								{label}
							</button>
						))}
					</fieldset>
					<Button
						variant="outline"
						size="admin"
						onClick={exportCsv}
						disabled={!leads || filtered.length === 0}
						title="Download the leads shown below as a CSV (for a CRM import or a spreadsheet)"
					>
						<Download className="size-3.5" />
						Export CSV
					</Button>
				</div>
			</div>

			{failedCount > 0 && (
				<div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm">
					<AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
					<span>
						{failedCount} {failedCount === 1 ? "lead" : "leads"} had an email or
						CRM delivery problem. They are all saved here; open one to see the
						error.
					</span>
				</div>
			)}

			<div className="flex flex-wrap gap-2">
				<div className="relative w-full min-w-52 flex-1 sm:w-auto">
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
					onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
				>
					<SelectTrigger
						className="h-9 flex-1 sm:w-40 sm:flex-none"
						aria-label="Status"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All statuses</SelectItem>
						<SelectItem value="open">Open (not sold/lost)</SelectItem>
						{LEAD_STATUSES.map((s) => (
							<SelectItem key={s} value={s}>
								{LEAD_STATUS_LABELS[s]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select value={typeFilter} onValueChange={setTypeFilter}>
					<SelectTrigger
						className="h-9 flex-1 sm:w-48 sm:flex-none"
						aria-label="Type"
					>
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
				<Select
					value={dateRange}
					onValueChange={(v) => setDateRange(v as DateRange)}
				>
					<SelectTrigger
						className="h-9 flex-1 sm:w-40 sm:flex-none"
						aria-label="Received"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{(Object.keys(DATE_RANGES) as DateRange[]).map((r) => (
							<SelectItem key={r} value={r}>
								{DATE_RANGES[r].label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select
					value={vehicleFilter}
					onValueChange={(v) =>
						setSearch({ vehicle: v === "all" ? undefined : v })
					}
				>
					<SelectTrigger
						className="h-9 w-full sm:w-56 sm:flex-none"
						aria-label="Vehicle"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="all">All vehicles</SelectItem>
						<SelectItem value={NO_VEHICLE}>No vehicle</SelectItem>
						{vehicleOptions.map((o) => (
							<SelectItem key={o.stock} value={o.stock}>
								{o.title === o.stock
									? `Stock ${o.stock}`
									: `${o.title} · ${o.stock}`}
								{o.count > 0 && ` (${o.count})`}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<button
					type="button"
					aria-pressed={dueOnly}
					onClick={() => setSearch({ due: dueOnly ? undefined : true })}
					className="h-9 rounded-md border px-3 text-sm font-medium text-muted-foreground transition-colors aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand"
				>
					Follow-ups due
				</button>
			</div>

			{!leads ? (
				<div className="space-y-2">
					{["a", "b", "c", "d"].map((k) => (
						<Skeleton key={k} className="h-10 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Card className="gap-0 py-0 shadow-none">
					<CardContent className="flex flex-col items-center gap-2 py-14 text-center text-sm text-muted-foreground">
						<Inbox className="size-6" />
						{leads.length === 0
							? "No leads yet. Website enquiries will appear here."
							: "No leads match these filters."}
					</CardContent>
				</Card>
			) : view === "board" ? (
				<LeadBoard leads={filtered} counts={counts} />
			) : (
				<>
					<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
						<LeadTable leads={paged} counts={counts} />
						{pagination}
					</div>
					<div className="space-y-2.5 md:hidden">
						{paged.map((l) => (
							<LeadCard
								key={l.id}
								lead={l}
								returning={(counts.get(l.customerKey) ?? 1) > 1}
							/>
						))}
						<div className="overflow-hidden rounded-lg border bg-card">
							{pagination}
						</div>
					</div>
				</>
			)}
		</div>
	);
}
