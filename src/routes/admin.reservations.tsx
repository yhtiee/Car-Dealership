import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	Clock,
	Loader2,
	RefreshCw,
	RotateCcw,
	ShieldAlert,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ReservationsListSkeleton } from "#/components/admin/admin-skeletons";
import { StepUpMfaDialog } from "#/components/admin/step-up-mfa-dialog";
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
import { Switch } from "#/components/ui/switch";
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

				<TabsContent value="list" className="mt-4 space-y-3">
					{!data ? (
						<ReservationsListSkeleton />
					) : data.reservations.length === 0 ? (
						<Card>
							<CardContent className="py-10 text-center text-sm text-muted-foreground">
								No online reservations yet.
							</CardContent>
						</Card>
					) : (
						data.reservations.map((r) => (
							<Card key={r.id}>
								<CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
									<div className="space-y-1 text-sm">
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-mono font-semibold">
												{r.reference}
											</span>
											<Badge
												variant={
													r.status === "active"
														? "default"
														: r.status === "converted"
															? "secondary"
															: "outline"
												}
											>
												{r.status}
											</Badge>
											<span className="font-semibold">
												{money(r.amountCents / 100)}
											</span>
										</div>
										<p className="font-medium">
											{r.vehicle.title} ({r.vehicle.stock})
										</p>
										<p className="text-xs text-muted-foreground">
											{r.customerName} · {r.customerEmail} · {r.customerPhone}
										</p>
										{r.holdExpiresAt && r.status === "active" && (
											<p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
												<Clock className="size-3.5" />
												Hold expires{" "}
												{new Date(r.holdExpiresAt).toLocaleString()}
											</p>
										)}
									</div>

									{r.status === "active" && (
										<div className="flex flex-wrap gap-2">
											{canManage && (
												<>
													<Button
														size="sm"
														variant="outline"
														disabled={busyId === r.id}
														onClick={() => void handleExtend(r.id)}
													>
														+24h hold
													</Button>
													<Button
														size="sm"
														disabled={busyId === r.id}
														onClick={() => void handleConvert(r.id)}
													>
														<CheckCircle2 className="mr-1 size-3.5" />
														Mark sold
													</Button>
												</>
											)}
											{canRefund && (
												<Button
													size="sm"
													variant="destructive"
													disabled={busyId === r.id}
													onClick={() => {
														if (profile?.twoFactorEnabled) {
															setRefundPending({
																id: r.id,
																reference: r.reference,
															});
														} else {
															void executeRefund(r.id);
														}
													}}
												>
													<RotateCcw className="mr-1 size-3.5" />
													Refund & release
												</Button>
											)}
										</div>
									)}
								</CardContent>
							</Card>
						))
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
