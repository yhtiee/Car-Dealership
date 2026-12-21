import { createFileRoute } from "@tanstack/react-router";
import {
	CalendarCheck,
	Clock,
	Loader2,
	RefreshCw,
	Search,
	ShieldAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ReservationsListSkeleton } from "#/components/admin/admin-skeletons";
import { AdminPagination } from "#/components/admin/pagination-bar";
import {
	type AdminReservation,
	fmtDateTime,
	ReservationSheet,
	ReservationStatusBadge,
} from "#/components/admin/reservation-sheet";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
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
import { Switch } from "#/components/ui/switch";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { Textarea } from "#/components/ui/textarea";
import { useAdminAuth } from "#/lib/admin/auth-context";
import { hasPermission } from "#/lib/admin/permissions";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import { money } from "#/lib/format";
import {
	adminConvertReservationFn,
	adminExtendReservationFn,
	adminListReservationsFn,
	adminRefundReservationFn,
	adminSaveReservationPolicyFn,
} from "#/server/reservations.functions";

export const Route = createFileRoute("/admin/reservations")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Reservations — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminReservationsPage,
});

function AdminReservationsPage() {
	const { profile } = useAdminAuth();
	const canManage = hasPermission(profile, "reservations.manage");
	const canRefund = hasPermission(profile, "reservations.refund");
	const canConfig = hasPermission(profile, "integrations.manage");

	const [data, setData] = useState<Awaited<
		ReturnType<typeof adminListReservationsFn>
	> | null>(() => getCachedAdminData("admin:reservations"));
	const [busyId, setBusyId] = useState<string | null>(null);
	const [savingPolicy, setSavingPolicy] = useState(false);

	// Policy form state
	const [enabled, setEnabled] = useState(false);
	const [depositDollars, setDepositDollars] = useState("500");
	const [holdHours, setHoldHours] = useState("48");
	const [refundable, setRefundable] = useState(true);
	const [policySummary, setPolicySummary] = useState("");
	const [termsMarkdown, setTermsMarkdown] = useState("");
	const [termsVersion, setTermsVersion] = useState("2026-12-v1");

	const [openId, setOpenId] = useState<string | null>(null);
	const openReservation =
		data?.reservations.find((r) => r.id === openId) ?? null;

	const [refundPending, setRefundPending] = useState<{
		id: string;
		reference: string;
	} | null>(null);

	const load = useCallback(async (force = false) => {
		try {
			const res = await fetchCachedAdminData(
				"admin:reservations",
				() => adminListReservationsFn(),
				{ force },
			);
			setData(res);
			if (res.policy) {
				setEnabled(res.policy.enabled);
				setDepositDollars(
					String(Math.round(res.policy.depositAmountCents / 100)),
				);
				setHoldHours(String(res.policy.holdDurationHours));
				setRefundable(res.policy.refundable);
				setPolicySummary(res.policy.policySummary);
				setTermsMarkdown(res.policy.termsMarkdown);
				setTermsVersion(res.policy.termsVersion);
			}
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not load reservations",
			);
		}
	}, []);

	useEffect(() => {
		void load(false);
	}, [load]);

	const handleExtend = async (id: string) => {
		setBusyId(id);
		try {
			await adminExtendReservationFn({ data: { id, extraHours: 24 } });
			toast.success("Hold extended by 24 hours");
			invalidateAdminCache("admin:reservations");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not extend hold");
		} finally {
			setBusyId(null);
		}
	};

	const handleConvert = async (id: string) => {
		setBusyId(id);
		try {
			await adminConvertReservationFn({ data: { id } });
			toast.success("Deposit applied and vehicle marked Sold");
			invalidateAdminCache("admin:reservations");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not convert");
		} finally {
			setBusyId(null);
		}
	};

	const executeRefund = async (id: string, stepUpToken?: string) => {
		setBusyId(id);
		try {
			await adminRefundReservationFn({
				data: { id, reason: "Refunded by dealer admin", stepUpToken },
			});
			toast.success(
				"Deposit refunded via Stripe and vehicle returned to Available",
			);
			invalidateAdminCache("admin:reservations");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Refund failed");
		} finally {
			setBusyId(null);
		}
	};

	const handleSavePolicy = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingPolicy(true);
		try {
			await adminSaveReservationPolicyFn({
				data: {
					enabled,
					depositType: "fixed",
					depositAmountCents: Math.max(
						100,
						Math.round(Number(depositDollars) * 100),
					),
					holdDurationHours: Math.max(1, Number.parseInt(holdHours, 10) || 48),
					checkoutLockMinutes: 15,
					refundable,
					allowCallForPrice: false,
					minVehiclePrice: 0,
					policySummary,
					termsMarkdown,
					termsVersion,
				},
			});
			toast.success("Deposit policy saved");
			invalidateAdminCache("admin:reservations");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save policy");
		} finally {
			setSavingPolicy(false);
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">
						Online Reservations & Deposits
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Stripe immediate-charge refundable holds that lock vehicles
						automatically.
					</p>
				</div>
				<Button variant="outline" size="sm" onClick={() => void load(true)}>
					<RefreshCw className="mr-1.5 size-4" />
					Refresh
				</Button>
			</div>

			{data && !data.stripeConfigured && (
				<Card className="border-amber-500/40 bg-amber-500/5">
					<CardContent className="flex items-start gap-3 py-4 text-sm">
						<ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-500" />
						<div>
							<p className="font-medium">Stripe keys not configured yet</p>
							<p className="text-muted-foreground">
								Set <code className="font-mono">STRIPE_SECRET_KEY</code> and{" "}
								<code className="font-mono">STRIPE_WEBHOOK_SECRET</code> in your
								environment and point Stripe webhooks to{" "}
								<code className="font-mono">/api/webhooks/payments/stripe</code>{" "}
								to accept live deposits.
							</p>
						</div>
					</CardContent>
				</Card>
			)}

			<Tabs defaultValue="list">
				<TabsList>
					<TabsTrigger value="list">
						Reservations ({data?.reservations.length ?? 0})
					</TabsTrigger>
					{canConfig && (
						<TabsTrigger value="policy">Deposit Policy</TabsTrigger>
					)}
				</TabsList>

				<TabsContent value="list" className="mt-4 space-y-4">
					{!data ? (
						<ReservationsListSkeleton />
					) : (
						<ReservationsList
							reservations={data.reservations}
							onOpen={(r) => setOpenId(r.id)}
						/>
					)}
				</TabsContent>

				{canConfig && (
					<TabsContent value="policy" className="mt-4">
						<Card>
							<CardHeader>
								<CardTitle className="text-base">
									Stripe Deposit & Hold Settings
								</CardTitle>
								<CardDescription>
									Deposits are charged immediately via Stripe Checkout and can
									be refunded in one click.
								</CardDescription>
							</CardHeader>
							<CardContent>
								<form onSubmit={handleSavePolicy} className="space-y-4">
									<div className="flex items-center justify-between rounded-lg border p-3">
										<div>
											<p className="text-sm font-medium">
												Enable online reservations
											</p>
											<p className="text-xs text-muted-foreground">
												Shows "Reserve online" on eligible available vehicles.
											</p>
										</div>
										<Switch checked={enabled} onCheckedChange={setEnabled} />
									</div>

									<div className="grid gap-4 sm:grid-cols-3">
										<div className="space-y-1.5">
											<Label htmlFor="pol-amt">Deposit amount (USD)</Label>
											<Input
												id="pol-amt"
												type="number"
												min={1}
												value={depositDollars}
												onChange={(e) => setDepositDollars(e.target.value)}
											/>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor="pol-hrs">Hold duration (hours)</Label>
											<Input
												id="pol-hrs"
												type="number"
												min={1}
												max={336}
												value={holdHours}
												onChange={(e) => setHoldHours(e.target.value)}
											/>
										</div>
										<div className="space-y-1.5">
											<Label htmlFor="pol-ver">Terms version</Label>
											<Input
												id="pol-ver"
												value={termsVersion}
												onChange={(e) => setTermsVersion(e.target.value)}
											/>
										</div>
									</div>

									<div className="flex items-center gap-2.5">
										<Switch
											id="pol-ref"
											checked={refundable}
											onCheckedChange={setRefundable}
										/>
										<Label htmlFor="pol-ref" className="font-normal">
											Refundable deposit (recommended)
										</Label>
									</div>

									<div className="space-y-1.5">
										<Label htmlFor="pol-sum">Short summary</Label>
										<Textarea
											id="pol-sum"
											rows={2}
											value={policySummary}
											onChange={(e) => setPolicySummary(e.target.value)}
										/>
									</div>

									<div className="space-y-1.5">
										<Label htmlFor="pol-terms">
											Deposit terms shown to buyer
										</Label>
										<Textarea
											id="pol-terms"
											rows={4}
											value={termsMarkdown}
											onChange={(e) => setTermsMarkdown(e.target.value)}
										/>
									</div>

									<Button type="submit" disabled={savingPolicy}>
										{savingPolicy && (
											<Loader2 className="mr-1.5 size-4 animate-spin" />
										)}
										Save policy
									</Button>
								</form>
							</CardContent>
						</Card>
					</TabsContent>
				)}
			</Tabs>

			<ReservationSheet
				reservation={openReservation}
				stripeTestMode={data?.stripeTestMode ?? false}
				canManage={canManage}
				canRefund={canRefund}
				busy={openReservation !== null && busyId === openReservation.id}
				onOpenChange={(o) => !o && setOpenId(null)}
				onExtend={(r) => void handleExtend(r.id)}
				onConvert={(r) => void handleConvert(r.id)}
				onRefund={(r) => {
					if (profile?.twoFactorEnabled) {
						setRefundPending({ id: r.id, reference: r.reference });
					} else {
						void executeRefund(r.id);
					}
				}}
			/>

			<StepUpMfaDialog
				open={Boolean(refundPending)}
				onOpenChange={(o) => !o && setRefundPending(null)}
				title={`Refund reservation ${refundPending?.reference ?? ""}`}
				description="Enter your 6-digit verification code to issue a Stripe refund and release this vehicle."
				onVerified={(token) => {
					const target = refundPending;
					setRefundPending(null);
					if (target) void executeRefund(target.id, token);
				}}
			/>
		</div>
	);
}

const FILTERS = [
	{ key: "all", label: "All", match: () => true },
	{ key: "active", label: "Active", match: (s: string) => s === "active" },
	{
		key: "pending",
		label: "Pending payment",
		match: (s: string) => s === "pending_payment",
	},
	{ key: "sold", label: "Sold", match: (s: string) => s === "converted" },
	{
		key: "refunded",
		label: "Refunded",
		match: (s: string) => s === "refunded" || s === "released",
	},
	{
		key: "closed",
		label: "Expired / failed",
		match: (s: string) => s === "expired" || s === "failed",
	},
] as const;

function ReservationsList({
	reservations,
	onOpen,
}: {
	reservations: AdminReservation[];
	onOpen: (r: AdminReservation) => void;
}) {
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
	const [page, setPage] = useState(1);
	const [pageSize, setPageSize] = useState(25);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		const match = FILTERS.find((f) => f.key === filter)?.match ?? (() => true);
		return reservations.filter(
			(r) =>
				match(r.status) &&
				(!q ||
					[
						r.reference,
						r.customerName,
						r.customerEmail,
						r.customerPhone,
						r.vehicle.title,
						r.vehicle.stock,
					]
						.join(" ")
						.toLowerCase()
						.includes(q)),
		);
	}, [reservations, query, filter]);

	const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
	const safePage = Math.min(page, totalPages);
	const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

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
			itemLabel="reservations"
		/>
	);

	const holdOrCreated = (r: AdminReservation) =>
		r.status === "active" && r.holdExpiresAt ? (
			<span className="inline-flex items-center gap-1">
				<Clock className="size-3.5 text-muted-foreground" />
				{fmtDateTime(r.holdExpiresAt)}
			</span>
		) : (
			<span className="text-muted-foreground">{fmtDateTime(r.createdAt)}</span>
		);

	return (
		<>
			<div className="flex flex-wrap gap-2">
				<div className="relative min-w-52 flex-1">
					<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setPage(1);
						}}
						placeholder="Search reference, customer, vehicle"
						className="h-9 pl-9"
					/>
				</div>
				<div className="flex flex-wrap gap-1.5">
					{FILTERS.map((f) => (
						<button
							key={f.key}
							type="button"
							aria-pressed={filter === f.key}
							onClick={() => {
								setFilter(f.key);
								setPage(1);
							}}
							className="h-9 rounded-md border px-3 text-sm font-medium text-muted-foreground transition-colors aria-pressed:border-brand aria-pressed:bg-brand/10 aria-pressed:text-brand"
						>
							{f.label}
						</button>
					))}
				</div>
			</div>

			{filtered.length === 0 ? (
				<Card className="gap-0 py-0 shadow-none">
					<CardContent className="flex flex-col items-center gap-2 py-14 text-center text-sm text-muted-foreground">
						<CalendarCheck className="size-6" />
						{reservations.length === 0
							? "No online reservations yet."
							: "No reservations match."}
					</CardContent>
				</Card>
			) : (
				<>
					<div className="hidden overflow-hidden rounded-lg border bg-card md:block">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Reference</TableHead>
									<TableHead>Customer</TableHead>
									<TableHead>Vehicle</TableHead>
									<TableHead className="text-right">Deposit</TableHead>
									<TableHead>Status</TableHead>
									<TableHead>Hold ends / created</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{paged.map((r) => (
									<TableRow
										key={r.id}
										className="cursor-pointer"
										onClick={() => onOpen(r)}
									>
										<TableCell className="font-mono text-xs font-semibold">
											{r.reference}
										</TableCell>
										<TableCell>
											<div className="font-medium">{r.customerName}</div>
											<div className="text-xs text-muted-foreground">
												{r.customerPhone} · {r.customerEmail}
											</div>
										</TableCell>
										<TableCell className="max-w-64">
											<div className="truncate">{r.vehicle.title}</div>
											<div className="text-xs text-muted-foreground">
												{r.vehicle.stock}
											</div>
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{money(r.amountCents / 100)}
										</TableCell>
										<TableCell>
											<ReservationStatusBadge status={r.status} />
										</TableCell>
										<TableCell className="whitespace-nowrap tabular-nums">
											{holdOrCreated(r)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						{pagination}
					</div>
					<div className="space-y-2.5 md:hidden">
						{paged.map((r) => (
							<button
								key={r.id}
								type="button"
								onClick={() => onOpen(r)}
								className="block w-full rounded-lg border bg-card p-3.5 text-left"
							>
								<span className="flex items-start justify-between gap-2">
									<span className="min-w-0">
										<span className="block truncate text-sm font-semibold">
											{r.customerName}
										</span>
										<span className="block font-mono text-xs text-muted-foreground">
											{r.reference}
										</span>
									</span>
									<ReservationStatusBadge status={r.status} />
								</span>
								<span className="mt-1.5 block truncate text-[13px]">
									{r.vehicle.title}
								</span>
								<span className="mt-0.5 flex justify-between gap-2 text-[13px] tabular-nums">
									<span className="font-medium">
										{money(r.amountCents / 100)}
									</span>
									{holdOrCreated(r)}
								</span>
							</button>
						))}
						<div className="overflow-hidden rounded-lg border bg-card">
							{pagination}
						</div>
					</div>
				</>
			)}
		</>
	);
}
