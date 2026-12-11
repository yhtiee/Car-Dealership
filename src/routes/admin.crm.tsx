import {
	createFileRoute,
	Link,
	Outlet,
	useLocation,
} from "@tanstack/react-router";
import { cn } from "cn";
import { Loader2, RefreshCw } from "lucide-react";
import { CrmProvider, useCrm } from "#/components/admin/crm/crm-context";
import { CustomerSheet } from "#/components/admin/crm/customer-sheet";
import { LeadSheet } from "#/components/admin/crm/lead-detail";
import { Button } from "#/components/ui/button";

export const Route = createFileRoute("/admin/crm")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "CRM — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: CrmLayout,
});

const TABS = [
	{ to: "/admin/crm", label: "Today", exact: true },
	{ to: "/admin/crm/leads", label: "Leads" },
	{ to: "/admin/crm/customers", label: "Customers" },
	{ to: "/admin/crm/appointments", label: "Appointments" },
	{ to: "/admin/crm/templates", label: "Templates" },
	{ to: "/admin/crm/spam", label: "Spam" },
] as const;

function CrmLayout() {
	return (
		<CrmProvider>
			<CrmFrame />
		</CrmProvider>
	);
}

function CrmFrame() {
	const { loading, refresh, spamCount } = useCrm();
	const { pathname } = useLocation();
	const active = (to: string, exact?: boolean) =>
		exact ? pathname === to || pathname === `${to}/` : pathname.startsWith(to);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h2 className="text-lg font-semibold">CRM</h2>
					<p className="text-sm text-muted-foreground">
						Every enquiry, every customer, and what to do next.
					</p>
				</div>
				<Button
					variant="outline"
					size="admin"
					onClick={refresh}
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

			<nav
				aria-label="CRM sections"
				className="-mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
			>
				<div className="flex min-w-max gap-1">
					{TABS.map((t) => (
						<Link
							key={t.to}
							to={t.to}
							className={cn(
								"-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
								active(t.to, "exact" in t ? t.exact : false)
									? "border-brand text-foreground"
									: "border-transparent text-muted-foreground hover:text-foreground",
							)}
						>
							{t.label}
							{t.to === "/admin/crm/spam" && spamCount > 0 && (
								<span className="rounded-full bg-muted px-1.5 py-px text-[11px] font-semibold tabular-nums text-muted-foreground">
									{spamCount}
								</span>
							)}
						</Link>
					))}
				</div>
			</nav>

			<Outlet />
			<LeadSheet />
			<CustomerSheet />
		</div>
	);
}
