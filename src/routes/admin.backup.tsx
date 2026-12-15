import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	DatabaseBackup,
	Download,
	FileSpreadsheet,
	ShieldCheck,
	Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BackupSkeleton } from "#/components/admin/admin-skeletons";
import { AutoBackupsCard } from "#/components/admin/auto-backups-card";
import { AdminPagination } from "#/components/admin/pagination-bar";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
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
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Label } from "#/components/ui/label";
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
import { useAdminAuth } from "#/lib/admin/auth-context";
import {
	type CsvPreset,
	type CsvScope,
	filterVehiclesByScope,
	parseBackupJson,
} from "#/lib/admin/export";
import { useAdminInventory } from "#/lib/admin/store";

export const Route = createFileRoute("/admin/backup")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Export & Backup — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminBackupPage,
});

function AdminBackupPage() {
	const { profile } = useAdminAuth();
	const {
		hydrated,
		vehicles,
		backupHistory,
		auditLog,
		exportCsv,
		createFullBackup,
		restoreFromBackupJson,
	} = useAdminInventory();

	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const [csvScope, setCsvScope] = useState<CsvScope>("active");
	const [csvPreset, setCsvPreset] = useState<CsvPreset>("standard");

	const [mfaBackupOpen, setMfaBackupOpen] = useState(false);
	const [mfaRestoreRaw, setMfaRestoreRaw] = useState<string | null>(null);
	const [backupPage, setBackupPage] = useState(1);
	const [auditPage, setAuditPage] = useState(1);
	const LOG_PAGE_SIZE = 8;
	const [pendingRestore, setPendingRestore] = useState<{
		filename: string;
		raw: string;
		vehicleCount: number;
		exportedAt: string;
	} | null>(null);

	const matchingCsvCount = useMemo(
		() => filterVehiclesByScope(vehicles, csvScope).length,
		[vehicles, csvScope],
	);

	const pagedBackups = useMemo(() => {
		const start = (backupPage - 1) * LOG_PAGE_SIZE;
		return backupHistory.slice(start, start + LOG_PAGE_SIZE);
	}, [backupHistory, backupPage]);

	const pagedAudit = useMemo(() => {
		const start = (auditPage - 1) * LOG_PAGE_SIZE;
		return auditLog.slice(start, start + LOG_PAGE_SIZE);
	}, [auditLog, auditPage]);

	const handleExportCsv = async () => {
		try {
			const res = await exportCsv(csvScope, csvPreset);
			toast.success(`Downloaded ${res.filename} (${res.rowCount} rows)`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "CSV export failed");
		}
	};

	const handleFullBackupClick = async () => {
		if (profile?.twoFactorEnabled) {
			setMfaBackupOpen(true);
			return;
		}
		try {
			const res = await createFullBackup();
			toast.success(`Downloaded ${res.filename} (${res.recordCount} records)`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Backup failed");
		}
	};

	const runRestore = async (raw: string, stepUpToken?: string) => {
		try {
			const res = await restoreFromBackupJson(raw, stepUpToken);
			if (res.ok) {
				toast.success(`Restored ${res.recordCount} vehicles`);
			} else {
				toast.error(res.error);
			}
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Restore failed");
		}
	};

	const handleRestoreFilePicked = async (
		e: React.ChangeEvent<HTMLInputElement>,
	) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		const text = await file.text();
		const parsed = parseBackupJson(text);
		if (!parsed.ok) {
			toast.error(parsed.error);
			return;
		}
		setPendingRestore({
			filename: file.name,
			raw: text,
			vehicleCount: parsed.data.vehicles.length,
			exportedAt: parsed.data.exportedAt,
		});
	};

	if (!hydrated) {
		return <BackupSkeleton />;
	}

	return (
		<div className="space-y-6">
			{/* Top two primary action cards */}
			<div className="grid gap-5 lg:grid-cols-2">
				{/* CSV Inventory Export */}
				<Card className="gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="flex items-center gap-2 text-base">
							<FileSpreadsheet className="size-4 text-brand" />
							Export inventory (CSV / Excel)
						</CardTitle>
						<CardDescription>
							Download a spreadsheet-ready CSV file directly from Supabase
							Postgres.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4 p-5">
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label className="text-xs">Vehicles to include</Label>
								<Select
									value={csvScope}
									onValueChange={(v) => setCsvScope(v as CsvScope)}
								>
									<SelectTrigger className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="active">Active inventory</SelectItem>
										<SelectItem value="all">
											All records ({vehicles.length})
										</SelectItem>
										<SelectItem value="sold">Sold vehicles only</SelectItem>
										<SelectItem value="drafts">Drafts only</SelectItem>
										<SelectItem value="archived">Archived only</SelectItem>
									</SelectContent>
								</Select>
							</div>

							<div className="space-y-1.5">
								<Label className="text-xs">Columns preset</Label>
								<Select
									value={csvPreset}
									onValueChange={(v) => setCsvPreset(v as CsvPreset)}
								>
									<SelectTrigger className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="standard">
											Standard listing sheet
										</SelectItem>
										<SelectItem value="full">
											Full (includes internal notes)
										</SelectItem>
										<SelectItem value="pricing">
											Pricing, VINs & sold dates
										</SelectItem>
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="flex items-center justify-between border-t pt-4">
							<p className="text-xs text-muted-foreground tabular-nums">
								{matchingCsvCount}{" "}
								{matchingCsvCount === 1 ? "vehicle" : "vehicles"} matched
							</p>
							<Button
								type="button"
								size="admin"
								disabled={matchingCsvCount === 0}
								onClick={handleExportCsv}
							>
								<Download className="size-4" />
								Download CSV
							</Button>
						</div>
					</CardContent>
				</Card>

				{/* Full JSON System Backup */}
				<Card className="gap-0 py-0 shadow-none">
					<CardHeader className="border-b px-5 py-4">
						<CardTitle className="flex items-center gap-2 text-base">
							<DatabaseBackup className="size-4 text-brand" />
							Full inventory backup
						</CardTitle>
						<CardDescription>
							Download a complete JSON snapshot of all vehicles, price
							histories, featured order, and audit logs.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4 p-5">
						<div className="flex items-start gap-2.5 rounded-md border bg-muted/40 p-3 text-xs">
							<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
							<div>
								<p className="font-medium text-foreground">
									Connected to Supabase Postgres 17
								</p>
								<p className="mt-0.5 text-muted-foreground">
									Backups export live database records and log every snapshot in
									your audit trail.
								</p>
							</div>
						</div>

						<div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
							<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
								<ShieldCheck className="size-3.5 text-brand" />
								<span>
									{profile?.twoFactorEnabled
										? "Protected by Email 2FA confirmation"
										: "Enable Email 2FA in Settings for step-up protection"}
								</span>
							</div>
							<Button
								type="button"
								size="admin"
								onClick={handleFullBackupClick}
							>
								<Download className="size-4" />
								Download full backup
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>

			{/* Restore from Backup */}
			<AutoBackupsCard />

			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Restore from backup</CardTitle>
					<CardDescription>
						Import or restore vehicles from a previously downloaded Auto Royal
						JSON backup file.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
					<Button
						type="button"
						variant="outline"
						size="admin"
						onClick={() => fileInputRef.current?.click()}
					>
						<Upload className="size-4" />
						Restore from JSON backup
					</Button>
					<input
						ref={fileInputRef}
						type="file"
						accept="application/json,.json"
						className="hidden"
						onChange={handleRestoreFilePicked}
					/>
				</CardContent>
			</Card>

			{/* Export & Backup History */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Export & backup history</CardTitle>
					<CardDescription>
						Recent exports, manual snapshots, and restores.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<Table>
						<TableHeader>
							<TableRow className="bg-muted/30">
								<TableHead className="pl-5">Date</TableHead>
								<TableHead>Type</TableHead>
								<TableHead>Scope</TableHead>
								<TableHead className="text-right">Records</TableHead>
								<TableHead className="pr-5">Actor</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{pagedBackups.map((row) => (
								<TableRow key={row.id}>
									<TableCell className="pl-5 text-sm tabular-nums text-text-2">
										{new Date(row.timestamp).toLocaleString()}
									</TableCell>
									<TableCell>
										<Badge
											variant="outline"
											className="rounded-md text-xs font-normal"
										>
											{row.type === "csv_export"
												? "CSV Export"
												: row.type === "json_backup"
													? "JSON Backup"
													: row.type === "auto_snapshot"
														? "Auto Backup"
														: "Restore"}
										</Badge>
									</TableCell>
									<TableCell className="text-sm">
										<span className="font-medium">{row.scope}</span>
										<span className="block text-xs text-muted-foreground">
											{row.filename}
										</span>
									</TableCell>
									<TableCell className="text-right text-sm tabular-nums">
										{row.recordCount}
									</TableCell>
									<TableCell className="pr-5 text-sm text-text-2">
										{row.actor}
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
					<AdminPagination
						page={backupPage}
						pageSize={LOG_PAGE_SIZE}
						totalItems={backupHistory.length}
						onPageChange={setBackupPage}
						itemLabel="records"
					/>
				</CardContent>
			</Card>

			{/* Recent Audit Trail */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Recent audit log</CardTitle>
					<CardDescription>
						Logins, price changes, status updates, deletions, and exports.
					</CardDescription>
				</CardHeader>
				<CardContent className="p-0">
					<div className="divide-y px-5">
						{pagedAudit.map((entry) => (
							<div
								key={entry.id}
								className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
							>
								<span className="text-foreground">{entry.summary}</span>
								<span className="text-xs tabular-nums text-muted-foreground">
									{entry.actor} · {new Date(entry.timestamp).toLocaleString()}
								</span>
							</div>
						))}
					</div>
					<AdminPagination
						page={auditPage}
						pageSize={LOG_PAGE_SIZE}
						totalItems={auditLog.length}
						onPageChange={setAuditPage}
						itemLabel="events"
					/>
				</CardContent>
			</Card>

			{/* 2FA Step-up modal for Full Backup */}
			<StepUpMfaDialog
				open={mfaBackupOpen}
				onOpenChange={setMfaBackupOpen}
				title="Verify to download full backup"
				description="Full inventory backups include pricing history and private dealer notes. Confirm via Email 2FA to continue."
				confirmLabel="Verify & download"
				onVerified={async (stepUpToken) => {
					try {
						const res = await createFullBackup(stepUpToken);
						toast.success(
							`Downloaded ${res.filename} (${res.recordCount} records)`,
						);
					} catch (err) {
						toast.error(err instanceof Error ? err.message : "Backup failed");
					}
				}}
			/>

			{/* 2FA Step-up modal for Restore */}
			<StepUpMfaDialog
				open={mfaRestoreRaw !== null}
				onOpenChange={(open) => {
					if (!open) setMfaRestoreRaw(null);
				}}
				title="Verify to restore backup"
				description="Restoring overwrites vehicles that share a stock number with the backup. Confirm via Email 2FA to continue."
				confirmLabel="Verify & restore"
				onVerified={async (stepUpToken) => {
					const raw = mfaRestoreRaw;
					setMfaRestoreRaw(null);
					if (raw) await runRestore(raw, stepUpToken);
				}}
			/>

			{/* Restore confirmation */}
			<AlertDialog
				open={Boolean(pendingRestore)}
				onOpenChange={(open) => {
					if (!open) setPendingRestore(null);
				}}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Restore from backup file?</AlertDialogTitle>
						<AlertDialogDescription>
							This will restore{" "}
							<strong>{pendingRestore?.vehicleCount} vehicles</strong> from{" "}
							<strong className="font-medium text-foreground">
								{pendingRestore?.filename}
							</strong>{" "}
							(exported{" "}
							{pendingRestore
								? new Date(pendingRestore.exportedAt).toLocaleString()
								: ""}
							). Vehicles with a matching stock number are overwritten,
							including their photos, videos and price history.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel size="admin">Cancel</AlertDialogCancel>
						<AlertDialogAction
							size="admin"
							onClick={async () => {
								if (!pendingRestore) return;
								if (profile?.twoFactorEnabled) {
									setMfaRestoreRaw(pendingRestore.raw);
									setPendingRestore(null);
									return;
								}
								const raw = pendingRestore.raw;
								setPendingRestore(null);
								await runRestore(raw);
							}}
						>
							Restore backup
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
