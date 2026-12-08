import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import {
	type CountRow,
	computeLeadReport,
	REPORT_RANGES,
	type ReportRange,
} from "#/lib/crm/report";
import { shortDuration } from "#/lib/crm/time";
import { site } from "#/lib/site";
import type { AdminLead } from "#/types/lead";

/**
 * CRM report. Headline numbers as stat tiles; every breakdown is a ranked list of
 * one-hue horizontal bars (name, bar, figure per row; largest first).
 */
export function LeadReport({ leads }: { leads: AdminLead[] }) {
	const [range, setRange] = useState<ReportRange>("30d");
	const ownHost = useMemo(() => {
		try {
			return new URL(site.url).hostname;
		} catch {
			return "";
		}
	}, []);
	const r = useMemo(
		() => computeLeadReport(leads, range, new Date(), ownHost),
		[leads, range, ownHost],
	);

	const tiles = [
		{ label: "Leads", value: String(r.total), sub: `${r.open} open` },
		{
			label: "Converted to sale",
			value: `${r.conversionRate}%`,
			sub: `${r.sold} sold · ${r.lost} lost`,
		},
		{
			label: "Median first reply",
			value:
				r.medianResponseMin === null
					? "—"
					: shortDuration(r.medianResponseMin * 60_000),
			sub:
				r.avgResponseMin === null
					? "No replies logged yet"
					: `Average ${shortDuration(r.avgResponseMin * 60_000)} · ${r.contacted} contacted`,
		},
		{
			label: "Appointment show rate",
			value: r.showRate === null ? "—" : `${r.showRate}%`,
			sub:
				r.appointments === 0
					? "No appointments yet"
					: `${r.showed} showed · ${r.noShow} no-show · ${r.appointments} booked`,
		},
	];

	return (
		<section className="space-y-3" aria-labelledby="crm-report-h">
			{/* Filter in one row above the figures */}
			<div className="flex flex-wrap items-end justify-between gap-2">
				<div>
					<h2 id="crm-report-h" className="text-base font-semibold">
						Leads report
					</h2>
					<p className="text-sm text-muted-foreground">
						Enquiries received in the period, and how they ended.
					</p>
				</div>
				<fieldset
					className="inline-flex rounded-md border p-0.5"
					aria-label="Period"
				>
					{REPORT_RANGES.map((o) => (
						<button
							key={o.id}
							type="button"
							aria-pressed={range === o.id}
							onClick={() => setRange(o.id)}
							className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors aria-pressed:bg-muted aria-pressed:text-foreground"
						>
							{o.label}
						</button>
					))}
				</fieldset>
			</div>

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				{tiles.map((t) => (
					<Card key={t.label} className="gap-1 py-4 shadow-none">
						<CardContent className="px-4">
							<p className="text-xs font-medium text-muted-foreground">
								{t.label}
							</p>
							<p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
								{t.value}
							</p>
							<p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
								{t.sub}
							</p>
						</CardContent>
					</Card>
				))}
			</div>

			{r.total === 0 ? (
				<p className="rounded-md border p-6 text-center text-sm text-muted-foreground">
					No leads in this period.
				</p>
			) : (
				<div className="grid gap-3 md:grid-cols-2">
					<RankedBars title="By type" rows={r.byType} total={r.total} />
					<RankedBars
						title="By source"
						rows={r.bySource}
						total={r.total}
						note="UTM source, else the site that sent them; Direct = typed in or bookmarked."
					/>
					<RankedBars
						title="Top vehicles"
						rows={r.topVehicles.map((v) => ({
							label: `${v.label} · ${v.stock}`,
							count: v.count,
						}))}
						total={r.total}
						empty="No vehicle enquiries in this period."
					/>
					<RankedBars
						title="Why leads were lost"
						rows={r.lostReasons}
						total={r.lost}
						empty="No lost leads in this period."
					/>
				</div>
			)}
		</section>
	);
}

/** Name, one-hue bar and figure per row; bars share one baseline so lengths compare. */
function RankedBars({
	title,
	rows,
	total,
	note,
	empty = "Nothing yet.",
}: {
	title: string;
	rows: CountRow[];
	total: number;
	note?: string;
	empty?: string;
}) {
	const max = Math.max(1, ...rows.map((r) => r.count));
	return (
		<Card className="gap-2 py-4 shadow-none">
			<CardHeader className="px-4">
				<CardTitle className="text-sm font-semibold">{title}</CardTitle>
				{note && <p className="text-xs text-muted-foreground">{note}</p>}
			</CardHeader>
			<CardContent className="px-4">
				{rows.length === 0 ? (
					<p className="text-sm text-muted-foreground">{empty}</p>
				) : (
					// A list (not a canvas): the names and figures are the table view.
					<ul className="space-y-2.5">
						{rows.map((row) => {
							const share =
								total > 0 ? Math.round((row.count / total) * 100) : 0;
							return (
								<li
									key={row.label}
									className="group grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded-sm text-sm sm:grid-cols-[minmax(0,11rem)_1fr_auto]"
									title={`${row.label}: ${row.count} (${share}%)`}
								>
									<span className="truncate capitalize text-foreground">
										{row.label}
									</span>
									<span className="h-2 rounded-full bg-muted" aria-hidden>
										<span
											className="block h-full rounded-full bg-brand transition-opacity group-hover:opacity-80"
											style={{
												width: `${Math.max(2, (row.count / max) * 100)}%`,
											}}
										/>
									</span>
									<span className="text-right text-muted-foreground tabular-nums">
										<span className="font-medium text-foreground">
											{row.count}
										</span>{" "}
										<span className="text-xs">{share}%</span>
									</span>
								</li>
							);
						})}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}
