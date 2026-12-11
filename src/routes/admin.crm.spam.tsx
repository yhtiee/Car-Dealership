import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	Loader2,
	Search,
	ShieldAlert,
	ShieldCheck,
	Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCrm } from "#/components/admin/crm/crm-context";
import { typeLabel, when } from "#/components/admin/crm/shared";
import { AdminPagination } from "#/components/admin/pagination-bar";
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
import { Card, CardContent } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { spamReasonLabel } from "#/lib/spam";
import { getSpamMetricsFn } from "#/server/admin-leads.functions";
import { getAdminSpamSettingsFn } from "#/server/dealer-settings.functions";
import type { AdminLead } from "#/types/lead";

export const Route = createFileRoute("/admin/crm/spam")({
	staticData: { isAdmin: true },
	component: CrmSpamPage,
});

function CrmSpamPage() {
	const {
		spamLeads,
		openLead,
		releaseFromSpam,
		deleteSpamLead,
		purgeSpamLeads,
	} = useCrm();
	const [query, setQuery] = useState("");
	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(25);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [purging, setPurging] = useState(false);
	const [confirmPurge, setConfirmPurge] = useState<"all" | "old" | null>(null);
	const [confirmDelete, setConfirmDelete] = useState<AdminLead | null>(null);
	const [retentionDays, setRetentionDays] = useState(30);
	const [metrics, setMetrics] = useState<{
		totalLast30d: number;
		spamLast30d: number;
		spamSharePct: number;
	} | null>(null);

	const spamCount = spamLeads?.length ?? 0;
	useEffect(() => {
		let cancelled = false;
		void spamCount;
		void Promise.all([
			getSpamMetricsFn().catch(() => null),
			getAdminSpamSettingsFn().catch(() => null),
		]).then(([m, s]) => {
			if (cancelled) return;
			if (m) setMetrics(m);
			if (s?.retentionDays) setRetentionDays(s.retentionDays);
		});
		return () => {
			cancelled = true;
		};
	}, [spamCount]);

	const filtered = useMemo(() => {
		if (!spamLeads) return [];
		const q = query.trim().toLowerCase();
		if (!q) return spamLeads;
		return spamLeads.filter((l) =>
			[
				l.name,
				l.email,
				l.phone,
				l.reference,
				l.message,
				l.vehicle?.title ?? "",
				...l.spamReasons.map(spamReasonLabel),
			]
				.join(" ")
				.toLowerCase()
				.includes(q),
		);
	}, [spamLeads, query]);

	const olderCount = useMemo(() => {
		if (!spamLeads) return 0;
		const cutoff = Date.now() - retentionDays * 86_400_000;
		return spamLeads.filter((l) => Date.parse(l.createdAt) < cutoff).length;
	}, [spamLeads, retentionDays]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
	const safePage = Math.min(page, totalPages);
	const paged = useMemo(
		() => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
		[filtered, safePage, pageSize],
	);

	// biome-ignore lint/correctness/useExhaustiveDependencies: reset to page 1 when search changes
	useEffect(() => setPage(1), [query]);

	const handleRelease = async (lead: AdminLead) => {
		setBusyId(lead.id);
		try {
			await releaseFromSpam(lead.id, true);
			toast.success(`${lead.name} moved back to Active Leads`);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not release lead",
			);
		} finally {
			setBusyId(null);
		}
	};

	const handleDelete = async (lead: AdminLead) => {
		setBusyId(lead.id);
		try {
			await deleteSpamLead(lead.id);
			toast.success("Spam lead deleted permanently");
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not delete lead");
		} finally {
			setBusyId(null);
			setConfirmDelete(null);
		}
	};

	const handlePurge = async (mode: "all" | "old") => {
		setPurging(true);
		try {
			const removed = await purgeSpamLeads(
				mode === "old" ? retentionDays : undefined,
			);
			toast.success(
				removed === 0
					? "Nothing to delete"
					: `Deleted ${removed} spam ${removed === 1 ? "lead" : "leads"}`,
			);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not purge spam");
		} finally {
			setPurging(false);
			setConfirmPurge(null);
		}
	};

	const pagination = (
		<AdminPagination
			page={safePage}
			pageSize={pageSize}
			totalItems={filtered.length}
			onPageChange={setPage}
			onPageSizeChange={(n) => {
				setPageSize(n);
				setPage(1);
			}}
			itemLabel="spam items"
		/>
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
					<span>
						{spamLeads
							? `${spamLeads.length} quarantined ${spamLeads.length === 1 ? "submission" : "submissions"}`
							: "Loading…"}
					</span>
					{metrics && metrics.totalLast30d > 0 && (
						<Badge
							variant="outline"
							className={
								metrics.spamSharePct < 5
									? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
									: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
							}
						>
							30d spam share: {metrics.spamSharePct}% ({metrics.spamLast30d}/
							{metrics.totalLast30d})
						</Badge>
					)}
				</div>
				<div className="flex flex-wrap gap-2">
					{olderCount > 0 && (
						<Button
							variant="outline"
							size="admin"
							disabled={purging}
							onClick={() => setConfirmPurge("old")}
						>
							<Trash2 className="size-3.5" />
							Purge &gt; {retentionDays}d ({olderCount})
						</Button>
					)}
					<Button
						variant="outline"
						size="admin"
						disabled={!spamLeads || spamLeads.length === 0 || purging}
						onClick={() => setConfirmPurge("all")}
					>
						{purging ? (
							<Loader2 className="size-3.5 animate-spin" />
						) : (
							<Trash2 className="size-3.5" />
						)}
						Empty spam
					</Button>
				</div>
			</div>

			<div className="flex items-start gap-2 rounded-md border bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground">
				<ShieldAlert className="mt-0.5 size-4 shrink-0 text-brand" />
				<span>
					Suspected spam is held here instead of triggering email alerts or CRM
					exports, so real buyers are never lost. Click{" "}
					<strong className="font-medium text-foreground">Not spam</strong> to
					restore any genuine enquiry.
				</span>
			</div>

			<div className="relative max-w-md">
				<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search sender, message, reason, reference"
					className="h-9 pl-9"
				/>
			</div>

			{!spamLeads ? (
				<div className="space-y-2">
					{["a", "b", "c"].map((k) => (
						<Skeleton key={k} className="h-12 w-full" />
					))}
				</div>
			) : filtered.length === 0 ? (
				<Card className="gap-0 py-0 shadow-none">
					<CardContent className="flex flex-col items-center gap-2 py-14 text-center text-sm text-muted-foreground">
						<ShieldCheck className="size-6 text-emerald-500" />
						{spamLeads.length === 0
							? "Spam folder is clean. Quarantined submissions will appear here."
							: "No quarantined submissions match that search."}
					</CardContent>
				</Card>
			) : (
				<>
					<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Sender</TableHead>
									<TableHead>Form / Message</TableHead>
									<TableHead>Signals</TableHead>
									<TableHead>Received</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{paged.map((l) => (
									<TableRow
										key={l.id}
										className="cursor-pointer"
										onClick={() => openLead(l.id)}
									>
										<TableCell>
											<div className="font-medium">{l.name}</div>
											<div className="text-xs text-muted-foreground">
												{l.email} · {l.phone}
											</div>
										</TableCell>
										<TableCell className="max-w-72">
											<div className="text-xs font-medium text-muted-foreground">
												{typeLabel(l.type)}
												{l.vehicle ? ` · ${l.vehicle.title}` : ""}
											</div>
											<div className="truncate text-sm">
												{l.message || (
													<span className="text-muted-foreground">
														No message
													</span>
												)}
											</div>
										</TableCell>
										<TableCell>
											<div className="flex flex-wrap items-center gap-1">
												<Badge
													variant="outline"
													className="border-amber-500/40 bg-amber-500/10 text-[11px] tabular-nums text-amber-700 dark:text-amber-300"
												>
													Score {l.spamScore}
												</Badge>
												{l.spamReasons.slice(0, 2).map((r) => (
													<Badge
														key={r}
														variant="secondary"
														className="text-[11px]"
													>
														{spamReasonLabel(r)}
													</Badge>
												))}
												{l.spamReasons.length > 2 && (
													<span className="text-[11px] text-muted-foreground">
														+{l.spamReasons.length - 2}
													</span>
												)}
											</div>
										</TableCell>
										<TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
											{when(l.createdAt)}
										</TableCell>
										<TableCell
											className="text-right"
											onClick={(e) => e.stopPropagation()}
										>
											<div className="inline-flex items-center gap-1.5">
												<Button
													size="admin-sm"
													variant="outline"
													disabled={busyId === l.id}
													onClick={() => void handleRelease(l)}
												>
													{busyId === l.id ? (
														<Loader2 className="size-3.5 animate-spin" />
													) : (
														<CheckCircle2 className="size-3.5" />
													)}
													Not spam
												</Button>
												<Button
													size="admin-sm"
													variant="ghost"
													disabled={busyId === l.id}
													onClick={() => setConfirmDelete(l)}
													aria-label={`Delete ${l.name}`}
													className="text-destructive hover:text-destructive"
												>
													<Trash2 className="size-3.5" />
												</Button>
											</div>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						{pagination}
					</div>

					<div className="space-y-2.5 md:hidden">
						{paged.map((l) => (
							<div
								key={l.id}
								className="space-y-3 rounded-lg border bg-card p-3.5"
							>
								<button
									type="button"
									onClick={() => openLead(l.id)}
									className="block w-full text-left"
								>
									<div className="flex items-start justify-between gap-2">
										<span className="truncate text-sm font-semibold">
											{l.name}
										</span>
										<span className="shrink-0 text-xs text-muted-foreground tabular-nums">
											{when(l.createdAt)}
										</span>
									</div>
									<p className="truncate text-xs text-muted-foreground">
										{l.email} · {typeLabel(l.type)}
									</p>
									{l.message && (
										<p className="mt-1 line-clamp-2 text-sm">{l.message}</p>
									)}
									<div className="mt-2 flex flex-wrap gap-1">
										<Badge
											variant="outline"
											className="border-amber-500/40 bg-amber-500/10 text-[11px] tabular-nums text-amber-700 dark:text-amber-300"
										>
											Score {l.spamScore}
										</Badge>
										{l.spamReasons.map((r) => (
											<Badge
												key={r}
												variant="secondary"
												className="text-[11px]"
											>
												{spamReasonLabel(r)}
											</Badge>
										))}
									</div>
								</button>
								<div className="flex items-center gap-2 border-t pt-2.5">
									<Button
										size="admin-sm"
										variant="outline"
										className="flex-1"
										disabled={busyId === l.id}
										onClick={() => void handleRelease(l)}
									>
										<CheckCircle2 className="size-3.5" />
										Not spam
									</Button>
									<Button
										size="admin-sm"
										variant="outline"
										disabled={busyId === l.id}
										onClick={() => setConfirmDelete(l)}
										className="text-destructive hover:text-destructive"
									>
										<Trash2 className="size-3.5" />
										Delete
									</Button>
								</div>
							</div>
						))}
						<div className="overflow-hidden rounded-lg border bg-card">
							{pagination}
						</div>
					</div>
				</>
			)}

			<AlertDialog
				open={confirmDelete !== null}
				onOpenChange={(o) => !o && setConfirmDelete(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete spam submission?</AlertDialogTitle>
						<AlertDialogDescription>
							This permanently removes{" "}
							<strong className="text-foreground">{confirmDelete?.name}</strong>{" "}
							({confirmDelete?.reference}) and any uploaded photos. This cannot
							be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							onClick={() => confirmDelete && void handleDelete(confirmDelete)}
						>
							Delete permanently
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<AlertDialog
				open={confirmPurge !== null}
				onOpenChange={(o) => !o && setConfirmPurge(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{confirmPurge === "old"
								? `Purge spam older than ${retentionDays} days?`
								: "Empty the Spam folder?"}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{confirmPurge === "old"
								? `This permanently deletes ${olderCount} quarantined ${olderCount === 1 ? "submission" : "submissions"} older than ${retentionDays} days and any attached photos.`
								: `This permanently deletes all ${spamLeads?.length ?? 0} quarantined submissions and any attached photos.`}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							onClick={() => confirmPurge && void handlePurge(confirmPurge)}
						>
							Delete permanently
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
