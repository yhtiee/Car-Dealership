import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
	BarChart3,
	Car,
	ChevronRight,
	Contact,
	CreditCard,
	DatabaseBackup,
	ExternalLink,
	LogOut,
	MapPin,
	Menu,
	Moon,
	Newspaper,
	PanelLeftClose,
	PanelLeftOpen,
	Plug,
	Plus,
	Settings,
	ShieldAlert,
	ShieldCheck,
	Star,
	Sun,
	Users,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Separator } from "#/components/ui/separator";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { hasPermission, type Permission } from "#/lib/admin/permissions";
import {
	fetchCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import { useAdminInventory } from "#/lib/admin/store";
import { useTheme } from "#/lib/theme";
import { adminLogoutFn } from "#/server/admin-auth.functions";
import { crmBadgeFn } from "#/server/admin-leads.functions";
import type { AdminSession } from "#/types/admin";

const NAV_ITEMS: {
	to:
		| "/admin/inventory"
		| "/admin/crm"
		| "/admin/reservations"
		| "/admin/analytics"
		| "/admin/featured"
		| "/admin/blog"
		| "/admin/locations"
		| "/admin/team"
		| "/admin/integrations"
		| "/admin/backup"
		| "/admin/settings";
	label: string;
	shortLabel: string;
	icon: typeof Car;
	permission?: Permission;
}[] = [
	{
		to: "/admin/inventory",
		label: "Inventory",
		shortLabel: "Inventory",
		icon: Car,
		permission: "inventory.read",
	},
	{
		to: "/admin/crm",
		label: "CRM",
		shortLabel: "CRM",
		icon: Contact,
		permission: "leads.read_all",
	},
	{
		to: "/admin/reservations",
		label: "Reservations",
		shortLabel: "Holds",
		icon: CreditCard,
		permission: "reservations.read",
	},
	{
		to: "/admin/analytics",
		label: "Analytics",
		shortLabel: "Analytics",
		icon: BarChart3,
		permission: "analytics.read",
	},
	{
		to: "/admin/featured",
		label: "Featured",
		shortLabel: "Featured",
		icon: Star,
		permission: "inventory.write_pricing_status",
	},
	{
		to: "/admin/blog",
		label: "Blog",
		shortLabel: "Blog",
		icon: Newspaper,
		permission: "blog.manage",
	},
	{
		to: "/admin/locations",
		label: "Locations",
		shortLabel: "Locations",
		icon: MapPin,
		permission: "locations.manage",
	},
	{
		to: "/admin/team",
		label: "Team",
		shortLabel: "Team",
		icon: Users,
		permission: "team.manage",
	},
	{
		to: "/admin/integrations",
		label: "Integrations",
		shortLabel: "Integrations",
		icon: Plug,
		permission: "integrations.manage",
	},
	{
		to: "/admin/backup",
		label: "Export & Backup",
		shortLabel: "Backup",
		icon: DatabaseBackup,
		permission: "backup.export",
	},
	{
		to: "/admin/settings",
		label: "Settings",
		shortLabel: "Settings",
		icon: Settings,
	},
];

/** Phone bottom bar: 4 major tabs + a 5th "More" tab that opens the sidebar drawer. */
const BOTTOM_NAV_ROUTES = new Set<string>([
	"/admin/inventory",
	"/admin/crm",
	"/admin/reservations",
	"/admin/analytics",
]);
const BOTTOM_NAV_ITEMS = NAV_ITEMS.filter((i) => BOTTOM_NAV_ROUTES.has(i.to));

function pageTitleFor(pathname: string): string {
	if (pathname.startsWith("/admin/inventory/new")) return "Add Vehicle";
	if (pathname.startsWith("/admin/inventory/")) return "Edit Vehicle";
	if (pathname.startsWith("/admin/inventory")) return "Inventory";
	if (pathname.startsWith("/admin/crm/leads")) return "Leads";
	if (pathname.startsWith("/admin/crm/customers")) return "Customers";
	if (pathname.startsWith("/admin/crm/appointments")) return "Appointments";
	if (pathname.startsWith("/admin/crm/templates")) return "Templates";
	if (pathname.startsWith("/admin/crm/spam")) return "Spam";
	if (pathname.startsWith("/admin/crm") || pathname.startsWith("/admin/leads"))
		return "CRM";
	if (pathname.startsWith("/admin/reservations")) return "Reservations";
	if (pathname.startsWith("/admin/analytics")) return "Analytics";
	if (pathname.startsWith("/admin/featured")) return "Homepage Featured";
	if (pathname.startsWith("/admin/blog/new")) return "New Post";
	if (pathname.startsWith("/admin/blog/")) return "Edit Post";
	if (pathname.startsWith("/admin/blog")) return "Blog";
	if (pathname.startsWith("/admin/locations")) return "Locations";
	if (pathname.startsWith("/admin/team")) return "Team";
	if (pathname.startsWith("/admin/integrations/financing"))
		return "Financing Providers";
	if (pathname.startsWith("/admin/integrations/feeds"))
		return "Marketplace Feeds";
	if (pathname.startsWith("/admin/integrations/dms")) return "DMS Sync";
	if (pathname.startsWith("/admin/integrations")) return "Integrations";
	if (pathname.startsWith("/admin/backup")) return "Export & Backup";
	if (pathname.startsWith("/admin/settings")) return "Settings";
	return "Admin";
}

type AdminParentRoute =
	| "/admin/inventory"
	| "/admin/blog"
	| "/admin/crm"
	| "/admin/integrations";

/** Returns the parent trail for nested admin routes so users can jump back in one click. */
function parentBreadcrumbFor(
	pathname: string,
): { to: AdminParentRoute; label: string } | null {
	if (
		pathname.startsWith("/admin/inventory/") &&
		pathname !== "/admin/inventory/"
	) {
		return { to: "/admin/inventory", label: "Inventory" };
	}
	if (pathname.startsWith("/admin/blog/") && pathname !== "/admin/blog/") {
		return { to: "/admin/blog", label: "Blog" };
	}
	if (pathname.startsWith("/admin/crm/") && pathname !== "/admin/crm/") {
		return { to: "/admin/crm", label: "CRM" };
	}
	if (
		pathname.startsWith("/admin/integrations/") &&
		pathname !== "/admin/integrations/"
	) {
		return { to: "/admin/integrations", label: "Integrations" };
	}
	return null;
}

const SIDEBAR_COLLAPSED_KEY = "admin:sidebar-collapsed";

/** In the collapsed (icon-only) sidebar, hovering or focusing an item names it. */
function RailTip({
	rail,
	label,
	children,
}: {
	rail: boolean;
	label: string;
	children: ReactNode;
}) {
	if (!rail) return children;
	return (
		<Tooltip>
			<TooltipTrigger asChild>{children}</TooltipTrigger>
			<TooltipContent side="right" sideOffset={8}>
				{label}
			</TooltipContent>
		</Tooltip>
	);
}

export function AdminShell({
	session,
	children,
}: {
	session: AdminSession;
	children: ReactNode;
}) {
	const location = useLocation();
	const navigate = useNavigate();
	const { theme, toggle } = useTheme();
	const { vehicles } = useAdminInventory();
	const { profile, refreshSession } = useAdminAuth();
	const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
	/** Desktop sidebar collapsed to icons; remembered on this device. */
	const [collapsed, setCollapsed] = useState(false);
	useEffect(() => {
		try {
			setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
		} catch {}
	}, []);
	const toggleCollapsed = () => {
		setCollapsed((c) => {
			try {
				localStorage.setItem(SIDEBAR_COLLAPSED_KEY, c ? "0" : "1");
			} catch {}
			return !c;
		});
	};
	/** New leads + follow-ups due: cached 60s so route clicks do not spam Postgres. */
	const [crmBadge, setCrmBadge] = useState(0);
	const canReadLeads = hasPermission(session, "leads.read_all");
	// biome-ignore lint/correctness/useExhaustiveDependencies: refresh badge when stale
	useEffect(() => {
		if (!canReadLeads) return;
		let cancelled = false;
		fetchCachedAdminData("crm:badge", () => crmBadgeFn())
			.then((b) => {
				if (!cancelled) setCrmBadge(b.newCount + b.dueCount);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [canReadLeads, location.pathname]);
	const twoFactorEnabled = profile?.twoFactorEnabled ?? false;
	const canWriteInventory = hasPermission(session, "inventory.write_details");
	const visibleNavItems = NAV_ITEMS.filter(
		(item) => !item.permission || hasPermission(session, item.permission),
	);
	const visibleBottomNavItems = BOTTOM_NAV_ITEMS.filter(
		(item) => !item.permission || hasPermission(session, item.permission),
	);

	const activeCount = vehicles.filter(
		(v) => !v.archived && v.published && v.status !== "sold",
	).length;
	const featuredCount = vehicles.filter(
		(v) =>
			!v.archived &&
			v.published &&
			v.status !== "sold" &&
			v.featuredOrder !== null,
	).length;

	const isActive = (to: string) => {
		if (to === "/admin/inventory") {
			return location.pathname.startsWith("/admin/inventory");
		}
		return location.pathname.startsWith(to);
	};

	const handleSignOut = async () => {
		try {
			await adminLogoutFn();
		} finally {
			invalidateAdminCache();
			await refreshSession();
			toast.success("Signed out");
			navigate({ to: "/admin/login" });
		}
	};

	/** Sidebar body. `rail` = collapsed desktop sidebar: icons only, names in tooltips. */
	const renderSidebar = (rail: boolean) => (
		<div className="flex h-full flex-col font-sans">
			{/* Brand header matching homepage */}
			<div
				className={cn(
					"flex h-15 shrink-0 items-center gap-2",
					rail ? "justify-center px-2" : "justify-between px-4",
				)}
			>
				<Link
					to="/admin/inventory"
					onClick={() => setMobileMenuOpen(false)}
					className="flex min-w-0 items-center gap-2"
				>
					{rail ? (
						<img
							src="/brand/icon-48.png"
							alt="Auto Royal"
							className="size-7 rounded-md"
						/>
					) : (
						<>
							<img
								src="/brand/logo-on-dark.png"
								alt="Auto Royal"
								className="h-6 w-auto light:hidden"
							/>
							<img
								src="/brand/logo-on-light.png"
								alt="Auto Royal"
								className="hidden h-6 w-auto light:block"
							/>
						</>
					)}
				</Link>
				{!rail && (
					<span className="rounded-md border px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
						Admin
					</span>
				)}
			</div>

			<Separator />

			{/* Primary action */}
			{canWriteInventory && (
				<div className={rail ? "px-2.5 py-3" : "p-3"}>
					<RailTip rail={rail} label="Add vehicle">
						<Button
							asChild
							size="admin"
							className={cn(
								"w-full",
								rail ? "justify-center px-0" : "justify-start",
							)}
							onClick={() => setMobileMenuOpen(false)}
						>
							<Link to="/admin/inventory/new">
								<Plus className="size-4" />
								<span className={rail ? "sr-only" : undefined}>
									Add vehicle
								</span>
							</Link>
						</Button>
					</RailTip>
				</div>
			)}

			{/* Navigation */}
			<nav
				className="flex-1 space-y-1 overflow-y-auto px-2.5 py-1"
				aria-label="Admin navigation"
			>
				{visibleNavItems.map((item) => {
					const Icon = item.icon;
					const active = isActive(item.to);
					const count =
						item.to === "/admin/inventory"
							? activeCount
							: item.to === "/admin/featured"
								? featuredCount
								: null;
					const crmCount = item.to === "/admin/crm" ? crmBadge : 0;
					const tip =
						count !== null
							? `${item.label} · ${count}`
							: crmCount > 0
								? `${item.label} · ${crmCount} new or due`
								: item.label;

					return (
						<RailTip key={item.to} rail={rail} label={tip}>
							<Link
								to={item.to}
								onClick={() => setMobileMenuOpen(false)}
								className={cn(
									"relative flex items-center gap-2.5 rounded-md py-2 text-sm font-medium transition-colors",
									rail ? "justify-center px-0" : "px-3",
									active
										? "bg-muted text-foreground"
										: "text-text-2 hover:bg-muted/60 hover:text-foreground",
								)}
							>
								<Icon
									className={cn("size-4 shrink-0", active && "text-brand")}
									aria-hidden
								/>
								<span className={rail ? "sr-only" : "flex-1 truncate"}>
									{item.label}
								</span>
								{!rail && count !== null && (
									<span className="text-xs font-medium tabular-nums text-muted-foreground">
										{count}
									</span>
								)}
								{crmCount > 0 &&
									(rail ? (
										<span
											className="absolute top-1.5 right-2.5 size-2 rounded-full bg-brand"
											aria-hidden
										/>
									) : (
										<span
											className="min-w-5 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white tabular-nums"
											title="New leads and follow-ups due"
										>
											{crmCount}
										</span>
									))}
							</Link>
						</RailTip>
					);
				})}
			</nav>

			{/* Footer utilities */}
			<div className="space-y-1 border-t p-2.5">
				<RailTip rail={rail} label="View homepage">
					<Link
						to="/"
						onClick={() => setMobileMenuOpen(false)}
						className={cn(
							"flex items-center rounded-md py-2 text-sm font-medium text-text-2 transition-colors hover:bg-muted/60 hover:text-foreground",
							rail ? "justify-center px-0" : "justify-between px-3",
						)}
					>
						<span className={rail ? "sr-only" : undefined}>View homepage</span>
						<ExternalLink className="size-3.5" aria-hidden />
					</Link>
				</RailTip>
				<RailTip
					rail={rail}
					label={theme === "dark" ? "Light theme" : "Dark theme"}
				>
					<button
						type="button"
						onClick={toggle}
						className={cn(
							"flex w-full items-center rounded-md py-2 text-sm font-medium text-text-2 transition-colors hover:bg-muted/60 hover:text-foreground",
							rail ? "justify-center px-0" : "justify-between px-3",
						)}
					>
						<span className={rail ? "sr-only" : undefined}>
							{theme === "dark" ? "Light theme" : "Dark theme"}
						</span>
						{theme === "dark" ? (
							<Sun className="size-4" aria-hidden />
						) : (
							<Moon className="size-4" aria-hidden />
						)}
					</button>
				</RailTip>

				<Separator className="my-1.5" />

				{rail ? (
					<RailTip
						rail
						label={`${session.name} · Settings${twoFactorEnabled ? "" : " (2FA off)"}`}
					>
						<Link
							to="/admin/settings"
							className={cn(
								"relative flex items-center justify-center rounded-md py-2 transition-colors hover:bg-muted/60",
								isActive("/admin/settings")
									? "bg-muted text-brand"
									: "text-text-2 hover:text-foreground",
							)}
						>
							<Settings className="size-4" aria-hidden />
							<span className="sr-only">Settings</span>
							{!twoFactorEnabled && (
								<span
									className="absolute top-1.5 right-2.5 size-2 rounded-full bg-warning"
									aria-hidden
								/>
							)}
						</Link>
					</RailTip>
				) : (
					<Link
						to="/admin/settings"
						onClick={() => setMobileMenuOpen(false)}
						className="block rounded-md px-3 py-2 transition-colors hover:bg-muted/60"
					>
						<div className="flex items-center justify-between gap-2">
							<span className="truncate text-sm font-medium text-foreground">
								{session.name}
							</span>
							{twoFactorEnabled ? (
								<span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-success">
									<ShieldCheck className="size-3.5" aria-hidden />
									2FA
								</span>
							) : (
								<span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-warning">
									<ShieldAlert className="size-3.5" aria-hidden />
									2FA Off
								</span>
							)}
						</div>
						<p className="mt-0.5 truncate text-xs text-muted-foreground">
							{session.email}
						</p>
					</Link>
				)}

				<RailTip rail={rail} label="Sign out">
					<button
						type="button"
						onClick={handleSignOut}
						className={cn(
							"flex w-full items-center gap-2 rounded-md py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-destructive",
							rail ? "justify-center px-0" : "px-3",
						)}
					>
						<LogOut className="size-4" aria-hidden />
						<span className={rail ? "sr-only" : undefined}>Sign out</span>
					</button>
				</RailTip>
			</div>
		</div>
	);

	const showHeaderAddBtn =
		canWriteInventory && !location.pathname.startsWith("/admin/inventory/new");
	const parentCrumb = parentBreadcrumbFor(location.pathname);
	const currentTitle = pageTitleFor(location.pathname);

	return (
		<div className="flex min-h-svh bg-background font-sans text-foreground">
			{/* Desktop sidebar */}
			<aside
				className={cn(
					"sticky top-0 hidden h-svh shrink-0 overflow-x-hidden border-r bg-card transition-[width] duration-200 ease-out lg:block",
					collapsed ? "w-16" : "w-60",
				)}
			>
				{renderSidebar(collapsed)}
			</aside>

			{/* Main workspace column */}
			<div className="flex min-w-0 flex-1 flex-col">
				{/* Sticky top header */}
				<header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b bg-background/90 px-4 backdrop-blur-sm lg:px-6">
					<div className="flex min-w-0 items-center gap-2.5">
						<Tooltip>
							<TooltipTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="admin-icon"
									className="-ml-2 hidden text-muted-foreground lg:inline-flex"
									aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
									aria-pressed={collapsed}
									onClick={toggleCollapsed}
								>
									{collapsed ? (
										<PanelLeftOpen className="size-[18px]" />
									) : (
										<PanelLeftClose className="size-[18px]" />
									)}
								</Button>
							</TooltipTrigger>
							<TooltipContent side="bottom">
								{collapsed ? "Expand sidebar" : "Collapse sidebar"}
							</TooltipContent>
						</Tooltip>
						<Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
							<SheetTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="admin-icon"
									className="lg:hidden"
									aria-label="Open menu"
								>
									<Menu className="size-5" />
								</Button>
							</SheetTrigger>
							<SheetContent side="left" className="w-64 p-0">
								<SheetHeader className="sr-only">
									<SheetTitle>Admin Navigation</SheetTitle>
								</SheetHeader>
								{renderSidebar(false)}
							</SheetContent>
						</Sheet>
						{parentCrumb ? (
							<nav
								aria-label="Breadcrumb"
								className="flex min-w-0 items-center gap-1.5 text-sm sm:text-base"
							>
								<Link
									to={parentCrumb.to}
									className="shrink-0 font-medium text-muted-foreground transition-colors hover:text-foreground"
								>
									{parentCrumb.label}
								</Link>
								<ChevronRight
									className="size-4 shrink-0 text-muted-foreground/70"
									aria-hidden
								/>
								<h1 className="truncate font-semibold tracking-[-0.02em] text-foreground">
									{currentTitle}
								</h1>
							</nav>
						) : (
							<h1 className="truncate text-lg font-semibold tracking-[-0.02em]">
								{currentTitle}
							</h1>
						)}
					</div>

					<div className="flex items-center gap-1.5">
						<Button
							asChild
							variant="ghost"
							size="admin-icon"
							className={cn(
								"relative lg:hidden",
								isActive("/admin/settings") && "bg-muted text-brand",
							)}
						>
							<Link
								to="/admin/settings"
								aria-label={
									twoFactorEnabled ? "Settings" : "Settings (2FA is off)"
								}
								aria-current={isActive("/admin/settings") ? "page" : undefined}
							>
								<Settings className="size-[18px]" />
								{!twoFactorEnabled && (
									<span
										aria-hidden
										className="absolute top-1.5 right-1.5 size-2 rounded-full bg-warning ring-2 ring-background"
									/>
								)}
							</Link>
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="admin-icon"
							onClick={toggle}
							className="lg:hidden"
							aria-label="Toggle theme"
						>
							{theme === "dark" ? (
								<Sun className="size-4" />
							) : (
								<Moon className="size-4" />
							)}
						</Button>
						{showHeaderAddBtn && (
							<Button asChild size="admin-sm" className="lg:hidden">
								<Link to="/admin/inventory/new">
									<Plus className="size-4" />
									Add
								</Link>
							</Button>
						)}
						<Button
							asChild
							variant="outline"
							size="admin-sm"
							className="hidden lg:inline-flex"
						>
							<Link to="/">
								Homepage
								<ExternalLink className="size-3.5" />
							</Link>
						</Button>
					</div>
				</header>

				{/* Page content */}
				<main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 pb-24 lg:px-6 lg:py-6 lg:pb-10">
					{children}
				</main>
			</div>

			{/* Mobile bottom nav (thumb-reachable) */}
			<nav
				aria-label="Mobile admin navigation"
				className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur-md lg:hidden"
				style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
			>
				<div
					className="grid"
					style={{
						gridTemplateColumns: `repeat(${visibleBottomNavItems.length + 1}, minmax(0, 1fr))`,
					}}
				>
					{visibleBottomNavItems.map((item) => {
						const Icon = item.icon;
						const active = isActive(item.to);
						return (
							<Link
								key={item.to}
								to={item.to}
								className={cn(
									"flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
									active ? "text-brand" : "text-muted-foreground",
								)}
							>
								<span className="relative">
									<Icon className="size-[18px]" aria-hidden />
									{item.to === "/admin/crm" && crmBadge > 0 && (
										<span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums">
											{crmBadge > 99 ? "99+" : crmBadge}
										</span>
									)}
								</span>
								<span>{item.shortLabel}</span>
							</Link>
						);
					})}
					<button
						type="button"
						onClick={() => setMobileMenuOpen(true)}
						aria-label="More admin sections"
						aria-expanded={mobileMenuOpen}
						className={cn(
							"flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors",
							mobileMenuOpen ||
								!visibleBottomNavItems.some((item) => isActive(item.to))
								? "text-brand"
								: "text-muted-foreground",
						)}
					>
						<Menu className="size-[18px]" aria-hidden />
						<span>More</span>
					</button>
				</div>
			</nav>
		</div>
	);
}
