import { cn } from "cn";
import { Camera, ExternalLink, FileCheck2, Star, Tag } from "lucide-react";
import { AdminStatusPill } from "#/components/admin/status-control";
import { useResolvedMediaUrl } from "#/components/admin/vehicle-thumb";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Switch } from "#/components/ui/switch";
import { Textarea } from "#/components/ui/textarea";
import { estimateMonthly } from "#/lib/finance";
import { miles, money } from "#/lib/format";
import { STATUS_OPTIONS, type VehicleDraftInput } from "#/types/admin";
import { CATEGORY_META } from "#/types/vehicle";

/** ISO timestamp → "YYYY-MM-DD" in the admin's local time (for <input type="date">). */
function isoToDateInput(iso: string | null): string {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "";
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" → ISO for the end of that day (local time); "" clears the expiry. */
function dateInputToIso(value: string): string | null {
	if (!value) return null;
	const d = new Date(`${value}T23:59:59`);
	return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function PricingStep({
	draft,
	onChange,
}: {
	draft: VehicleDraftInput;
	onChange: (patch: Partial<VehicleDraftInput>) => void;
}) {
	const firstPhoto = draft.media.find((m) => m.kind === "photo");
	const coverUrl = useResolvedMediaUrl(firstPhoto);
	const title =
		[draft.year, draft.make, draft.model, draft.trim]
			.filter(Boolean)
			.join(" ")
			.trim() || "Untitled Vehicle";
	const canFeature = draft.status !== "sold";

	return (
		<div className="grid gap-5 lg:grid-cols-[1fr_340px]">
			<div className="space-y-5">
				{/* Pricing card */}
				<Card className="gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="text-base">Pricing</CardTitle>
						<CardDescription>
							Set the public selling price or show "Call for Price" for
							specialty vehicles.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4 p-5">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="p-price" className="text-xs">
									Selling price (USD) *
								</Label>
								<div className="relative">
									<span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
										$
									</span>
									<Input
										id="p-price"
										inputMode="numeric"
										disabled={draft.callForPrice}
										value={draft.price || ""}
										onChange={(e) =>
											onChange({
												price:
													Number(e.target.value.replace(/[^0-9]/g, "")) || 0,
											})
										}
										placeholder="34900"
										className="pl-6 tabular-nums"
									/>
								</div>
							</div>

							<div className="space-y-1.5">
								<Label htmlFor="p-was" className="text-xs">
									Previous "Was" price (optional)
								</Label>
								<div className="relative">
									<span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
										$
									</span>
									<Input
										id="p-was"
										inputMode="numeric"
										disabled={draft.callForPrice}
										value={draft.previousPrice ?? ""}
										onChange={(e) => {
											const n = Number(e.target.value.replace(/[^0-9]/g, ""));
											onChange({ previousPrice: n > 0 ? n : null });
										}}
										placeholder="Optional"
										className="pl-6 tabular-nums"
									/>
								</div>
							</div>
						</div>

						{draft.previousPrice &&
							draft.price > 0 &&
							draft.previousPrice > draft.price && (
								<p className="text-xs text-success tabular-nums">
									Price reduction of {money(draft.previousPrice - draft.price)}{" "}
									will be highlighted.
								</p>
							)}

						<div className="space-y-3 border-t pt-4">
							<div className="flex items-center justify-between gap-4">
								<div>
									<Label htmlFor="p-cfp" className="text-xs font-medium">
										Call for Price
									</Label>
									<p className="text-[11px] text-muted-foreground">
										Hides the dollar amount and asks shoppers to inquire.
									</p>
								</div>
								<Switch
									id="p-cfp"
									checked={draft.callForPrice}
									onCheckedChange={(v) => onChange({ callForPrice: v })}
								/>
							</div>

							<div className="flex items-center justify-between gap-4">
								<div>
									<Label htmlFor="p-est" className="text-xs font-medium">
										Show monthly payment estimate
									</Label>
									<p className="text-[11px] text-muted-foreground">
										Displays estimated financing payment on the vehicle card.
									</p>
								</div>
								<Switch
									id="p-est"
									checked={draft.showPaymentEstimate}
									onCheckedChange={(v) => onChange({ showPaymentEstimate: v })}
								/>
							</div>
						</div>
					</CardContent>
				</Card>

				{/* Status & Visibility card */}
				<Card className="gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="text-base">
							Inventory status & homepage placement
						</CardTitle>
						<CardDescription>
							Control how this vehicle appears on Auto Royal's storefront.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4 p-5">
						<div className="grid gap-2 sm:grid-cols-2">
							{STATUS_OPTIONS.map((opt) => {
								const selected = draft.status === opt.value;
								return (
									<button
										key={opt.value}
										type="button"
										onClick={() =>
											onChange({
												status: opt.value,
												featuredOrder:
													opt.value === "sold" ? null : draft.featuredOrder,
											})
										}
										className={cn(
											"flex flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors hover:border-border-strong",
											selected && "border-primary bg-muted/40",
										)}
									>
										<AdminStatusPill status={opt.value} />
										<p className="text-[11px] leading-snug text-muted-foreground">
											{opt.publicRule}
										</p>
									</button>
								);
							})}
						</div>

						<div className="flex items-center justify-between gap-4 border-t pt-4">
							<div className="flex items-start gap-2.5">
								<Star
									className={cn(
										"mt-0.5 size-4 shrink-0",
										draft.featuredOrder !== null
											? "fill-current text-brand"
											: "text-muted-foreground",
									)}
								/>
								<div>
									<Label htmlFor="p-featured" className="text-xs font-medium">
										Feature on homepage
									</Label>
									<p className="text-[11px] text-muted-foreground">
										{canFeature
											? "Pins this vehicle into the homepage 'Best Quality Used Car Deals' carousel."
											: "Sold vehicles cannot be featured on the homepage."}
									</p>
								</div>
							</div>
							<Switch
								id="p-featured"
								disabled={!canFeature}
								checked={draft.featuredOrder !== null}
								onCheckedChange={(v) =>
									onChange({ featuredOrder: v ? 99 : null })
								}
							/>
						</div>

						<div className="space-y-2 border-t pt-4">
							<div className="flex items-center justify-between gap-2">
								<Label
									htmlFor="p-history-url"
									className="inline-flex items-center gap-1.5 text-xs font-medium"
								>
									<FileCheck2 className="size-3.5 text-muted-foreground" />
									CARFAX / vehicle history report link (optional)
								</Label>
								{draft.historyReportUrl?.trim() && (
									<a
										href={draft.historyReportUrl.trim()}
										target="_blank"
										rel="noopener noreferrer"
										className="inline-flex items-center gap-1 text-[11px] font-medium text-brand hover:underline"
									>
										Preview
										<ExternalLink className="size-3" />
									</a>
								)}
							</div>
							<Input
								id="p-history-url"
								type="url"
								value={draft.historyReportUrl ?? ""}
								onChange={(e) => onChange({ historyReportUrl: e.target.value })}
								placeholder="https://www.carfax.com/VehicleHistory/ar20/..."
								className="font-mono text-xs"
							/>
							<p className="text-[11px] text-muted-foreground">
								Leave blank to automatically use the dealer CARFAX / history
								provider connected in Settings. Paste a vehicle-specific
								authorized report link here to override it for this car.
							</p>
						</div>
					</CardContent>
				</Card>

				{/* Promotion */}
				<Card className="gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="inline-flex items-center gap-2 text-base">
							<Tag className="size-4 text-muted-foreground" />
							Promotion (optional)
						</CardTitle>
						<CardDescription>
							Shown on the listing until the end of the expiry date, then hidden
							automatically.
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-4 p-5 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="p-promo-label" className="text-xs font-medium">
								Offer headline
							</Label>
							<Input
								id="p-promo-label"
								value={draft.promoLabel}
								maxLength={80}
								onChange={(e) => onChange({ promoLabel: e.target.value })}
								placeholder="e.g. $500 off this week"
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="p-promo-expires" className="text-xs font-medium">
								Offer expires (end of day)
							</Label>
							<Input
								id="p-promo-expires"
								type="date"
								value={isoToDateInput(draft.promoExpiresAt)}
								onChange={(e) =>
									onChange({
										promoExpiresAt: dateInputToIso(e.target.value),
									})
								}
							/>
						</div>
						<div className="space-y-1.5 sm:col-span-2">
							<Label
								htmlFor="p-promo-conditions"
								className="text-xs font-medium"
							>
								Offer conditions
							</Label>
							<Textarea
								id="p-promo-conditions"
								value={draft.promoConditions}
								maxLength={600}
								rows={3}
								onChange={(e) => onChange({ promoConditions: e.target.value })}
								placeholder="e.g. Applies to the advertised price only. Cannot be combined with other offers. Subject to credit approval where financing is involved."
							/>
							{draft.promoLabel.trim() && !draft.promoExpiresAt && (
								<p className="text-xs text-warning">
									Add an expiry date: offers without one are not shown on the
									website.
								</p>
							)}
						</div>
					</CardContent>
				</Card>
			</div>

			{/* Live preview sidebar */}
			<div className="space-y-3">
				<p className="text-xs font-medium text-muted-foreground">
					Storefront card preview
				</p>
				<div className="overflow-hidden rounded-xl border bg-card">
					<div className="relative aspect-[3/2] bg-muted">
						{coverUrl ? (
							<img
								src={coverUrl}
								alt={title}
								className="size-full object-cover"
							/>
						) : (
							<div className="grid size-full place-items-center gap-1 text-xs text-muted-foreground">
								<Camera className="size-6 opacity-50" />
								<span>Photos coming soon</span>
							</div>
						)}
						<div className="absolute top-3 left-3 flex items-center gap-1.5">
							<AdminStatusPill status={draft.status} />
							{draft.featuredOrder !== null && (
								<span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
									<Star className="size-3 fill-current" />
									Featured
								</span>
							)}
						</div>
					</div>
					<div className="space-y-2 p-4">
						<p className="text-[11px] font-medium text-muted-foreground">
							{CATEGORY_META[draft.category].label} · {draft.body} ·{" "}
							{draft.drivetrain}
						</p>
						<h3 className="text-base font-semibold leading-snug tracking-tight">
							{title}
						</h3>
						<div className="flex items-baseline justify-between gap-2 pt-1">
							<div>
								<p className="text-lg font-semibold tabular-nums">
									{draft.callForPrice
										? "Call for Price"
										: draft.price > 0
											? money(draft.price)
											: "$0"}
								</p>
								{draft.previousPrice &&
									!draft.callForPrice &&
									draft.previousPrice > draft.price && (
										<p className="text-xs text-muted-foreground line-through tabular-nums">
											Was {money(draft.previousPrice)}
										</p>
									)}
							</div>
							<p className="text-xs tabular-nums text-muted-foreground">
								{miles(draft.mileage)}
							</p>
						</div>
						{draft.showPaymentEstimate &&
							!draft.callForPrice &&
							draft.price > 0 && (
								<p className="border-t pt-2 text-xs text-muted-foreground tabular-nums">
									Est. {money(estimateMonthly(draft.price))}/mo*
								</p>
							)}
					</div>
				</div>
			</div>
		</div>
	);
}
