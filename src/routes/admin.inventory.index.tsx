import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
	Archive,
	ArchiveRestore,
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	Camera,
	Copy,
	Download,
	Eye,
	EyeOff,
	GripVertical,
	Link2,
	MoreHorizontal,
	Pencil,
	Plus,
	Search,
	Star,
	Trash2,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { InventorySkeleton } from "#/components/admin/admin-skeletons";
import {
	DEFAULT_INVENTORY_COLUMNS,
	INVENTORY_COLUMN_META,
	type InventoryColumnId,
	InventoryColumnsPopover,
	normaliseColumnOrder,
	reorderColumnIds,
} from "#/components/admin/inventory-columns-popover";
import { MarkSoldDialog } from "#/components/admin/mark-sold-dialog";
import { AdminPagination } from "#/components/admin/pagination-bar";
import {
	PromoTag,
	PromotionNotices,
} from "#/components/admin/promotion-notices";
import { QuickPricePopover } from "#/components/admin/quick-price-popover";
import {
	ActiveLotIll,
	AvailableCarIll,
	ComingSoonIll,
	FeaturedStarIll,
	ReservedHoldIll,
	SoldTagIll,
} from "#/components/admin/stat-illustrations";
import {
	ListingStatusDropdown,
	StatusDropdown,
} from "#/components/admin/status-control";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
import { VehicleThumb } from "#/components/admin/vehicle-thumb";
import {
	type InventoryViewMode,
	ViewModeSwitcher,
} from "#/components/admin/view-mode-switcher";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "#/components/ui/tabs";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { daysSince } from "#/lib/admin/analytics";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { useAdminInventory } from "#/lib/admin/store";
import { miles } from "#/lib/format";
import { type AdminVehicle, STATUS_OPTIONS } from "#/types/admin";
import {
	CATEGORIES,
	CATEGORY_META,
	type Category,
	type VehicleStatus,
} from "#/types/vehicle";

export const Route = createFileRoute("/admin/inventory/")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Inventory — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminInventoryPage,
});

type InventoryTab = "active" | "sold" | "drafts" | "archived";
type SortDir = "asc" | "desc";
type SortState = { column: InventoryColumnId; dir: SortDir };

const STATUS_SORT_RANK: Record<VehicleStatus, number> = {
	available: 0,
	coming_soon: 1,
	reserved: 2,
	pending: 3,
	sold: 4,
};

const DEFAULT_SORT_DIR: Record<InventoryColumnId, SortDir> = {
	vehicle: "asc",
	price: "asc",
	listing: "desc",
	status: "asc",
	dateAdded: "desc",
	mileage: "asc",
	days: "desc",
	featured: "desc",
};

const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
});

const FULL_DATE_FMT = new Intl.DateTimeFormat("en-US", {
	month: "short",
	day: "numeric",
	year: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

function formatDateAdded(iso: string): { short: string; full: string } {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return { short: "—", full: "" };
	return {
		short: SHORT_DATE_FMT.format(d),
		full: FULL_DATE_FMT.format(d),
	};
}

function sortStateToPreset(s: SortState): string {
	if (s.column === "dateAdded" && s.dir === "desc") return "newest";
	if (s.column === "dateAdded" && s.dir === "asc") return "oldest";
	if (s.column === "days" && s.dir === "desc") return "oldest";
	if (s.column === "price" && s.dir === "asc") return "price_asc";
	if (s.column === "price" && s.dir === "desc") return "price_desc";
	if (s.column === "mileage" && s.dir === "asc") return "miles_asc";
	if (s.column === "vehicle" && s.dir === "asc") return "title_asc";
	return "custom";
}

function AdminInventoryPage() {
	const navigate = useNavigate();
	const { profile } = useAdminAuth();
	const {
		hydrated,
		vehicles,
		updatePrice,
		updateStatus,
		bulkUpdateStatus,
		toggleFeatured,
		bulkToggleFeatured,
		setVehiclesPublished,
		archiveVehicles,
		restoreVehicles,
		deleteVehiclePermanently,
		duplicateVehicle,
		exportSelectedCsv,
	} = useAdminInventory();

	const [tab, setTab] = useState<InventoryTab>("active");
	const [query, setQuery] = useState("");
	const [statusFilter, setStatusFilter] = useState<VehicleStatus | "all">(
		"all",
	);
	const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
	const [featuredOnly, setFeaturedOnly] = useState(false);
	const [sort, setSort] = useState<SortState>({
		column: "dateAdded",
		dir: "desc",
	});
	const [viewMode, setViewMode] = useState<InventoryViewMode>("rows");
	const [columnOrder, setColumnOrder] = useState<InventoryColumnId[]>(
		DEFAULT_INVENTORY_COLUMNS,
	);
	const [dragColId, setDragColId] = useState<InventoryColumnId | null>(null);
	const [overColId, setOverColId] = useState<InventoryColumnId | null>(null);

	useEffect(() => {
		try {
			const saved = window.localStorage.getItem("auto_royal_admin_inv_view_v1");
			if (saved === "rows" || saved === "grid") {
				setViewMode(saved);
			}
			const savedCols = window.localStorage.getItem(
				"auto_royal_admin_inv_cols_v1",
			);
			if (savedCols) {
				setColumnOrder(normaliseColumnOrder(JSON.parse(savedCols)));
			}
		} catch {
			// Ignore storage access errors
		}
	}, []);

	const handleViewModeChange = (next: InventoryViewMode) => {
		setViewMode(next);
		try {
			window.localStorage.setItem("auto_royal_admin_inv_view_v1", next);
		} catch {
			// Ignore storage errors
		}
	};

	const handleColumnOrderChange = (next: InventoryColumnId[]) => {
		setColumnOrder(next);
		try {
			window.localStorage.setItem(
				"auto_royal_admin_inv_cols_v1",
				JSON.stringify(next),
			);
		} catch {
			// Ignore storage errors
		}
	};

	const handleColumnSort = (col: InventoryColumnId) => {
		setSort((prev) =>
			prev.column === col
				? { column: col, dir: prev.dir === "asc" ? "desc" : "asc" }
				: { column: col, dir: DEFAULT_SORT_DIR[col] },
		);
	};

	const handlePresetSortChange = (preset: string) => {
		switch (preset) {
			case "oldest":
				setSort({ column: "dateAdded", dir: "asc" });
				break;
			case "price_asc":
				setSort({ column: "price", dir: "asc" });
				break;
			case "price_desc":
				setSort({ column: "price", dir: "desc" });
				break;
			case "miles_asc":
				setSort({ column: "mileage", dir: "asc" });
				break;
			case "title_asc":
				setSort({ column: "vehicle", dir: "asc" });
				break;
			default:
				setSort({ column: "dateAdded", dir: "desc" });
				break;
		}
	};

	const filterKey = `${tab}|${query}|${statusFilter}|${categoryFilter}|${featuredOnly}|${sort.column}:${sort.dir}`;
	const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
	const [pageSize, setPageSize] = useState(10);
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const page = pageState.key === filterKey ? pageState.page : 1;
	const setPage = (nextPage: number) =>
		setPageState({ key: filterKey, page: nextPage });

	// Modals
	const [soldTarget, setSoldTarget] = useState<AdminVehicle | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<AdminVehicle | null>(null);
	const [mfaDeleteTarget, setMfaDeleteTarget] = useState<AdminVehicle | null>(
		null,
	);
	const [archiveAllSoldOpen, setArchiveAllSoldOpen] = useState(false);

	const counts = useMemo(() => {
		let active = 0;
		let available = 0;
		let comingSoon = 0;
		let reserved = 0;
		let pending = 0;
		let sold = 0;
		let drafts = 0;
		let archived = 0;
		let featured = 0;

		for (const v of vehicles) {
			if (v.archived) {
				archived++;
				continue;
			}
			if (!v.published) {
				drafts++;
				continue;
			}
			if (v.status === "sold") {
				sold++;
				continue;
			}
			active++;
			if (v.status === "available") available++;
			if (v.status === "coming_soon") comingSoon++;
			if (v.status === "reserved") reserved++;
			if (v.status === "pending") pending++;
			if (v.featuredOrder !== null) featured++;
		}
		return {
			active,
			available,
			comingSoon,
			reserved,
			pending,
			sold,
			drafts,
			archived,
			featured,
		};
	}, [vehicles]);

	const filtered = useMemo(() => {
		const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		const list = vehicles.filter((v) => {
			if (tab === "archived" && !v.archived) return false;
			if (tab !== "archived" && v.archived) return false;
			if (tab === "drafts" && v.published) return false;
			if (tab === "sold" && (!v.published || v.status !== "sold")) return false;
			if (tab === "active" && (!v.published || v.status === "sold"))
				return false;

			if (
				tab === "active" &&
				statusFilter !== "all" &&
				v.status !== statusFilter
			) {
				return false;
			}
			if (categoryFilter !== "all" && v.category !== categoryFilter) {
				return false;
			}
			if (featuredOnly && v.featuredOrder === null) return false;

			if (terms.length) {
				const hay = [
					v.fullTitle,
					v.stock,
					v.vin,
					v.make,
					v.model,
					v.trim,
					v.exteriorColor,
					v.category,
				]
					.join(" ")
					.toLowerCase();
				if (!terms.every((t) => hay.includes(t))) return false;
			}
			return true;
		});

		const dirMult = sort.dir === "asc" ? 1 : -1;
		return [...list].sort((a, b) => {
			let cmp = 0;
			switch (sort.column) {
				case "vehicle":
					cmp = a.fullTitle.localeCompare(b.fullTitle);
					break;
				case "price":
					cmp = a.price - b.price;
					break;
				case "listing":
					cmp = Number(a.published) - Number(b.published);
					break;
				case "status":
					cmp = STATUS_SORT_RANK[a.status] - STATUS_SORT_RANK[b.status];
					break;
				case "dateAdded":
					cmp = a.listedAt.localeCompare(b.listedAt);
					break;
				case "mileage":
					cmp = a.mileage - b.mileage;
					break;
				case "days":
					cmp = daysSince(a.listedAt) - daysSince(b.listedAt);
					break;
				case "featured": {
					const aFeatured = a.featuredOrder !== null ? 1 : 0;
					const bFeatured = b.featuredOrder !== null ? 1 : 0;
					if (aFeatured !== bFeatured) {
						cmp = aFeatured - bFeatured;
					} else if (a.featuredOrder !== null && b.featuredOrder !== null) {
						cmp = b.featuredOrder - a.featuredOrder;
					}
					break;
				}
			}
			if (cmp !== 0) return cmp * dirMult;
			return b.listedAt.localeCompare(a.listedAt);
		});
	}, [vehicles, tab, statusFilter, categoryFilter, featuredOnly, query, sort]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
	const safePage = Math.min(page, totalPages);

	const paged = useMemo(() => {
		const start = (safePage - 1) * pageSize;
		return filtered.slice(start, start + pageSize);
	}, [filtered, safePage, pageSize]);

	const allVisibleSelected =
		paged.length > 0 && paged.every((v) => selectedIds.includes(v.id));

	const toggleSelectAll = (checked: boolean) => {
		const pageIds = paged.map((v) => v.id);
		setSelectedIds((prev) =>
			checked
				? [...new Set([...prev, ...pageIds])]
				: prev.filter((id) => !pageIds.includes(id)),
		);
	};

	const toggleSelectOne = (id: number, checked: boolean) => {
		setSelectedIds((prev) =>
			checked ? [...new Set([...prev, id])] : prev.filter((x) => x !== id),
		);
	};

	const handleStatusChange = async (
		vehicle: AdminVehicle,
		next: VehicleStatus,
	) => {
		if (next === "sold") {
			setSoldTarget(vehicle);
			return;
		}
		const prevStatus = vehicle.status;
		try {
			await updateStatus(vehicle.id, next);
			toast.success(`${vehicle.title} marked ${next.replace("_", " ")}`, {
				action: {
					label: "Undo",
					onClick: () => {
						void updateStatus(vehicle.id, prevStatus);
					},
				},
			});
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update vehicle status",
			);
		}
	};

	const handlePublishToggle = async (
		vehicle: AdminVehicle,
		nextPublished: boolean,
	) => {
		const prevPublished = vehicle.published;
		try {
			await setVehiclesPublished([vehicle.id], nextPublished);
			toast.success(
				nextPublished
					? `Published ${vehicle.title} to storefront`
					: `Unpublished ${vehicle.title} to drafts`,
				{
					action: {
						label: "Undo",
						onClick: () => {
							void setVehiclesPublished([vehicle.id], prevPublished);
						},
					},
				},
			);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update listing status",
			);
		}
	};

	const handleBulkPublish = async (ids: number[], nextPublished: boolean) => {
		if (!ids.length) return;
		try {
			await setVehiclesPublished(ids, nextPublished);
			setSelectedIds([]);
			toast.success(
				nextPublished
					? `Published ${ids.length} vehicle(s) to storefront`
					: `Unpublished ${ids.length} vehicle(s) to drafts`,
				{
					action: {
						label: "Undo",
						onClick: () => {
							void setVehiclesPublished(ids, !nextPublished);
						},
					},
				},
			);
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Failed to update selected listings",
			);
		}
	};

	const handleCopyShareLink = (vehicle: AdminVehicle) => {
		const url = `${window.location.origin}/vehicle/${vehicle.slug}`;
		navigator.clipboard?.writeText(url).then(
			() => toast.success("Listing link copied"),
			() => toast.info(url),
		);
	};

	const handleDuplicate = async (vehicle: AdminVehicle) => {
		const copy = await duplicateVehicle(vehicle.id);
		if (copy) {
			toast.success(`Created draft copy (${copy.stock})`);
			navigate({ to: "/admin/inventory/$id", params: { id: String(copy.id) } });
		}
	};

	const handleArchive = async (ids: number[], label?: string) => {
		await archiveVehicles(ids);
		setSelectedIds([]);
		toast.success(label ?? `Archived ${ids.length} vehicle(s)`, {
			action: {
				label: "Undo",
				onClick: () => {
					void restoreVehicles(ids);
				},
			},
		});
	};

	const soldVehicleIds = useMemo(
		() =>
			vehicles
				.filter((v) => !v.archived && v.published && v.status === "sold")
				.map((v) => v.id),
		[vehicles],
	);

	const clearFilters = () => {
		setQuery("");
		setStatusFilter("all");
		setCategoryFilter("all");
		setFeaturedOnly(false);
	};

	const hasFilters =
		Boolean(query.trim()) ||
		statusFilter !== "all" ||
		categoryFilter !== "all" ||
		featuredOnly;

	if (!hydrated) {
		return <InventorySkeleton />;
	}

	return (
		<div className="min-w-0 space-y-5">
			<PromotionNotices />
			{/* Top quiet status summary strip (clickable filters with minimalist illustrations) */}
			<div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
				{[
					{
						label: "Active",
						value: counts.active,
						Ill: ActiveLotIll,
						active: tab === "active" && statusFilter === "all" && !featuredOnly,
						onClick: () => {
							setTab("active");
							setStatusFilter("all");
							setFeaturedOnly(false);
						},
					},
					{
						label: "Available",
						value: counts.available,
						dot: "bg-success",
						Ill: AvailableCarIll,
						active: tab === "active" && statusFilter === "available",
						onClick: () => {
							setTab("active");
							setStatusFilter("available");
							setFeaturedOnly(false);
						},
					},
					{
						label: "Coming Soon",
						value: counts.comingSoon,
						dot: "bg-info",
						Ill: ComingSoonIll,
						active: tab === "active" && statusFilter === "coming_soon",
						onClick: () => {
							setTab("active");
							setStatusFilter("coming_soon");
							setFeaturedOnly(false);
						},
					},
					{
						label: "Reserved / Pending",
						value: counts.reserved + counts.pending,
						dot: "bg-warning",
						Ill: ReservedHoldIll,
						active:
							tab === "active" &&
							(statusFilter === "reserved" || statusFilter === "pending"),
						onClick: () => {
							setTab("active");
							setStatusFilter(counts.reserved > 0 ? "reserved" : "pending");
							setFeaturedOnly(false);
						},
					},
					{
						label: "Sold",
						value: counts.sold,
						dot: "bg-muted-foreground",
						Ill: SoldTagIll,
						active: tab === "sold",
						onClick: () => {
							setTab("sold");
							setStatusFilter("all");
							setFeaturedOnly(false);
						},
					},
					{
						label: "Featured",
						value: counts.featured,
						dot: "bg-primary",
						Ill: FeaturedStarIll,
						active: tab === "active" && featuredOnly,
						onClick: () => {
							setTab("active");
							setStatusFilter("all");
							setFeaturedOnly((f) => !f);
						},
					},
				].map((tile) => {
					const Illustration = tile.Ill;
					return (
						<button
							key={tile.label}
							type="button"
							onClick={tile.onClick}
							className={cn(
								"flex min-w-0 items-center justify-between gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-border-strong",
								tile.active && "border-primary/60 bg-muted/40",
							)}
						>
							<div className="min-w-0">
								<span className="flex items-center gap-1.5 text-xs text-muted-foreground">
									{tile.dot && (
										<span
											className={cn("size-1.5 shrink-0 rounded-full", tile.dot)}
										/>
									)}
									<span className="truncate">{tile.label}</span>
								</span>
								<span className="mt-1 block text-xl font-semibold tracking-tight tabular-nums">
									{tile.value}
								</span>
							</div>
							<Illustration className="size-8 opacity-90" />
						</button>
					);
				})}
			</div>

			{/* Tabs + Primary Add action */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<Tabs
					value={tab}
					onValueChange={(v) => {
						setTab(v as InventoryTab);
						setSelectedIds([]);
						if (v !== "active") {
							setStatusFilter("all");
							setFeaturedOnly(false);
						}
					}}
				>
					<TabsList>
						<TabsTrigger value="active" className="gap-1.5 text-xs sm:text-sm">
							Active
							<span className="text-xs tabular-nums text-muted-foreground">
								{counts.active}
							</span>
						</TabsTrigger>
						<TabsTrigger value="sold" className="gap-1.5 text-xs sm:text-sm">
							Sold
							<span className="text-xs tabular-nums text-muted-foreground">
								{counts.sold}
							</span>
						</TabsTrigger>
						<TabsTrigger value="drafts" className="gap-1.5 text-xs sm:text-sm">
							Drafts
							<span className="text-xs tabular-nums text-muted-foreground">
								{counts.drafts}
							</span>
						</TabsTrigger>
						<TabsTrigger
							value="archived"
							className="gap-1.5 text-xs sm:text-sm"
						>
							Archived
							<span className="text-xs tabular-nums text-muted-foreground">
								{counts.archived}
							</span>
						</TabsTrigger>
					</TabsList>
				</Tabs>

				<div className="flex items-center gap-2">
					{tab === "sold" && soldVehicleIds.length > 0 && (
						<Button
							type="button"
							variant="outline"
							size="admin"
							onClick={() => setArchiveAllSoldOpen(true)}
						>
							<Archive className="size-4" />
							Archive all sold ({soldVehicleIds.length})
						</Button>
					)}
					<Button asChild size="admin" className="hidden sm:inline-flex">
						<Link to="/admin/inventory/new">
							<Plus className="size-4" />
							Add vehicle
						</Link>
					</Button>
				</div>
			</div>

			{/* Search & Filter toolbar */}
			<div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
				<div className="relative flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search by VIN, stock #, make, model, or color…"
						className="pl-9"
					/>
					{query && (
						<button
							type="button"
							onClick={() => setQuery("")}
							className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
							aria-label="Clear search"
						>
							<X className="size-3.5" />
						</button>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{tab === "active" && (
						<Select
							value={statusFilter}
							onValueChange={(v) => setStatusFilter(v as VehicleStatus | "all")}
						>
							<SelectTrigger className="w-[140px]">
								<SelectValue placeholder="Status" />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All statuses</SelectItem>
								{STATUS_OPTIONS.filter((s) => s.value !== "sold").map((s) => (
									<SelectItem key={s.value} value={s.value}>
										{s.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}

					<Select
						value={categoryFilter}
						onValueChange={(v) => setCategoryFilter(v as Category | "all")}
					>
						<SelectTrigger className="w-[136px]">
							<SelectValue placeholder="Category" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All categories</SelectItem>
							{CATEGORIES.map((c) => (
								<SelectItem key={c} value={c}>
									{CATEGORY_META[c].label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>

					<Select
						value={sortStateToPreset(sort)}
						onValueChange={handlePresetSortChange}
					>
						<SelectTrigger className="w-[158px]">
							<SelectValue placeholder="Sort by" />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="newest">Newest added</SelectItem>
							<SelectItem value="oldest">Oldest added</SelectItem>
							<SelectItem value="price_asc">Price: low to high</SelectItem>
							<SelectItem value="price_desc">Price: high to low</SelectItem>
							<SelectItem value="miles_asc">Lowest mileage</SelectItem>
							<SelectItem value="title_asc">Vehicle: A → Z</SelectItem>
							{sortStateToPreset(sort) === "custom" && (
								<SelectItem value="custom">
									{INVENTORY_COLUMN_META[sort.column].label} (
									{sort.dir === "asc" ? "A→Z" : "Z→A"})
								</SelectItem>
							)}
						</SelectContent>
					</Select>

					{viewMode === "rows" && (
						<InventoryColumnsPopover
							columns={columnOrder}
							onChange={handleColumnOrderChange}
							onReset={() => handleColumnOrderChange(DEFAULT_INVENTORY_COLUMNS)}
						/>
					)}

					<ViewModeSwitcher value={viewMode} onChange={handleViewModeChange} />

					{hasFilters && (
						<Button
							type="button"
							variant="ghost"
							size="admin-sm"
							onClick={clearFilters}
							className="text-muted-foreground"
						>
							Reset
						</Button>
					)}
				</div>
			</div>

			{/* Bulk action bar */}
			{selectedIds.length > 0 && (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/60 px-3.5 py-2.5 text-sm">
					<div className="flex items-center gap-2">
						<span className="font-medium tabular-nums">
							{selectedIds.length} selected
						</span>
						<button
							type="button"
							onClick={() => setSelectedIds([])}
							className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
						>
							Clear
						</button>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						{tab === "active" && (
							<>
								<DropdownMenu>
									<DropdownMenuTrigger asChild>
										<Button variant="outline" size="admin-sm">
											Change status
										</Button>
									</DropdownMenuTrigger>
									<DropdownMenuContent align="end">
										{STATUS_OPTIONS.map((s) => (
											<DropdownMenuItem
												key={s.value}
												onClick={() => {
													bulkUpdateStatus(selectedIds, s.value);
													toast.success(
														`Updated ${selectedIds.length} vehicles to ${s.label}`,
													);
													setSelectedIds([]);
												}}
											>
												{s.label}
											</DropdownMenuItem>
										))}
									</DropdownMenuContent>
								</DropdownMenu>

								<Button
									type="button"
									variant="outline"
									size="admin-sm"
									onClick={() => {
										bulkToggleFeatured(selectedIds, true);
										toast.success("Added selected vehicles to Featured");
										setSelectedIds([]);
									}}
								>
									<Star className="size-3.5" />
									Feature
								</Button>
							</>
						)}

						{(tab === "active" || tab === "sold") && (
							<Button
								type="button"
								variant="outline"
								size="admin-sm"
								onClick={() => handleBulkPublish(selectedIds, false)}
							>
								<EyeOff className="size-3.5" />
								Unpublish
							</Button>
						)}

						{tab === "drafts" && (
							<Button
								type="button"
								variant="outline"
								size="admin-sm"
								onClick={() => handleBulkPublish(selectedIds, true)}
							>
								<Eye className="size-3.5" />
								Publish
							</Button>
						)}

						{tab === "archived" ? (
							<Button
								type="button"
								variant="outline"
								size="admin-sm"
								onClick={() => {
									restoreVehicles(selectedIds);
									toast.success(`Restored ${selectedIds.length} vehicle(s)`);
									setSelectedIds([]);
								}}
							>
								<ArchiveRestore className="size-3.5" />
								Restore
							</Button>
						) : (
							<Button
								type="button"
								variant="outline"
								size="admin-sm"
								onClick={() => handleArchive(selectedIds)}
							>
								<Archive className="size-3.5" />
								Archive
							</Button>
						)}

						<Button
							type="button"
							variant="outline"
							size="admin-sm"
							onClick={async () => {
								const res = await exportSelectedCsv(selectedIds);
								toast.success(`Exported ${res.rowCount} vehicles to CSV`);
							}}
						>
							<Download className="size-3.5" />
							Export CSV
						</Button>
					</div>
				</div>
			)}

			{/* Empty state */}
			{filtered.length === 0 ? (
				<div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-card/50 px-6 py-14 text-center">
					<p className="text-sm font-medium text-foreground">
						{hasFilters
							? "No vehicles match your current filters"
							: tab === "sold"
								? "No sold vehicles right now"
								: tab === "drafts"
									? "No unpublished drafts"
									: tab === "archived"
										? "Archive is empty"
										: "No active vehicles yet"}
					</p>
					<p className="mt-1 max-w-sm text-xs text-muted-foreground">
						{hasFilters
							? "Try clearing your search or switching tabs."
							: tab === "active"
								? "Add your first vehicle by entering or scanning its VIN."
								: "Vehicles moved here will appear in this view."}
					</p>
					<div className="mt-4 flex gap-2">
						{hasFilters ? (
							<Button
								type="button"
								variant="outline"
								size="admin"
								onClick={clearFilters}
							>
								Clear filters
							</Button>
						) : tab === "active" ? (
							<Button asChild size="admin">
								<Link to="/admin/inventory/new">
									<Plus className="size-4" />
									Add vehicle
								</Link>
							</Button>
						) : null}
					</div>
				</div>
			) : viewMode === "grid" ? (
				<div className="space-y-4">
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{paged.map((v) => {
							const isSelected = selectedIds.includes(v.id);
							const photoCount =
								v.media.filter((m) => m.kind === "photo").length ||
								v.photos.length;
							const days = daysSince(v.listedAt);
							const canFeature =
								!v.archived && v.published && v.status !== "sold";

							return (
								<article
									key={v.id}
									className={cn(
										"flex flex-col overflow-hidden rounded-lg border bg-card transition-colors",
										isSelected && "border-primary/60 ring-1 ring-primary/30",
									)}
								>
									{/* Cover photo + overlay selection / featured / photo count */}
									<div className="relative">
										<Link
											to="/admin/inventory/$id"
											params={{ id: String(v.id) }}
											className="block"
										>
											<VehicleThumb
												vehicle={v}
												className="w-full rounded-none border-0"
											/>
										</Link>

										<div className="absolute top-2.5 left-2.5 flex items-center rounded-md bg-background/85 p-1 backdrop-blur-xs">
											<Checkbox
												checked={isSelected}
												onCheckedChange={(c) =>
													toggleSelectOne(v.id, c === true)
												}
												aria-label={`Select ${v.fullTitle}`}
											/>
										</div>

										<button
											type="button"
											disabled={!canFeature}
											onClick={async () => {
												const added = await toggleFeatured(v.id);
												toast.success(
													added
														? `Featured ${v.title} on homepage`
														: `Removed ${v.title} from Featured`,
												);
											}}
											className={cn(
												"absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-md bg-background/85 backdrop-blur-xs transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-40",
												v.featuredOrder !== null
													? "text-brand"
													: "text-muted-foreground",
											)}
											aria-label={
												v.featuredOrder !== null
													? "Remove from homepage featured"
													: "Feature on homepage"
											}
										>
											<Star
												className={cn(
													"size-4",
													v.featuredOrder !== null && "fill-current",
												)}
											/>
										</button>

										<span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium tabular-nums text-white backdrop-blur-xs">
											<Camera className="size-3" />
											{photoCount}
										</span>
									</div>

									{/* Card body */}
									<div className="flex flex-1 flex-col p-4">
										<div className="flex items-start justify-between gap-2">
											<div className="min-w-0">
												<Link
													to="/admin/inventory/$id"
													params={{ id: String(v.id) }}
													className="block truncate text-sm font-semibold text-foreground hover:text-brand"
												>
													{v.fullTitle}
												</Link>
												<p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
													{v.stock} · {v.vin ? `…${v.vin.slice(-6)}` : "No VIN"}{" "}
													· {CATEGORY_META[v.category].label}
												</p>
												<PromoTag vehicle={v} className="mt-1" />
											</div>
											<VehicleRowActions
												vehicle={v}
												onCopyLink={() => handleCopyShareLink(v)}
												onDuplicate={() => handleDuplicate(v)}
												onTogglePublish={() =>
													handlePublishToggle(v, !v.published)
												}
												onArchive={() =>
													handleArchive([v.id], `Archived ${v.title}`)
												}
												onRestore={() => {
													restoreVehicles([v.id]);
													toast.success(`Restored ${v.title}`);
												}}
												onDelete={() => setDeleteTarget(v)}
											/>
										</div>

										<div className="mt-2.5 mb-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-text-2">
											<span>{miles(v.mileage)}</span>
											<span className="text-muted-foreground">·</span>
											<span
												className={cn(
													days > 60 && v.status !== "sold"
														? "font-semibold text-warning"
														: "text-text-2",
												)}
											>
												{days}d on lot
											</span>
											<span className="text-muted-foreground">·</span>
											<span
												className="text-muted-foreground"
												title={formatDateAdded(v.listedAt).full}
											>
												Added {formatDateAdded(v.listedAt).short}
											</span>
										</div>

										<div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
											<QuickPricePopover
												vehicle={v}
												onSave={(nextPrice, opts) =>
													updatePrice(v.id, nextPrice, opts)
												}
											/>
											<div className="flex items-center gap-1.5">
												<ListingStatusDropdown
													published={v.published}
													archived={v.archived}
													onSelect={(next) => handlePublishToggle(v, next)}
												/>
												<StatusDropdown
													status={v.status}
													disabled={v.archived}
													onSelect={(next) => handleStatusChange(v, next)}
												/>
											</div>
										</div>
									</div>
								</article>
							);
						})}
					</div>

					<div className="overflow-hidden rounded-lg border bg-card">
						<AdminPagination
							page={safePage}
							pageSize={pageSize}
							totalItems={filtered.length}
							onPageChange={setPage}
							onPageSizeChange={setPageSize}
							itemLabel="vehicles"
						/>
					</div>
				</div>
			) : (
				<>
					{/* Desktop Table (sortable & drag-reorderable shadcn/ui columns) */}
					<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
						<div className="overflow-x-auto">
							<Table>
								<TableHeader>
									<TableRow className="bg-muted/40 hover:bg-muted/40">
										<TableHead className="w-10 pl-3">
											<Checkbox
												checked={allVisibleSelected}
												onCheckedChange={(v) => toggleSelectAll(v === true)}
												aria-label="Select all visible vehicles"
											/>
										</TableHead>
										{columnOrder.map((colId) => {
											const meta = INVENTORY_COLUMN_META[colId];
											const isSorted = sort.column === colId;
											const isDragging = dragColId === colId;
											const isOver = overColId === colId && dragColId !== colId;
											return (
												<TableHead
													key={colId}
													draggable
													onDragStart={(e) => {
														setDragColId(colId);
														e.dataTransfer.effectAllowed = "move";
														e.dataTransfer.setData("text/plain", colId);
													}}
													onDragOver={(e) => {
														e.preventDefault();
														e.dataTransfer.dropEffect = "move";
														if (dragColId && dragColId !== colId) {
															setOverColId(colId);
														}
													}}
													onDragLeave={() => {
														if (overColId === colId) setOverColId(null);
													}}
													onDrop={(e) => {
														e.preventDefault();
														if (dragColId && dragColId !== colId) {
															handleColumnOrderChange(
																reorderColumnIds(columnOrder, dragColId, colId),
															);
														}
														setDragColId(null);
														setOverColId(null);
													}}
													onDragEnd={() => {
														setDragColId(null);
														setOverColId(null);
													}}
													aria-sort={
														isSorted
															? sort.dir === "asc"
																? "ascending"
																: "descending"
															: "none"
													}
													className={cn(
														"group select-none transition-colors",
														meta.align === "right" && "text-right",
														meta.align === "center" && "text-center",
														colId === "featured" && "w-20",
														isDragging && "opacity-45",
														isOver && "border-l-2 border-l-primary bg-muted/80",
													)}
												>
													<div
														className={cn(
															"inline-flex items-center gap-0.5",
															meta.align === "right" && "justify-end",
															meta.align === "center" && "justify-center",
														)}
													>
														<span
															className="cursor-grab text-muted-foreground/45 transition-opacity group-hover:text-muted-foreground"
															title={`Drag to reorder ${meta.label} column`}
														>
															<GripVertical className="size-3.5" />
														</span>
														<button
															type="button"
															onClick={() => handleColumnSort(colId)}
															className={cn(
																"inline-flex cursor-pointer items-center gap-1 rounded px-1 py-1 text-xs font-medium transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
																isSorted
																	? "text-foreground"
																	: "text-muted-foreground",
															)}
														>
															<span>{meta.label}</span>
															{isSorted ? (
																sort.dir === "asc" ? (
																	<ArrowUp className="size-3.5 text-brand" />
																) : (
																	<ArrowDown className="size-3.5 text-brand" />
																)
															) : (
																<ArrowUpDown className="size-3 opacity-45 transition-opacity group-hover:opacity-90" />
															)}
														</button>
													</div>
												</TableHead>
											);
										})}
										<TableHead className="w-12" />
									</TableRow>
								</TableHeader>
								<TableBody>
									{paged.map((v) => {
										const isSelected = selectedIds.includes(v.id);
										const days = daysSince(v.listedAt);
										const added = formatDateAdded(v.listedAt);
										const canFeature =
											!v.archived && v.published && v.status !== "sold";

										const renderCell = (colId: InventoryColumnId) => {
											switch (colId) {
												case "vehicle":
													return (
														<TableCell key={colId}>
															<div className="flex items-center gap-3">
																<Link
																	to="/admin/inventory/$id"
																	params={{ id: String(v.id) }}
																	className="shrink-0"
																>
																	<VehicleThumb vehicle={v} />
																</Link>
																<div className="min-w-0">
																	<Link
																		to="/admin/inventory/$id"
																		params={{ id: String(v.id) }}
																		className="block truncate text-sm font-semibold text-foreground hover:text-brand"
																	>
																		{v.fullTitle}
																	</Link>
																	<div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground tabular-nums">
																		<span>{v.stock}</span>
																		<span>·</span>
																		<span>
																			{v.vin ? `…${v.vin.slice(-6)}` : "No VIN"}
																		</span>
																		<span>·</span>
																		<span>
																			{CATEGORY_META[v.category].label}
																		</span>
																		<PromoTag vehicle={v} />
																	</div>
																</div>
															</div>
														</TableCell>
													);
												case "price":
													return (
														<TableCell key={colId}>
															<QuickPricePopover
																vehicle={v}
																onSave={(nextPrice, opts) =>
																	updatePrice(v.id, nextPrice, opts)
																}
															/>
														</TableCell>
													);
												case "listing":
													return (
														<TableCell key={colId}>
															<ListingStatusDropdown
																published={v.published}
																archived={v.archived}
																onSelect={(next) =>
																	handlePublishToggle(v, next)
																}
															/>
														</TableCell>
													);
												case "status":
													return (
														<TableCell key={colId}>
															<StatusDropdown
																status={v.status}
																disabled={v.archived}
																onSelect={(next) => handleStatusChange(v, next)}
															/>
														</TableCell>
													);
												case "dateAdded":
													return (
														<TableCell
															key={colId}
															className="text-sm tabular-nums text-text-2"
															title={added.full}
														>
															{added.short}
														</TableCell>
													);
												case "mileage":
													return (
														<TableCell
															key={colId}
															className="text-right text-sm tabular-nums text-text-2"
														>
															{miles(v.mileage)}
														</TableCell>
													);
												case "days":
													return (
														<TableCell
															key={colId}
															className={cn(
																"text-right text-sm tabular-nums",
																days > 60 && v.status !== "sold"
																	? "font-semibold text-warning"
																	: "text-text-2",
															)}
														>
															{days}d
														</TableCell>
													);
												case "featured":
													return (
														<TableCell key={colId} className="text-center">
															<Tooltip>
																<TooltipTrigger asChild>
																	<button
																		type="button"
																		disabled={!canFeature}
																		onClick={async () => {
																			const addedFeatured =
																				await toggleFeatured(v.id);
																			toast.success(
																				addedFeatured
																					? `Featured ${v.title} on homepage`
																					: `Removed ${v.title} from Featured`,
																			);
																		}}
																		className={cn(
																			"inline-grid size-8 place-items-center rounded-md transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35",
																			v.featuredOrder !== null
																				? "text-brand"
																				: "text-muted-foreground",
																		)}
																		aria-label={
																			v.featuredOrder !== null
																				? "Remove from homepage featured"
																				: "Feature on homepage"
																		}
																	>
																		<Star
																			className={cn(
																				"size-4",
																				v.featuredOrder !== null &&
																					"fill-current",
																			)}
																		/>
																	</button>
																</TooltipTrigger>
																<TooltipContent>
																	{!canFeature
																		? "Only active published vehicles can be featured"
																		: v.featuredOrder !== null
																			? `Featured #${v.featuredOrder} — click to remove`
																			: "Feature on homepage"}
																</TooltipContent>
															</Tooltip>
														</TableCell>
													);
											}
										};

										return (
											<TableRow
												key={v.id}
												data-state={isSelected ? "selected" : undefined}
											>
												<TableCell className="pl-3">
													<Checkbox
														checked={isSelected}
														onCheckedChange={(c) =>
															toggleSelectOne(v.id, c === true)
														}
														aria-label={`Select ${v.fullTitle}`}
													/>
												</TableCell>
												{columnOrder.map(renderCell)}
												<TableCell className="pr-2">
													<VehicleRowActions
														vehicle={v}
														onCopyLink={() => handleCopyShareLink(v)}
														onDuplicate={() => handleDuplicate(v)}
														onTogglePublish={() =>
															handlePublishToggle(v, !v.published)
														}
														onArchive={() =>
															handleArchive([v.id], `Archived ${v.title}`)
														}
														onRestore={() => {
															restoreVehicles([v.id]);
															toast.success(`Restored ${v.title}`);
														}}
														onDelete={() => setDeleteTarget(v)}
													/>
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</div>
						<AdminPagination
							page={safePage}
							pageSize={pageSize}
							totalItems={filtered.length}
							onPageChange={setPage}
							onPageSizeChange={setPageSize}
							itemLabel="vehicles"
						/>
					</div>

					{/* Mobile Card List (one-handed lot UX) */}
					<div className="space-y-2.5 md:hidden">
						{paged.map((v) => {
							const photoCount =
								v.media.filter((m) => m.kind === "photo").length ||
								v.photos.length;
							const canFeature =
								!v.archived && v.published && v.status !== "sold";
							return (
								<div
									key={v.id}
									className="rounded-lg border bg-card p-3.5 transition-colors"
								>
									<div className="flex items-start gap-3">
										<Link
											to="/admin/inventory/$id"
											params={{ id: String(v.id) }}
											className="shrink-0"
										>
											<VehicleThumb vehicle={v} className="w-20" />
										</Link>
										<div className="min-w-0 flex-1">
											<div className="flex items-start justify-between gap-2">
												<Link
													to="/admin/inventory/$id"
													params={{ id: String(v.id) }}
													className="line-clamp-1 text-sm font-semibold leading-snug"
												>
													{v.fullTitle}
												</Link>
												<VehicleRowActions
													vehicle={v}
													onCopyLink={() => handleCopyShareLink(v)}
													onDuplicate={() => handleDuplicate(v)}
													onTogglePublish={() =>
														handlePublishToggle(v, !v.published)
													}
													onArchive={() =>
														handleArchive([v.id], `Archived ${v.title}`)
													}
													onRestore={() => {
														restoreVehicles([v.id]);
														toast.success(`Restored ${v.title}`);
													}}
													onDelete={() => setDeleteTarget(v)}
												/>
											</div>
											<p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
												{v.stock} · {miles(v.mileage)} · {photoCount} photos ·{" "}
												{formatDateAdded(v.listedAt).short}
											</p>
										</div>
									</div>

									<div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
										<QuickPricePopover
											vehicle={v}
											onSave={(nextPrice, opts) =>
												updatePrice(v.id, nextPrice, opts)
											}
										/>
										<div className="flex flex-wrap items-center gap-1.5">
											<ListingStatusDropdown
												published={v.published}
												archived={v.archived}
												onSelect={(next) => handlePublishToggle(v, next)}
											/>
											<StatusDropdown
												status={v.status}
												disabled={v.archived}
												onSelect={(next) => handleStatusChange(v, next)}
											/>
											<button
												type="button"
												disabled={!canFeature}
												onClick={async () => {
													const added = await toggleFeatured(v.id);
													toast.success(
														added
															? "Featured on homepage"
															: "Removed from Featured",
													);
												}}
												className={cn(
													"grid size-8 place-items-center rounded-md border disabled:opacity-35",
													v.featuredOrder !== null
														? "border-primary/40 bg-brand-soft text-brand"
														: "text-muted-foreground",
												)}
												aria-label="Toggle featured"
											>
												<Star
													className={cn(
														"size-3.5",
														v.featuredOrder !== null && "fill-current",
													)}
												/>
											</button>
										</div>
									</div>
								</div>
							);
						})}

						<div className="overflow-hidden rounded-lg border bg-card">
							<AdminPagination
								page={safePage}
								pageSize={pageSize}
								totalItems={filtered.length}
								onPageChange={setPage}
								onPageSizeChange={setPageSize}
								itemLabel="vehicles"
							/>
						</div>
					</div>
				</>
			)}

			{/* Mark Sold modal */}
			<MarkSoldDialog
				vehicle={soldTarget}
				onOpenChange={(open) => {
					if (!open) setSoldTarget(null);
				}}
				onConfirm={({ soldDate, soldPrice }) => {
					if (!soldTarget) return;
					const prevStatus = soldTarget.status;
					const id = soldTarget.id;
					const title = soldTarget.title;
					updateStatus(id, "sold", { soldDate, soldPrice });
					toast.success(`${title} marked as sold and moved out of Active`, {
						action: {
							label: "Undo",
							onClick: () => updateStatus(id, prevStatus),
						},
					});
				}}
			/>

			{/* Archive all sold confirmation */}
			<AlertDialog
				open={archiveAllSoldOpen}
				onOpenChange={setArchiveAllSoldOpen}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Archive all sold vehicles?</AlertDialogTitle>
						<AlertDialogDescription>
							This moves {soldVehicleIds.length} sold{" "}
							{soldVehicleIds.length === 1 ? "vehicle" : "vehicles"} into the{" "}
							<strong>Archived</strong> tab. Records remain backed up and can be
							restored anytime.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel size="admin">Cancel</AlertDialogCancel>
						<AlertDialogAction
							size="admin"
							onClick={() => {
								handleArchive(
									soldVehicleIds,
									`Archived ${soldVehicleIds.length} sold vehicle(s)`,
								);
							}}
						>
							Archive all sold
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Permanent delete step 1 confirmation */}
			<AlertDialog
				open={Boolean(deleteTarget)}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Permanently delete vehicle?</AlertDialogTitle>
						<AlertDialogDescription>
							You are about to permanently remove{" "}
							<strong>{deleteTarget?.fullTitle}</strong> ({deleteTarget?.stock})
							from all records and backups. This action requires Email 2FA
							confirmation and cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel size="admin">Cancel</AlertDialogCancel>
						<AlertDialogAction
							size="admin"
							variant="destructive"
							onClick={async () => {
								const target = deleteTarget;
								setDeleteTarget(null);
								if (!target) return;
								if (profile?.twoFactorEnabled) {
									setMfaDeleteTarget(target);
								} else {
									await deleteVehiclePermanently(target.id);
									toast.success(`Permanently deleted ${target.title}`);
								}
							}}
						>
							{profile?.twoFactorEnabled
								? "Continue to 2FA verification"
								: "Delete permanently"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Permanent delete step 2: Email 2FA check */}
			<StepUpMfaDialog
				open={Boolean(mfaDeleteTarget)}
				onOpenChange={(open) => {
					if (!open) setMfaDeleteTarget(null);
				}}
				title="Confirm permanent deletion"
				description={`Verify your identity to permanently delete ${mfaDeleteTarget?.fullTitle ?? "this vehicle"}.`}
				confirmLabel="Verify & delete"
				onVerified={async (stepUpToken) => {
					if (!mfaDeleteTarget) return;
					await deleteVehiclePermanently(mfaDeleteTarget.id, stepUpToken);
					toast.success(`Permanently deleted ${mfaDeleteTarget.title}`);
					setMfaDeleteTarget(null);
				}}
			/>
		</div>
	);
}

function VehicleRowActions({
	vehicle,
	onCopyLink,
	onDuplicate,
	onTogglePublish,
	onArchive,
	onRestore,
	onDelete,
}: {
	vehicle: AdminVehicle;
	onCopyLink: () => void;
	onDuplicate: () => void;
	onTogglePublish: () => void;
	onArchive: () => void;
	onRestore: () => void;
	onDelete: () => void;
}) {
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					variant="ghost"
					size="admin-icon"
					aria-label={`Actions for ${vehicle.fullTitle}`}
				>
					<MoreHorizontal className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-48">
				<DropdownMenuItem asChild>
					<Link to="/admin/inventory/$id" params={{ id: String(vehicle.id) }}>
						<Pencil className="size-3.5" />
						Edit vehicle
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem onClick={onCopyLink}>
					<Link2 className="size-3.5" />
					Copy share link
				</DropdownMenuItem>
				<DropdownMenuItem onClick={onDuplicate}>
					<Copy className="size-3.5" />
					Duplicate as draft
				</DropdownMenuItem>
				{!vehicle.archived && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem onClick={onTogglePublish}>
							{vehicle.published ? (
								<>
									<EyeOff className="size-3.5" />
									Unpublish
								</>
							) : (
								<>
									<Eye className="size-3.5" />
									Publish listing
								</>
							)}
						</DropdownMenuItem>
					</>
				)}
				<DropdownMenuSeparator />
				{vehicle.archived ? (
					<DropdownMenuItem onClick={onRestore}>
						<ArchiveRestore className="size-3.5" />
						Restore from archive
					</DropdownMenuItem>
				) : (
					<DropdownMenuItem onClick={onArchive}>
						<Archive className="size-3.5" />
						Archive
					</DropdownMenuItem>
				)}
				{(vehicle.archived ||
					vehicle.status === "sold" ||
					!vehicle.published) && (
					<DropdownMenuItem
						onClick={onDelete}
						className="text-destructive focus:text-destructive"
					>
						<Trash2 className="size-3.5" />
						Delete permanently
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
