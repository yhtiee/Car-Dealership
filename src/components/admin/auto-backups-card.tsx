import { DatabaseBackup, Download, Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { triggerBrowserDownload } from "#/lib/admin/export";
import {
	type BackupSnapshotSummary,
	downloadBackupSnapshotFn,
	listBackupSnapshotsFn,
	runBackupSnapshotNowFn,
} from "#/server/backup-snapshots.functions";

const when = (iso: string) =>
	new Date(iso).toLocaleString("en-US", {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone: "America/Los_Angeles",
	});
const kb = (n: number) =>
	n > 1024 * 1024
		? `${(n / 1024 / 1024).toFixed(1)} MB`
		: `${Math.max(1, Math.round(n / 1024))} KB`;

/** Admin → Export & Backup: daily automatic snapshots, with "Back up now" and downloads. */
export function AutoBackupsCard() {
	const { profile } = useAdminAuth();
	const [rows, setRows] = useState<BackupSnapshotSummary[] | null>(null);
	const [running, setRunning] = useState(false);
	const [downloading, setDownloading] = useState<string | null>(null);
	const [stepUpFor, setStepUpFor] = useState<string | null>(null);

	const load = useCallback(() => {
		listBackupSnapshotsFn()
			.then(setRows)
			.catch(() => setRows([]));
	}, []);
	useEffect(load, [load]);

	const download = async (id: string, stepUpToken?: string) => {
		setDownloading(id);
		try {
			const res = await downloadBackupSnapshotFn({ data: { id, stepUpToken } });
			triggerBrowserDownload(res.content, res.filename, "application/json");
			toast.success(`Downloaded ${res.filename}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Download failed");
		} finally {
			setDownloading(null);
		}
	};

	const runNow = async () => {
		setRunning(true);
		try {
			const res = await runBackupSnapshotNowFn();
			toast.success(`Backup saved: ${res.filename}`);
			load();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Backup failed");
		} finally {
			setRunning(false);
		}
	};

	const latest = rows?.[0];
	const stale =
		latest && Date.now() - Date.parse(latest.createdAt) > 36 * 60 * 60 * 1000;

	return (
		<Card className="gap-0 py-0 shadow-none">
			<CardHeader className="border-b px-5 py-4">
				<CardTitle className="flex items-center gap-2 text-base">
					<DatabaseBackup className="size-4 text-muted-foreground" />
					Automatic backups
				</CardTitle>
				<CardDescription>
					A copy of inventory, leads, locations, settings and blog posts is
					saved every night; the last 30 are kept. Downloads include customer
					details, so 2FA confirmation is required.
				</CardDescription>
			</CardHeader>
			<CardContent className="grid gap-4 p-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<p className="text-sm">
						{rows === null ? (
							<Skeleton className="h-4 w-48" />
						) : latest ? (
							<>
								Last backup:{" "}
								<b className={stale ? "text-warning" : undefined}>
									{when(latest.createdAt)}
								</b>
								{stale && " (over a day ago: check the cron job)"}
							</>
						) : (
							"No automatic backups yet."
						)}
					</p>
					<Button
						size="sm"
						variant="outline"
						onClick={runNow}
						disabled={running}
					>
						{running && <Loader2 className="size-4 animate-spin" />}
						Back up now
					</Button>
				</div>
				{rows && rows.length > 0 && (
					<ul className="divide-y rounded-md border text-sm">
						{rows.slice(0, 7).map((r) => (
							<li
								key={r.id}
								className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
							>
								<span>
									{when(r.createdAt)}
									<span className="ml-2 text-xs text-muted-foreground">
										{r.trigger === "cron" ? "Nightly" : "Manual"} ·{" "}
										{r.counts.vehicles ?? 0} vehicles · {r.counts.leads ?? 0}{" "}
										leads · {kb(r.sizeBytes)}
									</span>
								</span>
								<Button
									size="sm"
									variant="ghost"
									disabled={downloading === r.id}
									onClick={() =>
										profile?.twoFactorEnabled
											? setStepUpFor(r.id)
											: void download(r.id)
									}
								>
									<Download className="size-4" /> Download
								</Button>
							</li>
						))}
					</ul>
				)}
			</CardContent>
			<StepUpMfaDialog
				open={stepUpFor !== null}
				onOpenChange={(open) => {
					if (!open) setStepUpFor(null);
				}}
				title="Verify to download backup"
				description="Backups include customer contact details. Confirm via Email 2FA to continue."
				confirmLabel="Verify & download"
				onVerified={async (token) => {
					const id = stepUpFor;
					setStepUpFor(null);
					if (id) await download(id, token);
				}}
			/>
		</Card>
	);
}
