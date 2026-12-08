import { LEAD_LABELS, LEAD_TYPES, type LeadType } from "#/lib/leads";
import type { AdminLead } from "#/types/lead";
import { firstResponseMinutes } from "./follow-ups";

export type ReportRange = "7d" | "30d" | "90d" | "ytd";
export const REPORT_RANGES: { id: ReportRange; label: string }[] = [
	{ id: "7d", label: "7 days" },
	{ id: "30d", label: "30 days" },
	{ id: "90d", label: "90 days" },
	{ id: "ytd", label: "This year" },
];

export interface CountRow {
	label: string;
	count: number;
}

export interface LeadReport {
	total: number;
	sold: number;
	lost: number;
	open: number;
	/** Sold ÷ total, percent with one decimal. */
	conversionRate: number;
	contacted: number;
	avgResponseMin: number | null;
	medianResponseMin: number | null;
	appointments: number;
	showed: number;
	noShow: number;
	/** Showed ÷ (showed + no-show), percent. null until any appointment is resolved. */
	showRate: number | null;
	byType: CountRow[];
	bySource: CountRow[];
	lostReasons: CountRow[];
	topVehicles: (CountRow & { stock: string })[];
}

function rangeStart(range: ReportRange, now: Date): number {
	if (range === "ytd") return new Date(now.getFullYear(), 0, 1).getTime();
	const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
	return now.getTime() - days * 86_400_000;
}

/** Where a lead came from: UTM source, else the referring site, else Direct. */
export function leadSource(
	lead: Pick<AdminLead, "utm" | "referrer">,
	ownHost = "",
): string {
	const utm = lead.utm.utm_source?.trim();
	if (utm) return utm.toLowerCase();
	if (!lead.referrer) return "direct";
	try {
		const host = new URL(lead.referrer).hostname.replace(/^www\./, "");
		if (ownHost && host === ownHost.replace(/^www\./, "")) return "direct";
		if (/google\./.test(host)) return "google";
		if (/facebook\.|fb\./.test(host)) return "facebook";
		if (/instagram\./.test(host)) return "instagram";
		if (/bing\./.test(host)) return "bing";
		return host;
	} catch {
		return "direct";
	}
}

function tally(values: string[], limit = 8): CountRow[] {
	const counts = new Map<string, number>();
	for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
	return [...counts]
		.map(([label, count]) => ({ label, count }))
		.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
		.slice(0, limit);
}

function median(nums: number[]): number | null {
	if (nums.length === 0) return null;
	const s = [...nums].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export function computeLeadReport(
	all: AdminLead[],
	range: ReportRange,
	now = new Date(),
	ownHost = "",
): LeadReport {
	const since = rangeStart(range, now);
	const leads = all.filter((l) => Date.parse(l.createdAt) >= since);
	const sold = leads.filter((l) => l.status === "sold").length;
	const lost = leads.filter((l) => l.status === "lost").length;
	const responses = leads
		.map(firstResponseMinutes)
		.filter((m): m is number => m !== null);
	const withAppt = leads.filter((l) => l.appointmentAt);
	const showed = withAppt.filter(
		(l) => l.appointmentStatus === "showed",
	).length;
	const noShow = withAppt.filter(
		(l) => l.appointmentStatus === "no_show",
	).length;

	const vehicleCounts = new Map<string, { title: string; count: number }>();
	for (const l of leads) {
		if (!l.vehicle) continue;
		const cur = vehicleCounts.get(l.vehicle.stock) ?? {
			title: l.vehicle.title,
			count: 0,
		};
		cur.count++;
		vehicleCounts.set(l.vehicle.stock, cur);
	}

	return {
		total: leads.length,
		sold,
		lost,
		open: leads.length - sold - lost,
		conversionRate: leads.length
			? Number(((sold / leads.length) * 100).toFixed(1))
			: 0,
		contacted: responses.length,
		avgResponseMin: responses.length
			? Math.round(responses.reduce((a, b) => a + b, 0) / responses.length)
			: null,
		medianResponseMin: median(responses),
		appointments: withAppt.length,
		showed,
		noShow,
		showRate:
			showed + noShow > 0
				? Math.round((showed / (showed + noShow)) * 100)
				: null,
		byType: tally(
			leads.map((l) =>
				(LEAD_TYPES as readonly string[]).includes(l.type)
					? LEAD_LABELS[l.type as LeadType]
					: l.type,
			),
		),
		bySource: tally(leads.map((l) => leadSource(l, ownHost))),
		lostReasons: tally(
			leads
				.filter((l) => l.status === "lost")
				.map((l) => l.lostReason || "No reason given"),
		),
		topVehicles: [...vehicleCounts]
			.map(([stock, v]) => ({ stock, label: v.title, count: v.count }))
			.sort((a, b) => b.count - a.count)
			.slice(0, 5),
	};
}
