import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	AlertCircle,
	ArrowUpRight,
	CheckCircle2,
	Download,
	Star,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
	Area,
	AreaChart,
	Bar,
	BarChart,
	CartesianGrid,
	XAxis,
	YAxis,
} from "recharts";
import { toast } from "sonner";
import { AnalyticsSkeleton } from "#/components/admin/admin-skeletons";
import {
	DaysOnLotIll,
	EngagementIll,
	InventoryValueIll,
	SoldVolumeIll,
} from "#/components/admin/stat-illustrations";
import { AdminStatusPill } from "#/components/admin/status-control";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import {
	type ChartConfig,
	ChartContainer,
	ChartLegend,
	ChartLegendContent,
	ChartTooltip,
	ChartTooltipContent,
} from "#/components/ui/chart";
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
	type AnalyticsTimeframe,
	computeAnalytics,
} from "#/lib/admin/analytics";
import {
	buildAnalyticsCsv,
	timestampSlug,
	triggerBrowserDownload,
} from "#/lib/admin/export";
import { useAdminInventory } from "#/lib/admin/store";
import { money } from "#/lib/format";

export const Route = createFileRoute("/admin/analytics")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Analytics — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminAnalyticsPage,
});

const activityChartConfig = {
	views: {
		label: "VDP Views",
		theme: {
			light: "#18181b",
			dark: "#e4e4e7",
		},
	},
	inquiries: {
		label: "Inquiries",
		theme: {
			light: "#8a6510",
			dark: "#d4af37",
		},
	},
} satisfies ChartConfig;

const categoryChartConfig = {
	valueK: {
		label: "Value ($k)",
		theme: {
			light: "#b58918",
			dark: "#d4af37",
		},
	},
} satisfies ChartConfig;

const ISSUE_LABELS: Record<
	"no_photos" | "no_description" | "draft" | "missing_price",
	string
> = {
	no_photos: "No photos",
	no_description: "No description",
	draft: "Unpublished draft",
	missing_price: "Missing price",
};

function AdminAnalyticsPage() {
	const { hydrated, vehicles, events } = useAdminInventory();
	const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>("30d");

	const data = useMemo(
		() => computeAnalytics(vehicles, timeframe, Date.now(), events),
		[vehicles, timeframe, events],
	);

	const categoryChartData = useMemo(
		() =>
			data.categoryBreakdown.map((c) => ({
				label: c.label,
				count: c.count,
				valueK: Math.round(c.value / 1000),
			})),
		[data.categoryBreakdown],
	);

	const totalStatusCount = useMemo(
		() => data.statusBreakdown.reduce((s, x) => s + x.count, 0),
		[data.statusBreakdown],
	);

	const handleExportReport = () => {
		const csv = buildAnalyticsCsv(data);
		const filename = `auto-royal-analytics-${timeframe}-${timestampSlug()}.csv`;
		triggerBrowserDownload(csv, filename, "text/csv;charset=utf-8");
		toast.success(`Exported ${timeframe.toUpperCase()} analytics report`);
	};

	if (!hydrated) {
		return <AnalyticsSkeleton />;
	}

	return (
		<div className="min-w-0 space-y-6">
			{/* Header controls */}
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<p className="text-sm text-text-2">
					Live inventory valuation, turnover, and listing engagement from
					Supabase Postgres.
				</p>
				<div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
					<Tabs
						value={timeframe}
						onValueChange={(v) => setTimeframe(v as AnalyticsTimeframe)}
					>
						<TabsList>
							<TabsTrigger value="7d" className="text-xs">
								7D
							</TabsTrigger>
							<TabsTrigger value="30d" className="text-xs">
								30D
							</TabsTrigger>
							<TabsTrigger value="90d" className="text-xs">
								90D
							</TabsTrigger>
							<TabsTrigger value="ytd" className="text-xs">
								YTD
							</TabsTrigger>
						</TabsList>
					</Tabs>

					<Button
						type="button"
						variant="outline"
						size="admin-sm"
						onClick={handleExportReport}
					>
						<Download className="size-3.5" />
						Export CSV
					</Button>
				</div>
			</div>

			{/* 4 Core KPI Cards with minimalist Auto Royal illustrations */}
			<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
				<Card className="min-w-0 gap-2 py-4 shadow-none">
					<CardHeader className="flex-row items-start justify-between gap-2 px-4 pb-0">
						<CardDescription className="text-xs font-medium">
							Active inventory value
						</CardDescription>
						<InventoryValueIll />
					</CardHeader>
					<CardContent className="px-4">
						<p className="truncate text-2xl font-semibold tracking-tight tabular-nums">
							{money(data.totalActiveValue)}
						</p>
						<p className="mt-1 text-xs text-muted-foreground tabular-nums">
							{data.activeCount} active units · Avg {money(data.avgAskingPrice)}
						</p>
					</CardContent>
				</Card>

				<Card className="min-w-0 gap-2 py-4 shadow-none">
					<CardHeader className="flex-row items-start justify-between gap-2 px-4 pb-0">
						<CardDescription className="text-xs font-medium">
							Sold volume ({timeframe.toUpperCase()})
						</CardDescription>
						<SoldVolumeIll />
					</CardHeader>
					<CardContent className="px-4">
						<p className="truncate text-2xl font-semibold tracking-tight tabular-nums">
							{money(data.soldRevenue)}
						</p>
						<p className="mt-1 text-xs text-muted-foreground tabular-nums">
							{data.soldCount} units sold · {data.featuredCount} featured live
						</p>
					</CardContent>
				</Card>

				<Card className="min-w-0 gap-2 py-4 shadow-none">
					<CardHeader className="flex-row items-start justify-between gap-2 px-4 pb-0">
						<CardDescription className="text-xs font-medium">
							Average days on lot
						</CardDescription>
						<DaysOnLotIll />
					</CardHeader>
					<CardContent className="px-4">
						<p className="truncate text-2xl font-semibold tracking-tight tabular-nums">
							{data.avgDaysOnLot} days
						</p>
						<p className="mt-1 text-xs tabular-nums">
							<span
								className={cn(
									data.agingOver60Count > 0
										? "font-medium text-warning"
										: "text-muted-foreground",
								)}
							>
								{data.agingOver60Count} over 60d
							</span>
							<span className="text-muted-foreground">
								{" "}
								· {data.agingOver30Count} over 30d
							</span>
						</p>
					</CardContent>
				</Card>

				<Card className="min-w-0 gap-2 py-4 shadow-none">
					<CardHeader className="flex-row items-start justify-between gap-2 px-4 pb-0">
						<CardDescription className="text-xs font-medium">
							Listing views & inquiries
						</CardDescription>
						<EngagementIll />
					</CardHeader>
					<CardContent className="px-4">
						<p className="truncate text-2xl font-semibold tracking-tight tabular-nums">
							{data.totalViews.toLocaleString()}
						</p>
						<p className="mt-1 text-xs text-muted-foreground tabular-nums">
							{data.totalInquiries} inquiries · {data.conversionRate}%
							conversion
						</p>
						<p className="text-xs text-muted-foreground tabular-nums">
							{data.totalCalls} call {data.totalCalls === 1 ? "tap" : "taps"} ·{" "}
							{data.totalTexts} text {data.totalTexts === 1 ? "tap" : "taps"}
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Primary Charts */}
			<div className="grid grid-cols-1 gap-5 lg:grid-cols-7">
				{/* Views & Inquiries Trend */}
				<Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-none lg:col-span-4">
					<CardHeader className="border-b px-4 py-4 sm:px-5">
						<CardTitle className="text-sm font-semibold">
							Listing engagement ({timeframe.toUpperCase()})
						</CardTitle>
						<CardDescription className="text-xs">
							Vehicle detail page views and buyer inquiries over time.
						</CardDescription>
					</CardHeader>
					<CardContent className="min-w-0 p-4 sm:p-5">
						<ChartContainer
							config={activityChartConfig}
							className="h-[220px] w-full min-w-0 sm:h-[260px]"
						>
							<AreaChart
								data={data.activitySeries}
								margin={{ left: -12, right: 8, top: 8, bottom: 0 }}
							>
								<CartesianGrid vertical={false} strokeDasharray="3 3" />
								<XAxis
									dataKey="label"
									tickLine={false}
									axisLine={false}
									tickMargin={8}
									interval="preserveStartEnd"
								/>
								<YAxis
									yAxisId="left"
									tickLine={false}
									axisLine={false}
									width={46}
								/>
								<YAxis yAxisId="right" orientation="right" hide />
								<ChartTooltip content={<ChartTooltipContent />} />
								<ChartLegend content={<ChartLegendContent />} />
								<Area
									yAxisId="left"
									type="monotone"
									dataKey="views"
									stroke="var(--color-views)"
									fill="var(--color-views)"
									fillOpacity={0.08}
									strokeWidth={1.75}
								/>
								<Area
									yAxisId="right"
									type="monotone"
									dataKey="inquiries"
									stroke="var(--color-inquiries)"
									fill="var(--color-inquiries)"
									fillOpacity={0.14}
									strokeWidth={2}
								/>
							</AreaChart>
						</ChartContainer>
					</CardContent>
				</Card>

				{/* Category Value Breakdown */}
				<Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-none lg:col-span-3">
					<CardHeader className="border-b px-4 py-4 sm:px-5">
						<CardTitle className="text-sm font-semibold">
							Inventory value by category
						</CardTitle>
						<CardDescription className="text-xs">
							Active lot value in thousands ($k) across categories.
						</CardDescription>
					</CardHeader>
					<CardContent className="min-w-0 space-y-4 p-4 sm:p-5">
						<ChartContainer
							config={categoryChartConfig}
							className="h-[205px] w-full min-w-0"
						>
							<BarChart
								data={categoryChartData}
								layout="vertical"
								margin={{ left: 0, right: 10, top: 0, bottom: 0 }}
							>
								<CartesianGrid horizontal={false} strokeDasharray="3 3" />
								<XAxis type="number" tickLine={false} axisLine={false} />
								<YAxis
									dataKey="label"
									type="category"
									tickLine={false}
									axisLine={false}
									width={62}
								/>
								<ChartTooltip
									content={
										<ChartTooltipContent
											formatter={(value, _name, item) => (
												<div className="flex w-full items-center justify-between gap-4">
													<span className="text-muted-foreground">
														{item.payload?.count ?? 0} units
													</span>
													<span className="font-semibold tabular-nums">
														${Number(value).toLocaleString()}k
													</span>
												</div>
											)}
										/>
									}
								/>
								<Bar
									dataKey="valueK"
									fill="var(--color-valueK)"
									radius={[0, 4, 4, 0]}
									barSize={18}
								/>
							</BarChart>
						</ChartContainer>

						{/* Compact status mix bar */}
						<div className="space-y-2 border-t pt-3">
							<p className="text-xs font-medium text-muted-foreground">
								Published status mix
							</p>
							<div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs sm:flex sm:flex-wrap sm:gap-x-4">
								{data.statusBreakdown.map((s) => (
									<div key={s.status} className="flex items-center gap-1.5">
										<span className="text-muted-foreground">{s.label}</span>
										<span className="font-semibold tabular-nums">
											{s.count}
										</span>
										{totalStatusCount > 0 && (
											<span className="text-[11px] tabular-nums text-muted-foreground">
												({Math.round((s.count / totalStatusCount) * 100)}%)
											</span>
										)}
									</div>
								))}
							</div>
						</div>
					</CardContent>
				</Card>
			</div>

			{/* Actionable Operational Tables (cards on mobile, crisp tables on sm+) */}
			<div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
				{/* Aging Inventory Watchlist */}
				<Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-none">
					<CardHeader className="border-b px-4 py-4 sm:px-5">
						<CardTitle className="text-sm font-semibold">
							Aging inventory watchlist
						</CardTitle>
						<CardDescription className="text-xs">
							Active vehicles sitting longest on the lot — review pricing or
							feature to accelerate turn.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-0">
						{/* Mobile list */}
						<div className="divide-y sm:hidden">
							{data.agingWatchlist.map((row) => (
								<Link
									key={row.id}
									to="/admin/inventory/$id"
									params={{ id: String(row.id) }}
									className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
								>
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-semibold">
											{row.title}
										</p>
										<p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
											{row.stock} · {money(row.price)}
										</p>
									</div>
									<div className="flex shrink-0 items-center gap-2">
										<span
											className={cn(
												"text-sm font-semibold tabular-nums",
												row.daysOnLot > 60 ? "text-warning" : "text-text-2",
											)}
										>
											{row.daysOnLot}d
										</span>
										<ArrowUpRight className="size-4 text-muted-foreground" />
									</div>
								</Link>
							))}
						</div>

						{/* Desktop/tablet table */}
						<div className="hidden sm:block">
							<Table>
								<TableHeader>
									<TableRow className="bg-muted/30">
										<TableHead className="pl-5">Vehicle</TableHead>
										<TableHead className="text-right">Price</TableHead>
										<TableHead className="text-right">Days</TableHead>
										<TableHead className="w-10 pr-4" />
									</TableRow>
								</TableHeader>
								<TableBody>
									{data.agingWatchlist.map((row) => (
										<TableRow key={row.id}>
											<TableCell className="max-w-[240px] pl-5">
												<Link
													to="/admin/inventory/$id"
													params={{ id: String(row.id) }}
													className="block truncate text-sm font-semibold hover:text-brand"
												>
													{row.title}
												</Link>
												<span className="text-xs tabular-nums text-muted-foreground">
													{row.stock}
												</span>
											</TableCell>
											<TableCell className="text-right text-sm tabular-nums">
												{money(row.price)}
											</TableCell>
											<TableCell className="text-right">
												<span
													className={cn(
														"text-sm font-semibold tabular-nums",
														row.daysOnLot > 60 ? "text-warning" : "text-text-2",
													)}
												>
													{row.daysOnLot}d
												</span>
											</TableCell>
											<TableCell className="pr-4 text-right">
												<Link
													to="/admin/inventory/$id"
													params={{ id: String(row.id) }}
													className="inline-grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
													aria-label={`Edit ${row.title}`}
												>
													<ArrowUpRight className="size-4" />
												</Link>
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					</CardContent>
				</Card>

				{/* Top Performing Listings */}
				<Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-none">
					<CardHeader className="border-b px-4 py-4 sm:px-5">
						<CardTitle className="text-sm font-semibold">
							Top performing listings
						</CardTitle>
						<CardDescription className="text-xs">
							Most viewed active vehicles in the selected period.
						</CardDescription>
					</CardHeader>
					<CardContent className="p-0">
						{/* Mobile list */}
						<div className="divide-y sm:hidden">
							{data.topPerforming.map((row) => (
								<Link
									key={row.id}
									to="/admin/inventory/$id"
									params={{ id: String(row.id) }}
									className="flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
								>
									<div className="min-w-0 flex-1">
										<div className="flex items-center gap-1.5">
											<p className="truncate text-sm font-semibold">
												{row.title}
											</p>
											{row.featured && (
												<Star className="size-3.5 shrink-0 fill-current text-brand" />
											)}
										</div>
										<div className="mt-1 flex flex-wrap items-center gap-2">
											<AdminStatusPill status={row.status} />
											<span className="text-xs tabular-nums text-muted-foreground">
												{money(row.price)}
											</span>
										</div>
									</div>
									<div className="shrink-0 text-right tabular-nums">
										<p className="text-sm font-semibold">
											{row.views.toLocaleString()}
										</p>
										<p className="text-xs text-muted-foreground">
											{row.inquiries} inq · {row.conversionRate}%
										</p>
										{row.calls + row.texts > 0 && (
											<p className="text-xs text-muted-foreground">
												{row.calls} call · {row.texts} text
											</p>
										)}
									</div>
								</Link>
							))}
						</div>

						{/* Desktop/tablet table */}
						<div className="hidden sm:block">
							<Table>
								<TableHeader>
									<TableRow className="bg-muted/30">
										<TableHead className="pl-5">Vehicle</TableHead>
										<TableHead>Status</TableHead>
										<TableHead className="text-right">Views</TableHead>
										<TableHead className="pr-5 text-right">Inquiries</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{data.topPerforming.map((row) => (
										<TableRow key={row.id}>
											<TableCell className="max-w-[220px] pl-5">
												<div className="flex items-center gap-1.5">
													<Link
														to="/admin/inventory/$id"
														params={{ id: String(row.id) }}
														className="truncate text-sm font-semibold hover:text-brand"
													>
														{row.title}
													</Link>
													{row.featured && (
														<Star className="size-3.5 shrink-0 fill-current text-brand" />
													)}
												</div>
												<span className="text-xs tabular-nums text-muted-foreground">
													{row.stock} · {money(row.price)}
												</span>
											</TableCell>
											<TableCell>
												<AdminStatusPill status={row.status} />
											</TableCell>
											<TableCell className="text-right text-sm font-medium tabular-nums">
												{row.views.toLocaleString()}
											</TableCell>
											<TableCell className="pr-5 text-right text-sm tabular-nums text-text-2">
												{row.inquiries} ({row.conversionRate}%)
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					</CardContent>
				</Card>
			</div>

			{/* Inventory Health Checklist */}
			<Card className="min-w-0 gap-0 overflow-hidden py-0 shadow-none">
				<CardHeader className="border-b px-4 py-4 sm:px-5">
					<CardTitle className="text-sm font-semibold">
						Listing health & attention needed
					</CardTitle>
					<CardDescription className="text-xs">
						Vehicles missing photos, descriptions, prices, or still sitting in
						drafts.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-4 sm:p-5">
					{data.healthIssues.length === 0 ? (
						<div className="flex items-center gap-2 text-sm text-success">
							<CheckCircle2 className="size-4 shrink-0" />
							<span>
								All active listings have photos, descriptions, and pricing set.
							</span>
						</div>
					) : (
						<div className="divide-y">
							{data.healthIssues.slice(0, 8).map((item) => (
								<div
									key={item.id}
									className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
								>
									<div className="flex min-w-0 items-center gap-2 text-sm">
										<AlertCircle className="size-4 shrink-0 text-warning" />
										<Link
											to="/admin/inventory/$id"
											params={{ id: String(item.id) }}
											className="truncate font-semibold hover:text-brand"
										>
											{item.title}
										</Link>
										<span className="shrink-0 text-xs tabular-nums text-muted-foreground">
											{item.stock}
										</span>
									</div>
									<div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0">
										{item.issues.map((issue) => (
											<Badge
												key={issue}
												variant="outline"
												className="rounded-md text-xs font-normal"
											>
												{ISSUE_LABELS[issue]}
											</Badge>
										))}
										<Button asChild variant="ghost" size="admin-sm">
											<Link
												to="/admin/inventory/$id"
												params={{ id: String(item.id) }}
											>
												Fix
											</Link>
										</Button>
									</div>
								</div>
							))}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
