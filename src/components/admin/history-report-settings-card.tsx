import {
	CheckCircle2,
	ExternalLink,
	Eye,
	EyeOff,
	FileCheck2,
	Loader2,
	ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import {
	DEFAULT_HISTORY_REPORT_CONFIG,
	type DealerHistoryReportConfig,
	HISTORY_PROVIDER_OPTIONS,
	type HistoryReportProvider,
	resolveVehicleHistoryReport,
} from "#/lib/history-report";
import {
	getAdminHistoryReportSettingsFn,
	updateAdminHistoryReportSettingsFn,
} from "#/server/dealer-settings.functions";

const SAMPLE_TEST_VIN = "1FTFW1E84MFA00001";

export function HistoryReportSettingsCard() {
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [saved, setSaved] = useState<DealerHistoryReportConfig>(
		DEFAULT_HISTORY_REPORT_CONFIG,
	);

	const [provider, setProvider] = useState<HistoryReportProvider>("none");
	const [enabled, setEnabled] = useState(false);
	const [providerName, setProviderName] = useState("");
	const [dealerId, setDealerId] = useState("");
	const [partnerCode, setPartnerCode] = useState("");
	const [urlTemplate, setUrlTemplate] = useState("");
	const [apiKey, setApiKey] = useState("");
	const [showApiKey, setShowApiKey] = useState(false);
	const [clearApiKey, setClearApiKey] = useState(false);
	const [testVin, setTestVin] = useState(SAMPLE_TEST_VIN);

	useEffect(() => {
		let cancelled = false;
		getAdminHistoryReportSettingsFn()
			.then((cfg) => {
				if (cancelled) return;
				setSaved(cfg);
				setProvider(cfg.provider);
				setEnabled(cfg.enabled);
				setProviderName(cfg.providerName);
				setDealerId(cfg.dealerId);
				setPartnerCode(cfg.partnerCode);
				setUrlTemplate(cfg.urlTemplate);
			})
			.catch(() => {
				// Keep default state on transient load failure
			})
			.finally(() => {
				if (!cancelled) setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const selectedOption =
		HISTORY_PROVIDER_OPTIONS.find((o) => o.value === provider) ??
		HISTORY_PROVIDER_OPTIONS[0];

	const preview = useMemo(
		() =>
			resolveVehicleHistoryReport(
				{
					vin: testVin.trim() || SAMPLE_TEST_VIN,
					stock: "STK1059",
				},
				{
					enabled: provider !== "none" && enabled,
					provider,
					providerName,
					dealerId,
					partnerCode,
					urlTemplate,
					hasApiKey: saved.hasApiKey,
				},
			),
		[
			testVin,
			provider,
			enabled,
			providerName,
			dealerId,
			partnerCode,
			urlTemplate,
			saved.hasApiKey,
		],
	);

	const isDirty =
		provider !== saved.provider ||
		enabled !== saved.enabled ||
		providerName.trim() !== saved.providerName ||
		dealerId.trim() !== saved.dealerId ||
		partnerCode.trim() !== saved.partnerCode ||
		urlTemplate.trim() !== saved.urlTemplate ||
		apiKey.trim().length > 0 ||
		clearApiKey;

	const handleProviderChange = (next: HistoryReportProvider) => {
		setProvider(next);
		if (next === "none") {
			setEnabled(false);
		} else if (provider === "none") {
			setEnabled(true);
		}
	};

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		if (provider === "custom" && enabled) {
			if (!providerName.trim()) {
				toast.error("Enter the approved provider name");
				return;
			}
			if (!urlTemplate.trim()) {
				toast.error(
					"Enter the provider's report URL template containing {vin}",
				);
				return;
			}
		}
		setSaving(true);
		try {
			const updated = await updateAdminHistoryReportSettingsFn({
				data: {
					enabled: provider === "none" ? false : enabled,
					provider,
					providerName: providerName.trim(),
					dealerId: dealerId.trim(),
					partnerCode: partnerCode.trim(),
					urlTemplate: urlTemplate.trim(),
					apiKey: apiKey.trim() || undefined,
					clearApiKey: clearApiKey || undefined,
				},
			});
			setSaved(updated);
			setProvider(updated.provider);
			setEnabled(updated.enabled);
			setProviderName(updated.providerName);
			setDealerId(updated.dealerId);
			setPartnerCode(updated.partnerCode);
			setUrlTemplate(updated.urlTemplate);
			setApiKey("");
			setClearApiKey(false);
			toast.success(
				updated.enabled && updated.provider !== "none"
					? "Vehicle history report provider connected and live on listings"
					: "Vehicle history report settings saved",
			);
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Could not save vehicle history report settings",
			);
		} finally {
			setSaving(false);
		}
	};

	const activeLabel =
		saved.provider === "custom"
			? saved.providerName || "Custom Provider"
			: saved.provider === "carfax"
				? "CARFAX"
				: saved.provider === "autocheck"
					? "AutoCheck"
					: saved.provider === "vinaudit"
						? "VinAudit"
						: "";

	return (
		<Card className="gap-0 py-0 shadow-none">
			<CardHeader className="border-b px-5 py-4">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex items-center gap-2">
						<FileCheck2 className="size-4 text-muted-foreground" />
						<CardTitle className="text-base">
							Vehicle history reports (CARFAX &amp; approved providers)
						</CardTitle>
					</div>
					{loading ? (
						<Skeleton className="h-5 w-24 rounded-full" />
					) : saved.enabled && saved.provider !== "none" ? (
						<Badge className="gap-1 bg-success/15 text-success hover:bg-success/15">
							<CheckCircle2 className="size-3" />
							Connected · {activeLabel}
						</Badge>
					) : (
						<Badge variant="outline" className="text-muted-foreground">
							Not connected
						</Badge>
					)}
				</div>
				<CardDescription>
					Connect your CARFAX dealer account or another approved NMVTIS vehicle
					history report provider so shoppers can open authorized reports
					directly from every vehicle listing.
				</CardDescription>
			</CardHeader>

			<CardContent className="p-5">
				{loading ? (
					<div className="space-y-4">
						<Skeleton className="h-10 w-full max-w-md" />
						<Skeleton className="h-24 w-full" />
					</div>
				) : (
					<form onSubmit={handleSave} className="space-y-5">
						<div className="grid gap-4 lg:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="vhr-provider" className="text-xs">
									History report provider
								</Label>
								<Select
									value={provider}
									onValueChange={(v) =>
										handleProviderChange(v as HistoryReportProvider)
									}
								>
									<SelectTrigger id="vhr-provider" className="w-full">
										<SelectValue placeholder="Choose provider" />
									</SelectTrigger>
									<SelectContent>
										{HISTORY_PROVIDER_OPTIONS.map((opt) => (
											<SelectItem key={opt.value} value={opt.value}>
												{opt.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								<p className="text-[11px] text-muted-foreground">
									{selectedOption.description}
								</p>
							</div>

							<div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 px-4 py-3.5">
								<div className="space-y-0.5">
									<p className="text-sm font-medium">
										Enable authorized reports on listings
									</p>
									<p className="text-xs text-muted-foreground">
										{provider === "none"
											? "Select CARFAX, AutoCheck, VinAudit, or a custom provider first."
											: enabled
												? "Customers see the authorized report button on all published vehicles."
												: "Paused — listings fall back to free NHTSA recall lookup."}
									</p>
								</div>
								<Switch
									checked={provider !== "none" && enabled}
									disabled={provider === "none"}
									onCheckedChange={setEnabled}
									aria-label="Enable authorized vehicle history reports"
								/>
							</div>
						</div>

						{provider !== "none" && (
							<div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
								{provider === "custom" && (
									<div className="space-y-1.5 sm:col-span-2">
										<Label htmlFor="vhr-provider-name" className="text-xs">
											Approved provider name
										</Label>
										<Input
											id="vhr-provider-name"
											value={providerName}
											onChange={(e) => setProviderName(e.target.value)}
											placeholder="e.g. AutoCheck, Bumper, NMVTIS Partner"
										/>
									</div>
								)}

								<div className="space-y-1.5">
									<Label htmlFor="vhr-dealer-id" className="text-xs">
										{provider === "carfax"
											? "CARFAX Dealer ID"
											: provider === "autocheck"
												? "AutoCheck Dealer Site ID (CID)"
												: "Dealer / Account ID"}
									</Label>
									<Input
										id="vhr-dealer-id"
										value={dealerId}
										onChange={(e) => setDealerId(e.target.value)}
										placeholder={
											provider === "carfax"
												? "e.g. 123456"
												: provider === "autocheck"
													? "e.g. 9876543"
													: "Optional dealer account ID"
										}
									/>
								</div>

								{provider === "carfax" ? (
									<div className="space-y-1.5">
										<Label htmlFor="vhr-partner-code" className="text-xs">
											CARFAX Partner / Feed Code (optional)
										</Label>
										<Input
											id="vhr-partner-code"
											value={partnerCode}
											onChange={(e) => setPartnerCode(e.target.value)}
											placeholder="e.g. DVW_1 or your CARFAX partner ID"
										/>
									</div>
								) : (
									<div className="space-y-1.5">
										<Label htmlFor="vhr-api-key" className="text-xs">
											API key / dealer token (optional, server-only)
										</Label>
										<div className="relative">
											<Input
												id="vhr-api-key"
												type={showApiKey ? "text" : "password"}
												value={apiKey}
												onChange={(e) => {
													setApiKey(e.target.value);
													setClearApiKey(false);
												}}
												placeholder={
													saved.hasApiKey && !clearApiKey
														? "•••••••• (stored securely)"
														: "Optional provider API token"
												}
												className="pr-9"
											/>
											<button
												type="button"
												onClick={() => setShowApiKey((s) => !s)}
												aria-label={
													showApiKey ? "Hide API key" : "Show API key"
												}
												className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
											>
												{showApiKey ? (
													<EyeOff className="size-4" />
												) : (
													<Eye className="size-4" />
												)}
											</button>
										</div>
										{saved.hasApiKey && !clearApiKey && (
											<button
												type="button"
												onClick={() => {
													setClearApiKey(true);
													setApiKey("");
												}}
												className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-destructive"
											>
												Remove saved API key
											</button>
										)}
									</div>
								)}

								{provider === "carfax" && (
									<div className="space-y-1.5">
										<Label htmlFor="vhr-carfax-key" className="text-xs">
											CARFAX API key / token (optional, server-only)
										</Label>
										<div className="relative">
											<Input
												id="vhr-carfax-key"
												type={showApiKey ? "text" : "password"}
												value={apiKey}
												onChange={(e) => {
													setApiKey(e.target.value);
													setClearApiKey(false);
												}}
												placeholder={
													saved.hasApiKey && !clearApiKey
														? "•••••••• (stored securely)"
														: "Optional CARFAX feed token"
												}
												className="pr-9"
											/>
											<button
												type="button"
												onClick={() => setShowApiKey((s) => !s)}
												aria-label={
													showApiKey ? "Hide API key" : "Show API key"
												}
												className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
											>
												{showApiKey ? (
													<EyeOff className="size-4" />
												) : (
													<Eye className="size-4" />
												)}
											</button>
										</div>
										{saved.hasApiKey && !clearApiKey && (
											<button
												type="button"
												onClick={() => {
													setClearApiKey(true);
													setApiKey("");
												}}
												className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-destructive"
											>
												Remove saved API key
											</button>
										)}
									</div>
								)}

								<div
									className={
										provider === "carfax"
											? "space-y-1.5"
											: "space-y-1.5 sm:col-span-2"
									}
								>
									<Label htmlFor="vhr-template" className="text-xs">
										{provider === "custom"
											? "Authorized report URL template (required)"
											: "Custom report URL template (optional override)"}
									</Label>
									<Input
										id="vhr-template"
										value={urlTemplate}
										onChange={(e) => setUrlTemplate(e.target.value)}
										placeholder={selectedOption.defaultTemplateHint}
										className="font-mono text-xs"
									/>
									<p className="text-[11px] text-muted-foreground">
										Supports <code>{"{vin}"}</code>, <code>{"{stock}"}</code>,{" "}
										<code>{"{dealerId}"}</code>, and <code>{"{partner}"}</code>{" "}
										placeholders. Leave blank to use the standard{" "}
										{selectedOption.shortLabel} format.
									</p>
								</div>
							</div>
						)}

						{/* Live preview & test link */}
						<div className="space-y-3 rounded-lg border bg-muted/25 p-4">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div className="flex items-center gap-2 text-xs font-semibold text-foreground">
									<ShieldCheck className="size-4 text-brand" />
									Customer listing link preview
								</div>
								<div className="flex items-center gap-2">
									<Label
										htmlFor="vhr-test-vin"
										className="text-[11px] text-muted-foreground"
									>
										Test VIN:
									</Label>
									<Input
										id="vhr-test-vin"
										value={testVin}
										onChange={(e) =>
											setTestVin(e.target.value.toUpperCase().slice(0, 17))
										}
										className="h-7 w-44 font-mono text-xs"
									/>
								</div>
							</div>

							<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-background px-3 py-2.5">
								<div className="min-w-0 flex-1">
									<p className="text-xs font-semibold text-foreground">
										{preview.title}{" "}
										<span className="font-normal text-muted-foreground">
											— {preview.subtitle}
										</span>
									</p>
									<p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
										{preview.url}
									</p>
								</div>
								<Button
									asChild
									type="button"
									variant="outline"
									size="admin-sm"
									className="shrink-0"
								>
									<a
										href={preview.url}
										target="_blank"
										rel="noopener noreferrer"
									>
										Test link
										<ExternalLink className="size-3" />
									</a>
								</Button>
							</div>

							<p className="text-[11px] text-muted-foreground">
								Need a vehicle-specific tokenized CARFAX link (e.g.{" "}
								<code>carfax.com/VehicleHistory/ar20/...</code>)? You can also
								paste a direct report URL on any individual vehicle under{" "}
								<strong>Pricing &amp; Status</strong> to override the
								dealer-wide template for that car.
							</p>
						</div>

						<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
							<p className="text-xs text-muted-foreground">
								Credentials stay on the server; customers only receive the
								authorized report link.
							</p>
							<Button type="submit" size="admin" disabled={saving || !isDirty}>
								{saving && <Loader2 className="size-3.5 animate-spin" />}
								Save provider settings
							</Button>
						</div>
					</form>
				)}
			</CardContent>
		</Card>
	);
}
