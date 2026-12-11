import { createFileRoute } from "@tanstack/react-router";
import {
	CheckCircle2,
	ExternalLink,
	Landmark,
	Loader2,
	Plus,
	ShieldCheck,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { IntegrationCardsSkeleton } from "#/components/admin/admin-skeletons";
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
import { Checkbox } from "#/components/ui/checkbox";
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
import { useAdminAuth } from "#/lib/admin/auth-context";
import {
	fetchCachedAdminData,
	getCachedAdminData,
	invalidateAdminCache,
} from "#/lib/admin/query-cache";
import {
	ADAPTER_LABELS,
	type ComplianceCheckKey,
	FINANCING_ADAPTER_TYPES,
	FINANCING_CATEGORIES,
	FINANCING_CATEGORY_LABELS,
	type FinancingAdapterType,
	type FinancingCategory,
	FS_04_CHECKLIST,
} from "#/lib/financing-providers";
import {
	adminListFinancingProvidersFn,
	adminSaveFinancingProviderFn,
	adminSubmitComplianceSignoffFn,
	adminToggleFinancingProviderFn,
} from "#/server/financing.functions";

export const Route = createFileRoute("/admin/integrations/financing")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Financing Integrations — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminFinancingIntegrationsPage,
});

function AdminFinancingIntegrationsPage() {
	const { profile } = useAdminAuth();
	const [providers, setProviders] = useState<Awaited<
		ReturnType<typeof adminListFinancingProvidersFn>
	> | null>(() => getCachedAdminData("admin:financing"));
	const [addOpen, setAddOpen] = useState(false);
	const [saving, setSaving] = useState(false);

	// New/edit provider form
	const [displayName, setDisplayName] = useState("");
	const [adapterType, setAdapterType] =
		useState<FinancingAdapterType>("hosted_redirect");
	const [category, setCategory] =
		useState<FinancingCategory>("full_application");
	const [launchUrl, setLaunchUrl] = useState("");
	const [dealerCode, setDealerCode] = useState("");
	const [headline, setHeadline] = useState("");
	const [description, setDescription] = useState("");
	const [ctaLabel, setCtaLabel] = useState("Apply for Financing");
	const [disclosureText, setDisclosureText] = useState("");

	// FS-04 compliance modal
	const [signoffTarget, setSignoffTarget] = useState<{
		id: string;
		name: string;
	} | null>(null);
	const [checks, setChecks] = useState<Record<ComplianceCheckKey, boolean>>({
		contractSigned: false,
		securityPostureConfirmed: false,
		privacyPolicyUpdated: false,
		disclosuresCounselApproved: false,
		ftcSafeguardsReviewed: false,
		sandboxE2eTested: false,
	});
	const [signoffNotes, setSignoffNotes] = useState("");
	const [stepUpOpen, setStepUpOpen] = useState(false);

	const load = useCallback(async (force = false) => {
		try {
			const res = await fetchCachedAdminData(
				"admin:financing",
				() => adminListFinancingProvidersFn(),
				{ force },
			);
			setProviders(res);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not load lenders",
			);
		}
	}, []);

	useEffect(() => {
		void load(false);
	}, [load]);

	const handleAdd = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			await adminSaveFinancingProviderFn({
				data: {
					displayName,
					slug: "",
					adapterType,
					category,
					priority: 100,
					headline,
					description,
					ctaLabel,
					disclosureText,
					launchUrl,
					dealerCode,
					allowedIframeOrigin: "",
					sandboxMode: true,
					eligibility: {},
				},
			});
			toast.success("Financing provider saved (disabled until FS-04 sign-off)");
			setAddOpen(false);
			setDisplayName("");
			setLaunchUrl("");
			setDealerCode("");
			invalidateAdminCache("admin:financing");
			await load(true);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save provider",
			);
		} finally {
			setSaving(false);
		}
	};

	const allChecked = FS_04_CHECKLIST.every((item) => checks[item.key]);

	const executeSignoff = async (stepUpToken?: string) => {
		if (!signoffTarget) return;
		setSaving(true);
		try {
			await adminSubmitComplianceSignoffFn({
				data: {
					providerId: signoffTarget.id,
					contractSigned: true,
					securityPostureConfirmed: true,
					privacyPolicyUpdated: true,
					disclosuresCounselApproved: true,
					ftcSafeguardsReviewed: true,
					sandboxE2eTested: true,
					notes: signoffNotes,
					enableImmediately: true,
					stepUpToken,
				},
			});
			toast.success(`${signoffTarget.name} signed off and enabled live`);
			setSignoffTarget(null);
			invalidateAdminCache("admin:financing");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Sign-off failed");
		} finally {
			setSaving(false);
		}
	};

	const handleToggle = async (
		p: NonNullable<typeof providers>[number],
		next: boolean,
	) => {
		if (next && !p.compliant) {
			setChecks({
				contractSigned: false,
				securityPostureConfirmed: false,
				privacyPolicyUpdated: false,
				disclosuresCounselApproved: false,
				ftcSafeguardsReviewed: false,
				sandboxE2eTested: false,
			});
			setSignoffNotes("");
			setSignoffTarget({ id: p.id, name: p.displayName });
			return;
		}
		try {
			await adminToggleFinancingProviderFn({
				data: { providerId: p.id, enabled: next },
			});
			toast.success(`${p.displayName} ${next ? "enabled" : "disabled"}`);
			invalidateAdminCache("admin:financing");
			await load(true);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not toggle");
		}
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-semibold tracking-tight">
						Financing Providers
					</h1>
					<p className="mt-1 text-sm text-muted-foreground">
						Plug in lenders (RouteOne, Dealertrack, 700Credit, CUDL, credit
						unions) with zero SSN storage on Auto Royal. Every lender requires
						the 6-point PRD FS-04 sign-off before going live.
					</p>
				</div>
				<Button onClick={() => setAddOpen(true)}>
					<Plus className="mr-1.5 size-4" />
					Add lender
				</Button>
			</div>

			{!providers ? (
				<IntegrationCardsSkeleton />
			) : providers.length === 0 ? (
				<Card>
					<CardContent className="py-10 text-center text-sm text-muted-foreground">
						No financing providers added yet. While none are active, the website
						shows the non-sensitive Financing Enquiry form (PRD FIN-06).
					</CardContent>
				</Card>
			) : (
				<div className="grid gap-4 md:grid-cols-2">
					{providers.map((p) => (
						<Card key={p.id}>
							<CardHeader className="pb-3">
								<div className="flex items-start justify-between gap-3">
									<div>
										<CardTitle className="flex items-center gap-2 text-base">
											<Landmark className="size-4 text-muted-foreground" />
											{p.displayName}
										</CardTitle>
										<CardDescription className="mt-1">
											{ADAPTER_LABELS[p.adapterType]} ·{" "}
											{FINANCING_CATEGORY_LABELS[p.category]}
										</CardDescription>
									</div>
									<Switch
										checked={p.enabled}
										onCheckedChange={(v) => void handleToggle(p, v)}
									/>
								</div>
							</CardHeader>
							<CardContent className="space-y-2.5 text-xs text-muted-foreground">
								<div className="flex flex-wrap gap-1.5">
									{p.compliant ? (
										<Badge
											variant="secondary"
											className="gap-1 text-emerald-700 dark:text-emerald-400"
										>
											<CheckCircle2 className="size-3" /> FS-04 signed off
										</Badge>
									) : (
										<Badge variant="outline">Pending FS-04 compliance</Badge>
									)}
									<Badge variant="outline">{p.handoffCount} handoffs</Badge>
								</div>
								{p.config.launchUrl && (
									<p className="flex items-center gap-1 truncate font-mono">
										<ExternalLink className="size-3 shrink-0" />
										<span className="truncate">{p.config.launchUrl}</span>
									</p>
								)}
								{p.signoff && (
									<p>
										Approved by {p.signoff.approvedByEmail} on{" "}
										{new Date(p.signoff.approvedAt).toLocaleDateString()}
									</p>
								)}
							</CardContent>
						</Card>
					))}
				</div>
			)}

			{/* Add Provider Dialog */}
			<Dialog open={addOpen} onOpenChange={setAddOpen}>
				<DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
					<form onSubmit={handleAdd} className="space-y-4">
						<DialogHeader>
							<DialogTitle>Add financing provider</DialogTitle>
							<DialogDescription>
								Providers start disabled. Complete the FS-04 compliance
								checklist when ready to go live.
							</DialogDescription>
						</DialogHeader>
						<div className="space-y-3">
							<div className="space-y-1.5">
								<Label htmlFor="fp-name">Lender / platform name *</Label>
								<Input
									id="fp-name"
									required
									placeholder="e.g. BECU Auto Loans or RouteOne"
									value={displayName}
									onChange={(e) => setDisplayName(e.target.value)}
								/>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="fp-adapter">Adapter</Label>
									<Select
										value={adapterType}
										onValueChange={(v) =>
											setAdapterType(v as FinancingAdapterType)
										}
									>
										<SelectTrigger id="fp-adapter">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{FINANCING_ADAPTER_TYPES.map((a) => (
												<SelectItem key={a} value={a}>
													{ADAPTER_LABELS[a]}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="fp-cat">Category</Label>
									<Select
										value={category}
										onValueChange={(v) => setCategory(v as FinancingCategory)}
									>
										<SelectTrigger id="fp-cat">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											{FINANCING_CATEGORIES.map((c) => (
												<SelectItem key={c} value={c}>
													{FINANCING_CATEGORY_LABELS[c]}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="fp-url">Secure portal URL *</Label>
								<Input
									id="fp-url"
									type="url"
									required
									placeholder="https://..."
									value={launchUrl}
									onChange={(e) => setLaunchUrl(e.target.value)}
								/>
							</div>
							<div className="grid gap-3 sm:grid-cols-2">
								<div className="space-y-1.5">
									<Label htmlFor="fp-code">Dealer code (optional)</Label>
									<Input
										id="fp-code"
										value={dealerCode}
										onChange={(e) => setDealerCode(e.target.value)}
									/>
								</div>
								<div className="space-y-1.5">
									<Label htmlFor="fp-cta">Button label</Label>
									<Input
										id="fp-cta"
										value={ctaLabel}
										onChange={(e) => setCtaLabel(e.target.value)}
									/>
								</div>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="fp-head">Headline</Label>
								<Input
									id="fp-head"
									placeholder="Fast online credit application"
									value={headline}
									onChange={(e) => setHeadline(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="fp-desc">Short description</Label>
								<Textarea
									id="fp-desc"
									rows={2}
									value={description}
									onChange={(e) => setDescription(e.target.value)}
								/>
							</div>
							<div className="space-y-1.5">
								<Label htmlFor="fp-disc">Lender disclosure note</Label>
								<Textarea
									id="fp-disc"
									rows={2}
									value={disclosureText}
									onChange={(e) => setDisclosureText(e.target.value)}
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
								Save lender
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* PRD FS-04 Compliance Sign-off Dialog */}
			<Dialog
				open={Boolean(signoffTarget)}
				onOpenChange={(o) => !o && setSignoffTarget(null)}
			>
				<DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<ShieldCheck className="size-5 text-brand" />
							Go-Live Compliance Sign-Off (PRD FS-04)
						</DialogTitle>
						<DialogDescription>
							Confirm all 6 requirements before enabling{" "}
							<strong>{signoffTarget?.name}</strong> on the public website. Your
							attestation is permanently logged.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2">
						{FS_04_CHECKLIST.map((item) => (
							<div
								key={item.key}
								className="flex items-start gap-2.5 rounded-lg border p-3"
							>
								<Checkbox
									id={`fs04-${item.key}`}
									checked={checks[item.key]}
									onCheckedChange={(c) =>
										setChecks((prev) => ({ ...prev, [item.key]: Boolean(c) }))
									}
								/>
								<Label
									htmlFor={`fs04-${item.key}`}
									className="space-y-0.5 font-normal leading-snug"
								>
									<span className="block text-sm font-medium">
										{item.label}
									</span>
									<span className="block text-xs text-muted-foreground">
										{item.detail}
									</span>
								</Label>
							</div>
						))}
						<div className="space-y-1.5">
							<Label htmlFor="fs04-notes">Compliance notes (optional)</Label>
							<Textarea
								id="fs04-notes"
								rows={2}
								placeholder="Counsel review date, sandbox test ref..."
								value={signoffNotes}
								onChange={(e) => setSignoffNotes(e.target.value)}
							/>
						</div>
					</div>
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							onClick={() => setSignoffTarget(null)}
						>
							Cancel
						</Button>
						<Button
							disabled={!allChecked || saving}
							onClick={() => {
								if (profile?.twoFactorEnabled) {
									setStepUpOpen(true);
								} else {
									void executeSignoff();
								}
							}}
						>
							{saving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
							Sign off & enable live
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<StepUpMfaDialog
				open={stepUpOpen}
				onOpenChange={setStepUpOpen}
				title="Confirm Financing Go-Live"
				description="Enter your 6-digit verification code to record FS-04 compliance sign-off and enable this lender."
				onVerified={(token) => {
					setStepUpOpen(false);
					void executeSignoff(token);
				}}
			/>
		</div>
	);
}
