import type { AdminVehicle } from "#/types/admin";
import {
	CATEGORY_META,
	type Category,
	type VehicleStatus,
} from "#/types/vehicle";

export type AnalyticsTimeframe = "7d" | "30d" | "90d" | "ytd";

/** Stored in vehicle_events.event_type. "call"/"text" = taps on Call / Text about the car. */
export type VehicleEventType = "view" | "inquiry" | "call" | "text";

export interface ActivityPoint {
	label: string;
	views: number;
	inquiries: number;
	sold: number;
}

export interface CategoryBreakdownItem {
	category: Category;
	label: string;
	count: number;
	value: number;
}

export interface StatusBreakdownItem {
	status: VehicleStatus;
	label: string;
	count: number;
}

export interface VehiclePerformanceRow {
	id: number;
	title: string;
	stock: string;
	price: number;
	status: VehicleStatus;
	daysOnLot: number;
	views: number;
	inquiries: number;
	calls: number;
	texts: number;
	conversionRate: number;
	featured: boolean;
}

export interface InventoryHealthIssue {
	id: number;
	title: string;
	stock: string;
	issues: ("no_photos" | "no_description" | "draft" | "missing_price")[];
}

export interface AnalyticsSnapshot {
	timeframe: AnalyticsTimeframe;
	activeCount: number;
	totalActiveValue: number;
	avgAskingPrice: number;
	avgDaysOnLot: number;
	agingOver30Count: number;
	agingOver60Count: number;
	soldCount: number;
	soldRevenue: number;
	totalViews: number;
	totalInquiries: number;
	/** Taps on Call / Text about a vehicle (real events only; 0 in the demo simulation). */
	totalCalls: number;
	totalTexts: number;
	conversionRate: number;
	featuredCount: number;
	activitySeries: ActivityPoint[];
	categoryBreakdown: CategoryBreakdownItem[];
	statusBreakdown: StatusBreakdownItem[];
	agingWatchlist: VehiclePerformanceRow[];
	topPerforming: VehiclePerformanceRow[];
	healthIssues: InventoryHealthIssue[];
}

export function daysSince(isoDate: string, now = Date.now()): number {
	const parsed = Date.parse(isoDate);
	if (Number.isNaN(parsed)) return 0;
	return Math.max(0, Math.floor((now - parsed) / 86_400_000));
}

/** Deterministic simulated VDP views & inquiries per vehicle (stable across renders, responsive to featuring & photos). */
export function simulateVehicleEngagement(
	v: AdminVehicle,
	timeframe: AnalyticsTimeframe,
	now = Date.now(),
): { views: number; inquiries: number; daysOnLot: number } {
	const days = daysSince(v.listedAt, now);
	const tfScale: Record<AnalyticsTimeframe, number> = {
		"7d": 0.28,
		"30d": 1,
		"90d": 2.45,
		ytd: 4.1,
	};
	const seed = (v.id * 97 + v.year * 13 + (v.price % 73)) % 100;
	const hasPhotos =
		v.media.some((m) => m.kind === "photo") || v.photos.length > 0;
	const featuredBoost = v.featuredOrder !== null ? 1.55 : 1;
	const photoBoost = hasPhotos ? 1 : 0.35;
	const priceAppeal =
		v.price <= 35_000 ? 1.25 : v.price <= 70_000 ? 1.05 : 0.88;

	const baseViews =
		(95 + seed * 3.4) * featuredBoost * photoBoost * priceAppeal;
	const views = Math.max(4, Math.round(baseViews * tfScale[timeframe]));

	const inquiryRate =
		0.022 + (seed % 19) / 1000 + (v.featuredOrder !== null ? 0.008 : 0);
	const inquiries = Math.max(0, Math.round(views * inquiryRate));

	return { views, inquiries, daysOnLot: days };
}

function buildSeries(
	timeframe: AnalyticsTimeframe,
	totalViews: number,
	totalInquiries: number,
	soldCount: number,
): ActivityPoint[] {
	const labelsByTf: Record<AnalyticsTimeframe, string[]> = {
		"7d": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
		"30d": ["Wk 1", "Wk 2", "Wk 3", "Wk 4", "Wk 5"],
		"90d": ["Sep", "Oct", "Nov"],
		ytd: [
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec",
		],
	};
	const weightsByTf: Record<AnalyticsTimeframe, number[]> = {
		"7d": [0.12, 0.13, 0.14, 0.15, 0.16, 0.18, 0.12],
		"30d": [0.18, 0.21, 0.19, 0.22, 0.2],
		"90d": [0.3, 0.34, 0.36],
		ytd: [
			0.06, 0.07, 0.08, 0.08, 0.09, 0.09, 0.09, 0.09, 0.08, 0.09, 0.09, 0.09,
		],
	};

	const labels = labelsByTf[timeframe];
	const weights = weightsByTf[timeframe];

	return labels.map((label, idx) => {
		const w = weights[idx];
		const views = Math.max(10, Math.round(totalViews * w));
		const inquiries = Math.max(1, Math.round(totalInquiries * w));
		const sold = Math.max(0, Math.round(soldCount * w));
		return { label, views, inquiries, sold };
	});
}

export function computeAnalytics(
	vehicles: AdminVehicle[],
	timeframe: AnalyticsTimeframe,
	now = Date.now(),
	realEvents?: {
		vehicleId: number;
		eventType: VehicleEventType;
		createdAt: string;
	}[],
): AnalyticsSnapshot {
	const nonArchived = vehicles.filter((v) => !v.archived);
	const active = nonArchived.filter((v) => v.published && v.status !== "sold");
	const actualSold = nonArchived.filter((v) => v.status === "sold");

	const pricedActive = active.filter((v) => !v.callForPrice && v.price > 0);
	const totalActiveValue = pricedActive.reduce((sum, v) => sum + v.price, 0);
	const avgAskingPrice = pricedActive.length
		? Math.round(totalActiveValue / pricedActive.length)
		: 0;

	const tfDays: Record<AnalyticsTimeframe, number> = {
		"7d": 7,
		"30d": 30,
		"90d": 90,
		ytd: 365,
	};
	const cutoffMs = now - tfDays[timeframe] * 86_400_000;
	const hasRealEvents = Boolean(realEvents && realEvents.length > 0);
	const eventCountsByVehicle = new Map<
		number,
		{ views: number; inquiries: number; calls: number; texts: number }
	>();
	if (hasRealEvents && realEvents) {
		for (const ev of realEvents) {
			const ts = Date.parse(ev.createdAt);
			if (Number.isNaN(ts) || ts < cutoffMs) continue;
			const cur = eventCountsByVehicle.get(ev.vehicleId) ?? {
				views: 0,
				inquiries: 0,
				calls: 0,
				texts: 0,
			};
			if (ev.eventType === "inquiry") cur.inquiries++;
			else if (ev.eventType === "call") cur.calls++;
			else if (ev.eventType === "text") cur.texts++;
			else if (ev.eventType === "view") cur.views++;
			eventCountsByVehicle.set(ev.vehicleId, cur);
		}
	}

	const perfRows: VehiclePerformanceRow[] = active.map((v) => {
		const daysOnLot = daysSince(v.listedAt, now);
		const eng = hasRealEvents
			? (eventCountsByVehicle.get(v.id) ?? {
					views: 0,
					inquiries: 0,
					calls: 0,
					texts: 0,
				})
			: { ...simulateVehicleEngagement(v, timeframe, now), calls: 0, texts: 0 };
		return {
			id: v.id,
			title: v.fullTitle,
			stock: v.stock,
			price: v.price,
			status: v.status,
			daysOnLot,
			views: eng.views,
			inquiries: eng.inquiries,
			calls: eng.calls,
			texts: eng.texts,
			conversionRate:
				eng.views > 0
					? Number(((eng.inquiries / eng.views) * 100).toFixed(1))
					: 0,
			featured: v.featuredOrder !== null,
		};
	});

	const avgDaysOnLot = perfRows.length
		? Math.round(
				perfRows.reduce((s, r) => s + r.daysOnLot, 0) / perfRows.length,
			)
		: 0;
	const agingOver30Count = perfRows.filter((r) => r.daysOnLot > 30).length;
	const agingOver60Count = perfRows.filter((r) => r.daysOnLot > 60).length;

	const soldInPeriod = actualSold.filter((v) => {
		if (!v.soldAt) return true;
		const ts = Date.parse(v.soldAt);
		return Number.isNaN(ts) || ts >= cutoffMs;
	});
	const soldCount = soldInPeriod.length;
	const soldRevenue = soldInPeriod.reduce(
		(sum, v) => sum + (v.soldPrice ?? v.price),
		0,
	);

	const totalViews = perfRows.reduce((s, r) => s + r.views, 0);
	const totalInquiries = perfRows.reduce((s, r) => s + r.inquiries, 0);
	const totalCalls = perfRows.reduce((s, r) => s + r.calls, 0);
	const totalTexts = perfRows.reduce((s, r) => s + r.texts, 0);
	const conversionRate =
		totalViews > 0
			? Number(((totalInquiries / totalViews) * 100).toFixed(1))
			: 0;

	const featuredCount = active.filter((v) => v.featuredOrder !== null).length;

	const categories = Object.keys(CATEGORY_META) as Category[];
	const categoryBreakdown: CategoryBreakdownItem[] = categories
		.map((cat) => {
			const list = active.filter((v) => v.category === cat);
			return {
				category: cat,
				label: CATEGORY_META[cat].label,
				count: list.length,
				value: list.reduce((s, v) => s + (v.callForPrice ? 0 : v.price), 0),
			};
		})
		.sort((a, b) => b.value - a.value);

	const statusMeta: { status: VehicleStatus; label: string }[] = [
		{ status: "available", label: "Available" },
		{ status: "coming_soon", label: "Coming Soon" },
		{ status: "reserved", label: "Reserved" },
		{ status: "pending", label: "Sale Pending" },
		{ status: "sold", label: "Sold" },
	];
	const statusBreakdown: StatusBreakdownItem[] = statusMeta.map(
		({ status, label }) => ({
			status,
			label,
			count: nonArchived.filter((v) => v.published && v.status === status)
				.length,
		}),
	);

	const agingWatchlist = [...perfRows]
		.sort((a, b) => b.daysOnLot - a.daysOnLot)
		.slice(0, 6);

	const topPerforming = [...perfRows]
		.sort((a, b) => b.views - a.views)
		.slice(0, 6);

	const healthIssues: InventoryHealthIssue[] = nonArchived
		.filter((v) => v.status !== "sold")
		.map((v) => {
			const issues: InventoryHealthIssue["issues"] = [];
			const hasPhotos =
				v.media.some((m) => m.kind === "photo") || v.photos.length > 0;
			if (!hasPhotos) issues.push("no_photos");
			if (!v.description.trim()) issues.push("no_description");
			if (!v.published) issues.push("draft");
			if (!v.callForPrice && v.price <= 0) issues.push("missing_price");
			return {
				id: v.id,
				title:
					v.fullTitle ||
					`${v.year} ${v.make} ${v.model}`.trim() ||
					"Untitled draft",
				stock: v.stock,
				issues,
			};
		})
		.filter((row) => row.issues.length > 0);

	return {
		timeframe,
		activeCount: active.length,
		totalActiveValue,
		avgAskingPrice,
		avgDaysOnLot,
		agingOver30Count,
		agingOver60Count,
		soldCount,
		soldRevenue,
		totalViews,
		totalInquiries,
		totalCalls,
		totalTexts,
		conversionRate,
		featuredCount,
		activitySeries: buildSeries(
			timeframe,
			totalViews,
			totalInquiries,
			soldCount,
		),
		categoryBreakdown,
		statusBreakdown,
		agingWatchlist,
		topPerforming,
		healthIssues,
	};
}
