import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	Copy,
	Database,
	FileSpreadsheet,
	Loader2,
	Play,
	Plus,
	RefreshCw,
	Upload,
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
import { Textarea } from "#/components/ui/textarea";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import { DMS_PROVIDER_CATALOG, type DmsProvider } from "#/lib/dms-sync";
import {
	adminListDmsFn,
	adminRunDmsCsvImportFn,
	adminRunDmsUrlSyncFn,
	adminSaveDmsConnectionFn,
} from "#/server/dms.functions";

export const Route = createFileRoute("/admin/integrations/dms")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "DMS Sync — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminDmsIntegrationsPage,
});

function AdminDmsIntegrationsPage() {
	const [data, setData] = useState<Awaited<
		ReturnType<typeof adminListDmsFn>
	> | null>(() => getCachedAdminData("admin:dms"));
	const [rawCsv, setRawCsv] = useState("");
	const [autoPublishCsv, setAutoPublishCsv] = useState(false);
	const [csvBusy, setCsvBusy] = useState(false);
	const [preview, setPreview] = useState<Awaited<
		ReturnType<typeof adminRunDmsCsvImportFn>
	> | null>(null);

	// New connection dialog
	const [connOpen, setConnOpen] = useState(false);
	const [connName, setConnName] = useState("");
	const [connProvider, setConnProvider] = useState<DmsProvider>("csv_url");
	const [connCsvUrl, setConnCsvUrl] = useState("");
	const [connAutoPublish, setConnAutoPublish] = useState(false);
	const [savingConn, setSavingConn] = useState(false);
	const [freshSecret, setFreshSecret] = useState<{
		id: string;
		secret: string;
	} | null>(null);

	const load = useCallback(async (force = false) => {
		try {
			const res = await fetchCachedAdminData(
				"admin:dms",
				() => adminListDmsFn(),
				{ force },
			);
			setData(res);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not load DMS settings",
			);
		}
	}, []);

	useEffect(() => {
		void load(false);
	}, [load]);

	const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;
		const text = await file.text();
		setRawCsv(text);
		setPreview(null);
		toast.success(`Loaded ${file.name}`);
	};

	const runCsv = async (dryRun: boolean) => {
		setCsvBusy(true);
		try {
			const res = await adminRunDmsCsvImportFn({
				data: { rawCsv, dryRun, autoPublishNew: autoPublishCsv },
			});
			setPreview(res);
			toast.success(
				dryRun
					? `Dry run ready: ${res.created} new, ${res.updated} updates`
					: `Live sync complete: ${res.created} created, ${res.updated} updated`,
			);
			invalidateAdminCache("admin:dms");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "CSV sync failed");
		} finally {
			setCsvBusy(false);
		}
	};

	const handleSaveConnection = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingConn(true);
		try {
			const res = await adminSaveDmsConnectionFn({
				data: {
					name: connName,
					provider: connProvider,
					enabled: true,
					autoPublishNew: connAutoPublish,
					csvUrl: connCsvUrl,
				},
			});
			if (res.freshWebhookSecret) {
				setFreshSecret({ id: res.id, secret: res.freshWebhookSecret });
			}
			setConnOpen(false);
			setConnName("");
			setConnCsvUrl("");
			toast.success("DMS connection saved");
			invalidateAdminCache("admin:dms");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save connection",
			);
		} finally {
			setSavingConn(false);
		}
	};

	const handleRunUrlSync = async (connectionId: string, dryRun: boolean) => {
		try {
			const res = await adminRunDmsUrlSyncFn({
				data: { connectionId, dryRun },
			});
			setPreview(res);
			toast.success(
				dryRun
					? `Dry run: ${res.created} new, ${res.updated} updates`
					: `Synced: ${res.created} created, ${res.updated} updated`,
			);
			invalidateAdminCache("admin:dms");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "URL sync failed");
		}
	};

	const vendorOptions = DMS_PROVIDER_CATALOG.filter((p) => p.tier === "vendor");

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">
						DMS Inventory Sync
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Import from CSV exports, scheduled CSV URLs, or webhooks while
						protecting your custom vehicle copy, photos and active online
						reservations.
					</p>
				</div>
				<Button onClick={() => setConnOpen(true)}>
					<Plus className="mr-1.5 size-4" />
					Add automated connection
				</Button>
			</div>

			{freshSecret && (
				<Card className="border-brand/40 bg-brand/5">
					<CardHeader className="pb-2">
						<CardTitle className="text-base">
							Inbound Webhook Credentials (shown once)
						</CardTitle>
						<CardDescription>
							POST JSON to{" "}
							<code className="font-mono">/api/integrations/dms/push</code> with
							these headers:
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-2 text-xs font-mono">
						<div>X-AutoRoyal-DMS-Connection: {freshSecret.id}</div>
						<div className="flex items-center gap-2">
							<span className="truncate">
								X-AutoRoyal-DMS-Token: {freshSecret.secret}
							</span>
							<Button
								size="sm"
								variant="outline"
								onClick={() => {
									void navigator.clipboard.writeText(freshSecret.secret);
									toast.success("Token copied");
								}}
							>
								<Copy className="size-3.5" />
							</Button>
						</div>
					</CardContent>
				</Card>
			)}

			{/* Free / Easy CSV Upload Wizard */}
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-base">
						<FileSpreadsheet className="size-4 text-brand" />
						CSV Inventory Import (Dry-Run & Live)
					</CardTitle>
					<CardDescription>
						Works with exports from DealerCenter, Frazer, vAuto, HomeNet, or
						Excel. Matches vehicles by VIN or Stock Number; new units default to
						Draft.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="flex flex-wrap items-center gap-3">
						<Label
							htmlFor="dms-csv-file"
							className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted/50"
						>
							<Upload className="size-4" />
							Upload .csv file
						</Label>
						<input
							id="dms-csv-file"
							type="file"
							accept=".csv,text/csv"
							className="hidden"
							onChange={(e) => void handleFilePick(e)}
						/>
						<div className="flex items-center gap-2">
							<Switch
								id="dms-auto-pub"
								checked={autoPublishCsv}
								onCheckedChange={setAutoPublishCsv}
							/>
							<Label htmlFor="dms-auto-pub" className="text-xs font-normal">
								Auto-publish newly created vehicles
							</Label>
						</div>
					</div>

					<Textarea
						rows={5}
						className="font-mono text-xs"
						placeholder="VIN,StockNumber,Year,Make,Model,Trim,Price,Mileage,Status&#10;1HGCM82633A004352,STK2001,2021,BMW,X5,xDrive40i,42995,31400,Available"
						value={rawCsv}
						onChange={(e) => setRawCsv(e.target.value)}
					/>

					<div className="flex flex-wrap gap-2">
						<Button
							variant="outline"
							disabled={csvBusy || !rawCsv.trim()}
							onClick={() => void runCsv(true)}
						>
							{csvBusy && <Loader2 className="mr-1.5 size-4 animate-spin" />}
							Dry-run preview
						</Button>
						<Button
							disabled={csvBusy || !rawCsv.trim()}
							onClick={() => void runCsv(false)}
						>
							<Play className="mr-1.5 size-4" />
							Apply live sync
						</Button>
					</div>

					{preview && (
						<div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-xs">
							<div className="flex flex-wrap items-center gap-2 font-medium">
								<Badge
									variant={preview.mode === "live" ? "default" : "outline"}
								>
									{preview.mode === "live" ? "Live applied" : "Dry run"}
								</Badge>
								<span>{preview.created} created</span> ·{" "}
								<span>{preview.updated} updated</span> ·{" "}
								<span>{preview.unchanged} unchanged</span> ·{" "}
								<span>{preview.conflicts} protected conflicts</span>
							</div>
							{preview.diffs.length > 0 && (
								<div className="max-h-44 space-y-1 overflow-y-auto pt-1 font-mono text-[11px]">
									{preview.diffs.map((d) => (
										<div key={`${d.action}-${d.vin}-${d.stock}-${d.detail}`}>
											[{d.action.toUpperCase()}] {d.title} ({d.stock}):{" "}
											{d.detail}
										</div>
									))}
								</div>
							)}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Configured Automated Connections */}
			{!data ? (
				<IntegrationCardsSkeleton />
			) : (
				data.connections.length > 0 && (
					<div className="grid gap-4 md:grid-cols-2">
						{data.connections.map((c) => (
							<Card key={c.id}>
								<CardHeader className="pb-2">
									<div className="flex items-center justify-between gap-2">
										<CardTitle className="flex items-center gap-2 text-base">
											<Database className="size-4 text-brand" />
											{c.name}
										</CardTitle>
										<Badge variant={c.enabled ? "default" : "secondary"}>
											{c.provider}
										</Badge>
									</div>
									<CardDescription className="text-xs">
										Last sync:{" "}
										{c.lastSyncAt
											? `${new Date(c.lastSyncAt).toLocaleString()} (${c.lastSyncStatus})`
											: "Never"}
									</CardDescription>
								</CardHeader>
								<CardContent className="flex flex-wrap gap-2">
									{c.provider === "csv_url" && (
										<>
											<Button
												size="sm"
												variant="outline"
												onClick={() => void handleRunUrlSync(c.id, true)}
											>
												Dry run
											</Button>
											<Button
												size="sm"
												onClick={() => void handleRunUrlSync(c.id, false)}
											>
												<RefreshCw className="mr-1 size-3.5" />
												Sync now
											</Button>
										</>
									)}
									{c.provider === "webhook_push" && (
										<span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
											<CheckCircle2 className="size-3.5 text-emerald-500" />
											Listening at /api/integrations/dms/push
										</span>
									)}
								</CardContent>
							</Card>
						))}
					</div>
				)
			)}

			{/* Listed Vendor DMS Options */}
			<Card>
				<CardHeader>
					<CardTitle className="text-base">
						Named DMS Vendor Options (Ready When Selected)
					</CardTitle>
					<CardDescription>
						All of these platforms can already sync today via CSV export or
						webhook; direct partner APIs can be plugged in once the dealership
						confirms its DMS.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
					{vendorOptions.map((v) => (
						<div key={v.id} className="rounded-lg border p-3 text-xs space-y-1">
							<p className="font-semibold text-foreground">{v.name}</p>
							<p className="text-muted-foreground">{v.description}</p>
						</div>
					))}
				</CardContent>
			</Card>

			{/* Add Automated Connection Dialog */}
			<Dialog open={connOpen} onOpenChange={setConnOpen}>
				<DialogContent className="max-w-lg">
					<form onSubmit={handleSaveConnection} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Add automated DMS connection</DialogTitle>
							<DialogDescription>
								Connect a scheduled CSV URL pull (runs every 30 min) or an
								HMAC-authenticated webhook endpoint.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-3">
							<div className="space-y-1.5">
								<Label htmlFor="dms-cname">Connection name *</Label>
								<Input
									id="dms-cname"
									required
									placeholder="e.g. DealerCenter Daily CSV"
									value={connName}
									onChange={(e) => setConnName(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="dms-cprov">Connection type</Label>
								<Select
									value={connProvider}
									onValueChange={(v) => setConnProvider(v as DmsProvider)}
								>
									<SelectTrigger id="dms-cprov">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="csv_url">
											Scheduled CSV URL Pull (Free)
										</SelectItem>
										<SelectItem value="webhook_push">
											Inbound Webhook API (Free / Zapier / Make)
										</SelectItem>
									</SelectContent>
								</Select>
							</div>
							{connProvider === "csv_url" && (
								<div className="space-y-1.5">
									<Label htmlFor="dms-curl">Published CSV URL *</Label>
									<Input
										id="dms-curl"
										type="url"
										required
										placeholder="https://..."
										value={connCsvUrl}
										onChange={(e) => setConnCsvUrl(e.target.value)}
									/>
								</div>
							)}
							<div className="flex items-center gap-2.5">
								<Switch
									id="dms-cauto"
									checked={connAutoPublish}
									onCheckedChange={setConnAutoPublish}
								/>
								<Label htmlFor="dms-cauto" className="text-sm font-normal">
									Auto-publish new vehicles (off = import as Draft)
								</Label>
							</div>
						</div>
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => setConnOpen(false)}
							>
								Cancel
							</Button>
							<Button type="submit" disabled={savingConn}>
								{savingConn && (
									<Loader2 className="mr-1.5 size-4 animate-spin" />
								)}
								Save connection
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	);
}
