import { createFileRoute } from "@tanstack/react-router";
import {
	AlertTriangle,
	CheckCircle2,
	Copy,
	ExternalLink,
	Eye,
	KeyRound,
	Loader2,
	Plus,
	Rss,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { IntegrationCardsSkeleton } from "#/components/admin/admin-skeletons";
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
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Switch } from "#/components/ui/switch";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import {
	CHANNEL_CATALOG,
	type FeedFormat,
	type MarketplaceChannel,
} from "#/lib/marketplace-feeds";
import {
	adminListFeedsFn,
	adminPreviewFeedFn,
	adminRotateFeedTokenFn,
	adminSaveFeedFn,
} from "#/server/feeds.functions";

export const Route = createFileRoute("/admin/integrations/feeds")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Marketplace Feeds — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminMarketplaceFeedsPage,
});

function AdminMarketplaceFeedsPage() {
	const [feeds, setFeeds] = useState<Awaited<
		ReturnType<typeof adminListFeedsFn>
	> | null>(() => getCachedAdminData("admin:feeds"));
	const [addOpen, setAddOpen] = useState(false);
	const [saving, setSaving] = useState(false);

	// Form state
	const [channel, setChannel] = useState<MarketplaceChannel>(
		"google_vehicle_listings",
	);
	const [name, setName] = useState("Google Free Vehicle Listings");
	const [slug, setSlug] = useState("google-vehicles");
	const [format, setFormat] = useState<FeedFormat>("tsv");
	const [requireToken, setRequireToken] = useState(false);
	const [dealerChannelId, setDealerChannelId] = useState("");
	const [freshUrl, setFreshUrl] = useState<string | null>(null);

	// Preview dialog
	const [preview, setPreview] = useState<{
		name: string;
		data: Awaited<ReturnType<typeof adminPreviewFeedFn>>;
	} | null>(null);
	const [previewBusy, setPreviewBusy] = useState<string | null>(null);

	const load = useCallback(async (force = false) => {
		try {
			const rows = await fetchCachedAdminData(
				"admin:feeds",
				() => adminListFeedsFn(),
				{ force },
			);
			setFeeds(rows);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not load feeds");
		}
	}, []);

	useEffect(() => {
		void load(false);
	}, [load]);

	const selectPresetChannel = (ch: MarketplaceChannel) => {
		setChannel(ch);
		const meta = CHANNEL_CATALOG.find((c) => c.id === ch);
		if (meta) {
			setName(meta.name);
			setSlug(meta.defaultSlug);
			setFormat(meta.defaultFormat);
		}
	};

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			const res = await adminSaveFeedFn({
				data: {
					name,
					slug,
					channel,
					format,
					enabled: true,
					requireToken,
					rules: {
						includeStatuses: ["available"],
						excludeCallForPrice: true,
						minPhotos: 1,
						requireVin: channel === "google_vehicle_listings",
						dealerChannelId: dealerChannelId || undefined,
					},
				},
			});
			const base = `${window.location.origin}/api/feeds/${res.slug}`;
			setFreshUrl(
				res.freshToken
					? `${base}?token=${encodeURIComponent(res.freshToken)}`
					: base,
			);
			setAddOpen(false);
			toast.success("Marketplace feed created");
			invalidateAdminCache("admin:feeds");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save feed");
		} finally {
			setSaving(false);
		}
	};

	const handlePreview = async (id: string, feedName: string) => {
		setPreviewBusy(id);
		try {
			const data = await adminPreviewFeedFn({ data: { id } });
			setPreview({ name: feedName, data });
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Preview failed");
		} finally {
			setPreviewBusy(null);
		}
	};

	const handleRotate = async (id: string) => {
		try {
			const res = await adminRotateFeedTokenFn({ data: { id } });
			const url = `${window.location.origin}/api/feeds/${res.slug}?token=${encodeURIComponent(res.freshToken)}`;
			setFreshUrl(url);
			toast.success("Feed token rotated — copy the new URL above");
			invalidateAdminCache("admin:feeds");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not rotate token",
			);
		}
	};

	const freeChannels = CHANNEL_CATALOG.filter((c) => c.tier === "free");
	const paidChannels = CHANNEL_CATALOG.filter((c) => c.tier === "paid");

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">
						Marketplace Inventory Feeds
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Automatic pull feeds for free channels (Google Free Vehicle
						Listings, CarGurus Free, Public CSV/JSON) plus paid marketplace
						options.
					</p>
				</div>
				<Button onClick={() => setAddOpen(true)}>
					<Plus className="mr-1.5 size-4" />
					Add feed
				</Button>
			</div>

			{freshUrl && (
				<Card className="border-brand/40 bg-brand/5">
					<CardHeader className="pb-2">
						<CardTitle className="text-base">Feed URL ready</CardTitle>
						<CardDescription>
							Paste this URL into Google Merchant Center, CarGurus, or your
							partner portal.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-wrap items-center gap-2">
						<Input
							readOnly
							value={freshUrl}
							className="flex-1 font-mono text-xs"
						/>
						<Button
							variant="outline"
							onClick={() => {
								void navigator.clipboard.writeText(freshUrl);
								toast.success("Feed URL copied");
							}}
						>
							<Copy className="mr-1.5 size-4" />
							Copy
						</Button>
						<Button variant="ghost" size="sm" onClick={() => setFreshUrl(null)}>
							Dismiss
						</Button>
					</CardContent>
				</Card>
			)}

			{!feeds ? (
				<IntegrationCardsSkeleton />
			) : feeds.length === 0 ? (
				<Card>
					<CardHeader>
						<CardTitle className="text-base">
							Quick-start free channels
						</CardTitle>
						<CardDescription>
							Enable any of these free, zero-ad-spend inventory feeds in one
							click.
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-3 md:grid-cols-2">
						{freeChannels.map((ch) => (
							<div
								key={ch.id}
								className="flex flex-col justify-between gap-3 rounded-xl border p-4"
							>
								<div className="space-y-1">
									<div className="flex items-center gap-2">
										<span className="font-medium text-sm">{ch.name}</span>
										<Badge variant="secondary">Free</Badge>
									</div>
									<p className="text-xs text-muted-foreground">
										{ch.description}
									</p>
								</div>
								<Button
									size="sm"
									variant="outline"
									className="w-fit"
									onClick={() => {
										selectPresetChannel(ch.id);
										setAddOpen(true);
									}}
								>
									Set up {ch.defaultFormat.toUpperCase()} feed
								</Button>
							</div>
						))}
					</CardContent>
				</Card>
			) : (
				<div className="grid gap-4 md:grid-cols-2">
					{feeds.map((f) => {
						const meta = CHANNEL_CATALOG.find((c) => c.id === f.channel);
						const feedPath = `/api/feeds/${f.slug}`;
						return (
							<Card key={f.id}>
								<CardHeader className="pb-3">
									<div className="flex items-start justify-between gap-2">
										<div>
											<CardTitle className="flex flex-wrap items-center gap-2 text-base">
												<Rss className="size-4 text-brand" />
												{f.name}
											</CardTitle>
											<CardDescription className="mt-1 flex flex-wrap gap-1.5">
												<Badge
													variant="outline"
													className="uppercase text-[11px]"
												>
													{f.format}
												</Badge>
												<Badge
													variant={
														meta?.tier === "free" ? "secondary" : "outline"
													}
												>
													{meta?.tier === "free"
														? "Free channel"
														: "Paid option"}
												</Badge>
												{f.isProtected && (
													<Badge variant="outline">Token protected</Badge>
												)}
											</CardDescription>
										</div>
										<Badge variant={f.enabled ? "default" : "secondary"}>
											{f.enabled ? "Active" : "Paused"}
										</Badge>
									</div>
								</CardHeader>
								<CardContent className="space-y-3 text-xs text-muted-foreground">
									<div className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2.5 py-1.5 font-mono">
										<span className="truncate">{feedPath}</span>
										{!f.isProtected && (
											<a
												href={feedPath}
												target="_blank"
												rel="noreferrer"
												className="shrink-0 text-primary hover:underline"
											>
												<ExternalLink className="size-3.5" />
											</a>
										)}
									</div>
									<p>
										Last pull:{" "}
										{f.lastGeneratedAt
											? new Date(f.lastGeneratedAt).toLocaleString()
											: "Not pulled yet"}{" "}
										· {f.lastVehicleCount} vehicles · {f.lastWarningCount}{" "}
										warnings
									</p>
									<div className="flex flex-wrap gap-2">
										<Button
											size="sm"
											variant="outline"
											disabled={previewBusy === f.id}
											onClick={() => void handlePreview(f.id, f.name)}
										>
											{previewBusy === f.id ? (
												<Loader2 className="mr-1 size-3.5 animate-spin" />
											) : (
												<Eye className="mr-1 size-3.5" />
											)}
											Preview & validate
										</Button>
										{f.isProtected && (
											<Button
												size="sm"
												variant="ghost"
												onClick={() => void handleRotate(f.id)}
											>
												<KeyRound className="mr-1 size-3.5" />
												Rotate token
											</Button>
										)}
									</div>
								</CardContent>
							</Card>
						);
					})}
				</div>
			)}

			{/* Listed paid / partner options reference */}
			<Card>
				<CardHeader>
					<CardTitle className="text-base">
						Additional Paid & Partner Marketplace Options
					</CardTitle>
					<CardDescription>
						Available whenever the dealership opens a paid dealer account on any
						of these portals.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{paidChannels.map((ch) => (
						<div
							key={ch.id}
							className="rounded-lg border p-3 text-xs space-y-1.5"
						>
							<div className="flex items-center justify-between gap-2">
								<span className="font-semibold text-foreground">{ch.name}</span>
								<Badge variant="outline">Paid</Badge>
							</div>
							<p className="text-muted-foreground">{ch.description}</p>
							<Button
								size="sm"
								variant="ghost"
								className="h-7 px-2 text-xs"
								onClick={() => {
									selectPresetChannel(ch.id);
									setAddOpen(true);
								}}
							>
								Configure feed
							</Button>
						</div>
					))}
				</CardContent>
			</Card>

			{/* Add Feed Dialog */}
			<Dialog open={addOpen} onOpenChange={setAddOpen}>
				<DialogContent className="max-w-lg">
					<form onSubmit={handleSave} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Create marketplace feed</DialogTitle>
							<DialogDescription>
								Generates a live pull URL with automatic validation and
								permanent CDN photo links.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-3">
							<div className="space-y-1.5">
								<Label htmlFor="fd-ch">Marketplace channel</Label>
								<Select
									value={channel}
									onValueChange={(v) =>
										selectPresetChannel(v as MarketplaceChannel)
									}
								>
									<SelectTrigger id="fd-ch">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{CHANNEL_CATALOG.map((c) => (
											<SelectItem key={c.id} value={c.id}>
												{c.name} ({c.tier === "free" ? "Free" : "Paid"})
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="fd-name">Feed name *</Label>
									<Input
										id="fd-name"
										required
										value={name}
										onChange={(e) => setName(e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="fd-slug">URL slug *</Label>
									<Input
										id="fd-slug"
										required
										value={slug}
										onChange={(e) => setSlug(e.target.value)}
									/>
								</div>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="fd-fmt">Format</Label>
									<Select
										value={format}
										onValueChange={(v) => setFormat(v as FeedFormat)}
									>
										<SelectTrigger id="fd-fmt">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value="tsv">TSV (Google Merchant)</SelectItem>
											<SelectItem value="csv">CSV (Universal)</SelectItem>
											<SelectItem value="json">JSON (API)</SelectItem>
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="fd-did">Dealer channel ID (optional)</Label>
									<Input
										id="fd-did"
										value={dealerChannelId}
										onChange={(e) => setDealerChannelId(e.target.value)}
									/>
								</div>
							</div>
							<div className="flex items-center justify-between rounded-lg border p-3">
								<div>
									<p className="text-sm font-medium">Require secret token</p>
									<p className="text-xs text-muted-foreground">
										Leave off for public CSV/JSON URLs; turn on for private
										partner pulls.
									</p>
								</div>
								<Switch
									checked={requireToken}
									onCheckedChange={setRequireToken}
								/>
							</div>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setAddOpen(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={saving}>
								{saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
								Create feed
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Preview & Validation Dialog */}
			<Dialog
				open={Boolean(preview)}
				onOpenChange={(o) => !o && setPreview(null)}
			>
				<DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
					{preview && (
						<div className="space-y-4">
							<DialogHeader>
								<DialogTitle>Feed Preview — {preview.name}</DialogTitle>
								<DialogDescription>
									{preview.data.exportedCount} vehicles exported ·{" "}
									{preview.data.skippedCount} skipped ·{" "}
									{preview.data.issues.length} validation issue(s).
								</DialogDescription>
							</DialogHeader>

							{preview.data.issues.length === 0 ? (
								<div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-400">
									<CheckCircle2 className="size-4" />
									All eligible vehicles passed validation.
								</div>
							) : (
								<div className="space-y-2">
									<p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
										Vehicles needing attention
									</p>
									<div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2.5 text-xs">
										{preview.data.issues.map((iss) => (
											<div
												key={`${iss.vehicleId}-${iss.field}-${iss.message}`}
												className="flex items-start gap-2"
											>
												<AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-500" />
												<span>
													<strong>
														{iss.title} ({iss.stock})
													</strong>
													: {iss.message}
												</span>
											</div>
										))}
									</div>
								</div>
							)}

							<div className="space-y-1.5">
								<p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									Sample output
								</p>
								<pre className="max-h-60 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[11px]">
									{preview.data.sample || "(No exported vehicles yet)"}
								</pre>
							</div>
						</div>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}
