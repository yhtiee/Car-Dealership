import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
	Archive,
	ChevronLeft,
	ChevronRight,
	History,
	Inbox,
	Save,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { VehicleEditorSkeleton } from "#/components/admin/admin-skeletons";
import { AdminStatusPill } from "#/components/admin/status-control";
import { DetailsStep } from "#/components/admin/vehicle-form/details-step";
import { MediaStep } from "#/components/admin/vehicle-form/media-step";
import { PricingStep } from "#/components/admin/vehicle-form/pricing-step";
import { VinStep } from "#/components/admin/vehicle-form/vin-step";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { useAdminInventory } from "#/lib/admin/store";
import { money } from "#/lib/format";
import { countLeadsForVehicleFn } from "#/server/admin-leads.functions";
import type {
	AdminVehicle,
	DecodedVehicleSpecs,
	VehicleDraftInput,
} from "#/types/admin";

export const Route = createFileRoute("/admin/inventory/$id")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Edit Vehicle — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: EditVehiclePage,
});

function toDraft(v: AdminVehicle): VehicleDraftInput {
	return {
		vin: v.vin,
		classicVinOverride: v.classicVinOverride,
		stock: v.stock,
		year: v.year,
		make: v.make,
		model: v.model,
		trim: v.trim,
		price: v.price,
		previousPrice: v.previousPrice,
		callForPrice: v.callForPrice,
		showPaymentEstimate: v.showPaymentEstimate,
		mileage: v.mileage,
		body: v.body,
		category: v.category,
		drivetrain: v.drivetrain,
		transmission: v.transmission,
		gearbox: v.gearbox,
		fuel: v.fuel,
		engine: v.engine,
		economy: v.economy,
		exteriorColor: v.exteriorColor,
		interiorColor: v.interiorColor,
		titleStatus: v.titleStatus,
		status: v.status,
		featuredOrder: v.featuredOrder,
		published: v.published,
		highlights: [...v.highlights],
		description: v.description,
		disclosures: [...v.disclosures],
		customDisclosure: v.customDisclosure,
		historyReportUrl: v.historyReportUrl ?? "",
		warrantyType: v.warrantyType ?? "as_is",
		warrantyDetails: v.warrantyDetails ?? "",
		buyersGuideUrl: v.buyersGuideUrl ?? "",
		promoLabel: v.promoLabel ?? "",
		promoConditions: v.promoConditions ?? "",
		promoExpiresAt: v.promoExpiresAt ?? null,
		promoType: v.promoType ?? "other",
		promoAmount: v.promoAmount ?? null,
		promoStartsAt: v.promoStartsAt ?? null,
		promoFeatured: v.promoFeatured ?? false,
		features: structuredClone(v.features),
		media: [...v.media],
		acquisitionCost: v.acquisitionCost,
		acquisitionSource: v.acquisitionSource,
		internalNotes: v.internalNotes,
		decodedFields: v.decodedFields ? [...v.decodedFields] : [],
	};
}

function EditVehiclePage() {
	const { id } = Route.useParams();
	const navigate = useNavigate();
	const {
		hydrated,
		getById,
		updateVehicle,
		archiveVehicles,
		restoreVehicles,
		auditLog,
	} = useAdminInventory();

	const numericId = Number(id);
	const vehicle = getById(numericId);

	const [draft, setDraft] = useState<VehicleDraftInput | null>(() =>
		vehicle ? toDraft(vehicle) : null,
	);
	const [dirty, setDirty] = useState(false);
	const [activeTab, setActiveTab] = useState<
		"details" | "media" | "pricing" | "history"
	>("details");

	const editTabs = [
		{ id: "details" as const, label: "Details & VIN" },
		{ id: "media" as const, label: "Media" },
		{ id: "pricing" as const, label: "Pricing & Status" },
		{ id: "history" as const, label: "History" },
	];
	const activeTabIdx = editTabs.findIndex((t) => t.id === activeTab);
	const prevTab = activeTabIdx > 0 ? editTabs[activeTabIdx - 1] : null;
	const nextTab =
		activeTabIdx < editTabs.length - 1 ? editTabs[activeTabIdx + 1] : null;

	const goToTab = (next: "details" | "media" | "pricing" | "history") => {
		setActiveTab(next);
		window.scrollTo({ top: 0, behavior: "smooth" });
	};

	useEffect(() => {
		if (vehicle && !dirty) {
			setDraft(toDraft(vehicle));
		}
	}, [vehicle, dirty]);

	const vehicleLogs = useMemo(
		() => auditLog.filter((e) => e.vehicleId === numericId),
		[auditLog, numericId],
	);

	if (!hydrated) {
		return <VehicleEditorSkeleton />;
	}

	if (!vehicle || !draft) {
		return (
			<div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
				<p className="text-sm font-medium">Vehicle record not found</p>
				<p className="mt-1 text-xs text-muted-foreground">
					It may have been permanently deleted.
				</p>
				<Button asChild variant="outline" size="admin" className="mt-4">
					<Link to="/admin/inventory">Back to inventory</Link>
				</Button>
			</div>
		);
	}

	const patchDraft = (patch: Partial<VehicleDraftInput>) => {
		setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
		setDirty(true);
	};

	const handleDecoded = (specs: DecodedVehicleSpecs) => {
		const filledKeys: string[] = [];
		const patch: Partial<VehicleDraftInput> = { vin: specs.vin };
		if (specs.year) {
			patch.year = specs.year;
			filledKeys.push("year");
		}
		if (specs.make) {
			patch.make = specs.make;
			filledKeys.push("make");
		}
		if (specs.model) {
			patch.model = specs.model;
			filledKeys.push("model");
		}
		if (specs.trim) {
			patch.trim = specs.trim;
			filledKeys.push("trim");
		}
		if (specs.body) {
			patch.body = specs.body;
			filledKeys.push("body");
		}
		if (specs.category) {
			patch.category = specs.category;
			filledKeys.push("category");
		}
		if (specs.drivetrain) {
			patch.drivetrain = specs.drivetrain;
			filledKeys.push("drivetrain");
		}
		if (specs.transmission) {
			patch.transmission = specs.transmission;
			filledKeys.push("transmission");
		}
		if (specs.gearbox) {
			patch.gearbox = specs.gearbox;
			filledKeys.push("gearbox");
		}
		if (specs.fuel) {
			patch.fuel = specs.fuel;
			filledKeys.push("fuel");
		}
		if (specs.engine) {
			patch.engine = specs.engine;
			filledKeys.push("engine");
		}
		if (specs.economy) {
			patch.economy = specs.economy;
			filledKeys.push("economy");
		}
		if (specs.decoderRaw) {
			patch.decoderRaw = specs.decoderRaw;
		}
		patch.decodedFields = filledKeys;
		patchDraft(patch);
	};

	const handleSave = async (publishOverride?: boolean) => {
		if (!draft.make.trim() || !draft.model.trim()) {
			toast.error("Make and Model are required");
			return;
		}
		const payload: VehicleDraftInput = {
			...draft,
			published:
				publishOverride !== undefined ? publishOverride : draft.published,
		};
		try {
			await updateVehicle(vehicle.id, payload);
			setDirty(false);
			toast.success(
				publishOverride === true
					? "Vehicle published"
					: publishOverride === false
						? "Unpublished to drafts"
						: "Changes saved to Supabase",
			);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not save changes",
			);
		}
	};

	return (
		<div className="space-y-5 pb-20">
			{/* Top bar */}
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex items-start gap-2.5">
					<div>
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-lg font-semibold tracking-tight">
								{vehicle.fullTitle}
							</h2>
							<AdminStatusPill
								status={draft.status}
								published={draft.published}
							/>
							{vehicle.archived && (
								<span className="rounded-md border px-2 py-0.5 text-xs text-muted-foreground">
									Archived
								</span>
							)}
						</div>
						<p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
							{vehicle.stock} · VIN {vehicle.vin || "Unassigned"}
						</p>
						<VehicleLeadCount vehicleId={vehicle.id} stock={vehicle.stock} />
					</div>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{!draft.published ? (
						<Button type="button" size="admin" onClick={() => handleSave(true)}>
							Publish listing
						</Button>
					) : (
						<Button
							type="button"
							variant="outline"
							size="admin-sm"
							onClick={() => handleSave(false)}
						>
							Unpublish
						</Button>
					)}

					{vehicle.archived ? (
						<Button
							type="button"
							variant="outline"
							size="admin-sm"
							onClick={() => {
								restoreVehicles([vehicle.id]);
								toast.success("Restored from archive");
							}}
						>
							Restore
						</Button>
					) : (
						<Button
							type="button"
							variant="outline"
							size="admin-sm"
							onClick={() => {
								archiveVehicles([vehicle.id]);
								toast.success("Vehicle archived");
								navigate({ to: "/admin/inventory" });
							}}
						>
							<Archive className="size-3.5" />
							Archive
						</Button>
					)}

					<Button
						type="button"
						size="admin"
						disabled={!dirty}
						onClick={() => handleSave()}
					>
						<Save className="size-4" />
						Save changes
					</Button>
				</div>
			</div>

			{/* Tabbed sections with sticky tab strip */}
			<Tabs
				value={activeTab}
				onValueChange={(v) =>
					goToTab(v as "details" | "media" | "pricing" | "history")
				}
				className="space-y-4"
			>
				<div className="sticky top-15 z-20 -mx-4 border-b bg-background/95 px-4 py-2.5 backdrop-blur-sm lg:-mx-6 lg:px-6">
					<TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
						<TabsTrigger value="details">Details & VIN</TabsTrigger>
						<TabsTrigger value="media">
							Media ({draft.media.length})
						</TabsTrigger>
						<TabsTrigger value="pricing">Pricing & Status</TabsTrigger>
						<TabsTrigger value="history">
							History ({vehicle.priceHistory.length})
						</TabsTrigger>
					</TabsList>
				</div>

				<TabsContent value="details" className="space-y-5">
					<VinStep
						draft={draft}
						excludeVehicleId={vehicle.id}
						onChange={patchDraft}
						onDecoded={handleDecoded}
					/>
					<DetailsStep draft={draft} onChange={patchDraft} />
				</TabsContent>

				<TabsContent value="media">
					<MediaStep draft={draft} onChange={patchDraft} />
				</TabsContent>

				<TabsContent value="pricing">
					<PricingStep draft={draft} onChange={patchDraft} />
				</TabsContent>

				<TabsContent value="history" className="space-y-5">
					<Card className="gap-0 py-0 shadow-none">
						<CardHeader className="border-b px-5 py-4">
							<CardTitle className="flex items-center gap-2 text-base">
								<History className="size-4 text-muted-foreground" />
								Price history
							</CardTitle>
							<CardDescription>
								Automatic record of every price change on this vehicle.
							</CardDescription>
						</CardHeader>
						<CardContent className="p-0">
							<Table>
								<TableHeader>
									<TableRow className="bg-muted/30">
										<TableHead className="pl-5">Date</TableHead>
										<TableHead>Previous</TableHead>
										<TableHead>New price</TableHead>
										<TableHead>Change</TableHead>
										<TableHead className="pr-5">Updated by</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{vehicle.priceHistory.map((entry) => {
										const diff =
											entry.previousPrice !== null
												? entry.newPrice - entry.previousPrice
												: null;
										return (
											<TableRow key={entry.id}>
												<TableCell className="pl-5 text-sm tabular-nums text-text-2">
													{new Date(entry.date).toLocaleDateString()}
												</TableCell>
												<TableCell className="text-sm tabular-nums text-text-2">
													{entry.previousPrice !== null
														? money(entry.previousPrice)
														: "—"}
												</TableCell>
												<TableCell className="text-sm font-semibold tabular-nums">
													{money(entry.newPrice)}
												</TableCell>
												<TableCell className="text-sm tabular-nums">
													{diff === null ? (
														<span className="text-muted-foreground">
															Initial
														</span>
													) : diff < 0 ? (
														<span className="text-success">{money(diff)}</span>
													) : (
														<span className="text-warning">+{money(diff)}</span>
													)}
												</TableCell>
												<TableCell className="pr-5 text-sm text-text-2">
													{entry.changedBy}
													{entry.note ? ` · ${entry.note}` : ""}
												</TableCell>
											</TableRow>
										);
									})}
								</TableBody>
							</Table>
						</CardContent>
					</Card>

					{vehicleLogs.length > 0 && (
						<Card className="gap-0 py-0 shadow-none">
							<CardHeader className="border-b px-5 py-4">
								<CardTitle className="text-base">Recent activity</CardTitle>
							</CardHeader>
							<CardContent className="divide-y px-5 py-0">
								{vehicleLogs.slice(0, 12).map((log) => (
									<div
										key={log.id}
										className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
									>
										<span className="text-foreground">{log.summary}</span>
										<span className="text-xs tabular-nums text-muted-foreground">
											{log.actor} · {new Date(log.timestamp).toLocaleString()}
										</span>
									</div>
								))}
							</CardContent>
						</Card>
					)}
				</TabsContent>
			</Tabs>

			{/* Sticky bottom section navigation & save bar */}
			<div
				className={`sticky bottom-16 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card/95 px-3.5 py-2.5 shadow-sm backdrop-blur-md lg:bottom-4 ${dirty ? "border-primary/45" : ""}`}
			>
				<div className="flex items-center gap-2">
					{prevTab ? (
						<Button
							type="button"
							variant="outline"
							size="admin-sm"
							onClick={() => goToTab(prevTab.id)}
						>
							<ChevronLeft className="size-4" />
							<span className="hidden sm:inline">{prevTab.label}</span>
							<span className="sm:hidden">Prev</span>
						</Button>
					) : (
						<span className="hidden text-xs text-muted-foreground sm:inline">
							Section 1 of {editTabs.length}
						</span>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{dirty && (
						<>
							<span className="hidden text-xs font-medium text-brand md:inline">
								Unsaved changes
							</span>
							<Button
								type="button"
								variant="ghost"
								size="admin-sm"
								onClick={() => {
									setDraft(toDraft(vehicle));
									setDirty(false);
								}}
							>
								Discard
							</Button>
							<Button
								type="button"
								size="admin-sm"
								onClick={() => handleSave()}
							>
								<Save className="size-3.5" />
								Save changes
							</Button>
						</>
					)}

					{nextTab && (
						<Button
							type="button"
							variant={dirty ? "outline" : "default"}
							size="admin-sm"
							onClick={() => goToTab(nextTab.id)}
						>
							<span>Next: {nextTab.label}</span>
							<ChevronRight className="size-4" />
						</Button>
					)}
				</div>
			</div>
		</div>
	);
}

/** "3 leads on this vehicle (1 open)", linking to the filtered Leads page (PRD LD-06). */
function VehicleLeadCount({
	vehicleId,
	stock,
}: {
	vehicleId: number;
	stock: string;
}) {
	const [counts, setCounts] = useState<{ total: number; open: number } | null>(
		null,
	);
	useEffect(() => {
		let cancelled = false;
		countLeadsForVehicleFn({ data: { vehicleId } })
			.then((c) => {
				if (!cancelled) setCounts(c);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [vehicleId]);
	if (!counts || counts.total === 0) return null;
	return (
		<Link
			to="/admin/crm/leads"
			search={{ vehicle: stock }}
			className="mt-1 inline-flex items-center gap-1.5 text-sm text-brand underline-offset-4 hover:underline"
		>
			<Inbox className="size-3.5" />
			{counts.total} {counts.total === 1 ? "lead" : "leads"} on this vehicle
			{counts.open > 0 && ` (${counts.open} open)`}
		</Link>
	);
}
