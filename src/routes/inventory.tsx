import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FilterDialog } from "#/components/inventory/filter-dialog";
import { InventoryCard } from "#/components/inventory/inventory-card";
import { VehiclePanel } from "#/components/inventory/vehicle-panel";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { ESTIMATE_FOOTNOTE } from "#/lib/finance";
import { money } from "#/lib/format";
import {
	countModalFilters,
	type InventoryFilters,
	type InventorySearch,
	inventorySearchSchema,
	PAGE_SIZE,
	pickFilters,
	type Sort,
} from "#/lib/inventory-search";
import { seo } from "#/lib/seo";
import {
	getInventoryPage,
	getVehicleSummary,
} from "#/server/inventory.functions";
import {
	bodyLabel,
	CATEGORIES,
	CATEGORY_META,
	type Vehicle,
} from "#/types/vehicle";

export const Route = createFileRoute("/inventory")({
	validateSearch: inventorySearchSchema,
	// The open vehicle (?v=) doesn't change the list, so it doesn't refetch it.
	loaderDeps: ({ search: { v: _v, ...rest } }) => rest,
	loader: ({ deps }) => getInventoryPage({ data: deps }),
	head: ({ match }) => {
		const c = match.search.category;
		const label = c ? `Used ${CATEGORY_META[c].label}` : "Used Car Inventory";
		return seo({
			title: `${label} in Everett, WA`,
			description: `Browse ${c ? CATEGORY_META[c].label.toLowerCase() : "used luxury, classic, premium, economy, SUV and truck"} inventory in Everett, WA. Posted prices and a history report on every vehicle.`,
			path: c ? `/inventory?category=${c}` : "/inventory",
		});
	},
	component: InventoryPage,
});

const SORT_LABELS: Record<Sort, string> = {
	newest: "Newest",
	price_asc: "Price: low to high",
	price_desc: "Price: high to low",
	miles_asc: "Lowest mileage",
	year_desc: "Year: newest",
	year_asc: "Year: oldest",
};

/** One-tap shortcuts: the filters people reach for most. */
const SHORTCUTS: {
	label: string;
	is: (s: InventorySearch) => boolean;
	toggle: (s: InventorySearch) => Partial<InventorySearch>;
}[] = [
	{
		label: "Under $25k",
		is: (s) => s.price_max === 25000 && !s.price_min,
		toggle: (s) =>
			s.price_max === 25000
				? { price_max: undefined }
				: { price_max: 25000, price_min: undefined },
	},
	{
		label: "AWD / 4WD",
		is: (s) =>
			s.drive?.length === 2 &&
			s.drive.includes("AWD") &&
			s.drive.includes("4WD"),
		toggle: (s) =>
			s.drive?.length === 2 && s.drive.includes("AWD")
				? { drive: undefined }
				: { drive: ["AWD", "4WD"] },
	},
	{
		label: "Manual",
		is: (s) => s.gearbox?.length === 1 && s.gearbox[0] === "Manual",
		toggle: (s) =>
			s.gearbox?.[0] === "Manual"
				? { gearbox: undefined }
				: { gearbox: ["Manual"] },
	},
	{
		label: "Electric",
		is: (s) => s.fuel?.length === 1 && s.fuel[0] === "Electric",
		toggle: (s) =>
			s.fuel?.[0] === "Electric" ? { fuel: undefined } : { fuel: ["Electric"] },
	},
];

function InventoryPage() {
	const search = Route.useSearch();
	const data = Route.useLoaderData();
	const navigate = useNavigate({ from: Route.fullPath });
	const [filtersOpen, setFiltersOpen] = useState(false);

	const update = useCallback(
		(
			patch: Partial<InventorySearch>,
			opts: { keepPage?: boolean; replace?: boolean } = {},
		) =>
			navigate({
				search: (prev) => ({
					...prev,
					...patch,
					page: opts.keepPage ? (patch.page ?? prev.page) : undefined,
				}),
				resetScroll: false,
				replace: opts.replace,
			}),
		[navigate],
	);

	// ---- Side panel (?v=slug) ----
	const index = search.v
		? data.items.findIndex((x) => x.slug === search.v)
		: -1;
	const [fetched, setFetched] = useState<Vehicle | null>(null);
	useEffect(() => {
		if (!search.v || index >= 0) return setFetched(null);
		let live = true;
		getVehicleSummary({ data: { slug: search.v } }).then(
			(v) => live && setFetched(v),
		);
		return () => {
			live = false;
		};
	}, [search.v, index]);
	const selected = index >= 0 ? data.items[index] : fetched;
	const openVehicle = (v: Vehicle) => update({ v: v.slug }, { keepPage: true });
	const closePanel = () =>
		update({ v: undefined }, { keepPage: true, replace: true });
	const go = (d: number) => {
		const next = data.items[index + d];
		if (next) update({ v: next.slug }, { keepPage: true, replace: true });
	};

	// ---- Header search (debounced into the URL) ----
	const [q, setQ] = useState(search.q ?? "");
	useEffect(() => setQ(search.q ?? ""), [search.q]);
	useEffect(() => {
		if ((search.q ?? "") === q) return;
		const t = setTimeout(
			() => update({ q: q.trim() || undefined }, { replace: true }),
			250,
		);
		return () => clearTimeout(t);
	}, [q, search.q, update]);

	const filters = pickFilters(search);
	const modalCount = countModalFilters(filters);
	const chips = useMemo(() => activeChips(search), [search]);

	return (
		<>
			{/* Compact header: title, count, one search field */}
			<section className="pt-[calc(var(--hdr-h)+28px)] lg:pt-[calc(var(--hdr-h)+44px)]">
				<div className="container-page">
					<Breadcrumbs
						items={[{ label: "Home", to: "/" }, { label: "Inventory" }]}
					/>
					<div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
						<h1 className="font-semibold leading-none tracking-[-0.045em] text-[clamp(40px,5vw,64px)]">
							{search.category
								? CATEGORY_META[search.category].label
								: "Inventory"}
							<span className="ml-3 text-[0.36em] font-medium tracking-[-0.01em] text-muted-foreground tabular-nums">
								{data.total} cars
							</span>
						</h1>
						<label className="relative block w-full lg:w-[420px]">
							<span className="sr-only">Search inventory</span>
							<Search className="pointer-events-none absolute top-1/2 left-4.5 size-[18px] -translate-y-1/2 text-muted-foreground" />
							<input
								type="search"
								value={q}
								onChange={(e) => setQ(e.target.value)}
								placeholder="Search make, model, stock or VIN"
								className="h-[52px] w-full rounded-full border border-border-strong bg-card pr-5 pl-12 text-base outline-none transition-[border-color,box-shadow] placeholder:text-placeholder focus:border-brand focus:ring-[3px] focus:ring-brand-soft"
							/>
						</label>
					</div>
				</div>
			</section>

			{/* Sticky toolbar */}
			<div className="sticky top-hdr z-30 mt-6 border-y bg-[var(--header-bg)] backdrop-blur-md backdrop-saturate-150">
				<div className="container-page flex min-h-16 items-center gap-3">
					<nav
						aria-label="Categories"
						className="no-scrollbar -ml-1 flex min-w-0 flex-1 gap-1 overflow-x-auto py-2 pl-1"
					>
						{[undefined, ...CATEGORIES].map((c) => {
							const current = search.category === c;
							return (
								<Link
									key={c ?? "all"}
									to="/inventory"
									search={(prev) => ({
										...prev,
										category: c,
										page: undefined,
										v: undefined,
									})}
									resetScroll={false}
									aria-current={current ? "page" : undefined}
									className={cn(
										"inline-flex min-h-10 flex-none items-center rounded-full px-4 text-[15px] font-medium text-text-2 transition-colors hover:bg-hover hover:text-foreground",
										current &&
											"bg-foreground text-background hover:bg-foreground hover:text-background",
									)}
								>
									{c ? CATEGORY_META[c].label : "All"}
								</Link>
							);
						})}
					</nav>
					<div className="flex flex-none items-center gap-2">
						<button
							type="button"
							onClick={() => setFiltersOpen(true)}
							className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border-strong px-4 text-sm font-semibold transition-colors hover:border-foreground"
						>
							<SlidersHorizontal className="size-4" />
							<span className="hidden sm:inline">Filters</span>
							{modalCount > 0 && (
								<span className="grid size-5 place-items-center rounded-full bg-foreground text-[11px] text-background tabular-nums">
									{modalCount}
								</span>
							)}
						</button>
						<label className="relative hidden sm:block">
							<span className="sr-only">Sort by</span>
							<select
								value={search.sort ?? "newest"}
								onChange={(e) =>
									update({
										sort:
											e.target.value === "newest"
												? undefined
												: (e.target.value as Sort),
									})
								}
								className="select-chevron min-h-10 cursor-pointer rounded-full border border-border-strong bg-transparent pl-4 text-sm font-semibold outline-none hover:border-foreground"
							>
								{Object.entries(SORT_LABELS).map(([v, l]) => (
									<option key={v} value={v}>
										{l}
									</option>
								))}
							</select>
						</label>
					</div>
				</div>
			</div>

			<div className="container-page pt-5 pb-24">
				{/* Shortcuts, or the active filters once any are applied */}
				<div className="no-scrollbar -mx-4 mb-7 flex items-center gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
					{chips.length > 0 ? (
						<>
							{chips.map((c) => (
								<button
									key={c.label}
									type="button"
									onClick={() => update(c.remove(search))}
									className="inline-flex min-h-9 flex-none items-center gap-1.5 rounded-full bg-chip pr-2.5 pl-3.5 text-[13px] font-medium transition-colors hover:bg-border-strong"
								>
									{c.label}
									<X className="size-3.5 opacity-70" aria-label="Remove" />
								</button>
							))}
							<button
								type="button"
								onClick={() =>
									navigate({
										search: { category: search.category },
										resetScroll: false,
									})
								}
								className="flex-none px-2 text-[13px] font-medium text-muted-foreground underline underline-offset-[3px] hover:text-foreground"
							>
								Clear
							</button>
						</>
					) : (
						SHORTCUTS.map((s) => (
							<button
								key={s.label}
								type="button"
								aria-pressed={s.is(search)}
								onClick={() => update(s.toggle(search))}
								className="inline-flex min-h-9 flex-none items-center rounded-full border border-border px-3.5 text-[13px] font-medium text-text-2 transition-colors hover:border-border-strong hover:text-foreground"
							>
								{s.label}
							</button>
						))
					)}
					<label className="relative ml-auto flex-none sm:hidden">
						<span className="sr-only">Sort by</span>
						<select
							value={search.sort ?? "newest"}
							onChange={(e) =>
								update({
									sort:
										e.target.value === "newest"
											? undefined
											: (e.target.value as Sort),
								})
							}
							className="select-chevron min-h-9 rounded-full border border-border bg-transparent pl-3.5 text-[13px] font-medium outline-none"
						>
							{Object.entries(SORT_LABELS).map(([v, l]) => (
								<option key={v} value={v}>
									{l}
								</option>
							))}
						</select>
					</label>
				</div>

				{data.items.length === 0 ? (
					<div className="grid justify-items-center gap-3 py-24 text-center">
						<p className="text-2xl font-semibold tracking-[-0.025em]">
							Nothing matches that yet.
						</p>
						<p className="max-w-[42ch] text-muted-foreground">
							New cars arrive every week. Loosen a filter, or tell us what you
							want and we'll find it.
						</p>
						<div className="mt-3 flex flex-wrap justify-center gap-3">
							<Button
								variant="outline"
								onClick={() => navigate({ search: {}, resetScroll: false })}
							>
								Clear filters
							</Button>
							<Button asChild>
								<Link to="/contact">Find me this car</Link>
							</Button>
						</div>
					</div>
				) : (
					<div className="grid gap-x-6 gap-y-11 sm:grid-cols-2 lg:grid-cols-3">
						{data.items.map((v, i) => (
							<InventoryCard
								key={v.id}
								vehicle={v}
								onOpen={openVehicle}
								priority={i < 3}
							/>
						))}
					</div>
				)}

				{data.page < data.pageCount && (
					<div className="mt-14 flex flex-col items-center gap-3">
						<Button
							variant="outline"
							onClick={() =>
								update({ page: data.page + 1 }, { keepPage: true })
							}
						>
							Show {Math.min(PAGE_SIZE, data.total - data.items.length)} more
						</Button>
						<p className="text-[13px] text-muted-foreground tabular-nums">
							{data.items.length} of {data.total}
						</p>
					</div>
				)}
				<p className="mt-14 max-w-[90ch] text-[13px] leading-relaxed text-muted-foreground">
					{ESTIMATE_FOOTNOTE} Sold vehicles are removed automatically.
				</p>
			</div>

			<FilterDialog
				open={filtersOpen}
				onOpenChange={setFiltersOpen}
				value={filters}
				onApply={(f: InventoryFilters) =>
					navigate({ search: { ...f, sort: search.sort }, resetScroll: false })
				}
				makes={data.makes}
				modelsByMake={data.modelsByMake}
				bounds={data.bounds}
			/>

			<VehiclePanel
				vehicle={selected}
				position={index >= 0 ? index + 1 : null}
				total={data.total}
				onClose={closePanel}
				onPrev={index > 0 ? () => go(-1) : undefined}
				onNext={
					index >= 0 && index < data.items.length - 1 ? () => go(1) : undefined
				}
			/>
		</>
	);
}

type Chip = {
	label: string;
	remove: (s: InventorySearch) => Partial<InventorySearch>;
};

function activeChips(s: InventorySearch): Chip[] {
	const out: Chip[] = [];
	if (s.make)
		out.push({
			label: s.make,
			remove: () => ({ make: undefined, model: undefined }),
		});
	if (s.model)
		out.push({ label: s.model, remove: () => ({ model: undefined }) });
	if (s.price_min || s.price_max)
		out.push({
			label:
				s.price_min && s.price_max
					? `${money(s.price_min)} – ${money(s.price_max)}`
					: s.price_max
						? `Under ${money(s.price_max)}`
						: `Over ${money(s.price_min ?? 0)}`,
			remove: () => ({ price_min: undefined, price_max: undefined }),
		});
	if (s.year_min || s.year_max)
		out.push({
			label: `${s.year_min ?? "Any"} – ${s.year_max ?? "now"}`,
			remove: () => ({ year_min: undefined, year_max: undefined }),
		});
	if (s.miles_max)
		out.push({
			label: `Under ${s.miles_max.toLocaleString("en-US")} mi`,
			remove: () => ({ miles_max: undefined }),
		});
	for (const key of ["body", "drive", "gearbox", "fuel"] as const) {
		for (const v of (s[key] as string[] | undefined) ?? []) {
			out.push({
				label:
					key === "body" ? bodyLabel(v as Parameters<typeof bodyLabel>[0]) : v,
				remove: (cur) => {
					const next = ((cur[key] as string[] | undefined) ?? []).filter(
						(x) => x !== v,
					);
					return {
						[key]: next.length ? next : undefined,
					} as Partial<InventorySearch>;
				},
			});
		}
	}
	return out;
}
