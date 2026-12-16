import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { Check, ChevronRight, Save } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DetailsStep } from "#/components/admin/vehicle-form/details-step";
import { MediaStep } from "#/components/admin/vehicle-form/media-step";
import { PricingStep } from "#/components/admin/vehicle-form/pricing-step";
import { VinStep } from "#/components/admin/vehicle-form/vin-step";
import { Button } from "#/components/ui/button";
import { useAdminInventory } from "#/lib/admin/store";
import type { DecodedVehicleSpecs, VehicleDraftInput } from "#/types/admin";

export const Route = createFileRoute("/admin/inventory/new")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Add Vehicle — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AddVehiclePage,
});

const DRAFT_STORAGE_KEY = "auto_royal_admin_new_vehicle_draft_v1";

const STEPS = [
	{ id: 0, label: "VIN" },
	{ id: 1, label: "Details" },
	{ id: 2, label: "Media" },
	{ id: 3, label: "Price & Publish" },
] as const;

function createEmptyDraft(nextStock: string): VehicleDraftInput {
	return {
		vin: "",
		classicVinOverride: false,
		stock: nextStock,
		year: new Date().getFullYear() - 2,
		make: "",
		model: "",
		trim: "",
		price: 0,
		previousPrice: null,
		callForPrice: false,
		showPaymentEstimate: true,
		mileage: 0,
		body: "SUV",
		category: "suv",
		drivetrain: "AWD",
		transmission: "Automatic",
		gearbox: "Automatic",
		fuel: "Gasoline",
		engine: "",
		economy: "",
		exteriorColor: "",
		interiorColor: "",
		titleStatus: "Clean",
		status: "available",
		featuredOrder: null,
		published: true,
		highlights: [],
		description: "",
		disclosures: [],
		customDisclosure: "",
		historyReportUrl: "",
		warrantyType: "as_is",
		warrantyDetails: "",
		buyersGuideUrl: "",
		promoLabel: "",
		promoConditions: "",
		promoExpiresAt: null,
		promoType: "amount",
		promoAmount: null,
		promoStartsAt: null,
		promoFeatured: false,
		features: {},
		media: [],
		acquisitionCost: null,
		acquisitionSource: "",
		internalNotes: "",
		decodedFields: [],
	};
}

function AddVehiclePage() {
	const navigate = useNavigate();
	const { nextStockNumber, createVehicle } = useAdminInventory();

	const [step, setStep] = useState(0);
	const [draft, setDraft] = useState<VehicleDraftInput>(() =>
		createEmptyDraft(nextStockNumber),
	);
	const [lastSavedText, setLastSavedText] = useState<string | null>(null);
	const [draftHydrated, setDraftHydrated] = useState(false);

	// Restore unsaved wizard draft on client
	useEffect(() => {
		try {
			const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as VehicleDraftInput;
				if (parsed && typeof parsed === "object") {
					setDraft((prev) => ({
						...prev,
						...parsed,
						stock: parsed.stock || nextStockNumber,
					}));
					setLastSavedText("Draft restored");
				}
			}
		} catch {
			// Ignore malformed draft
		}
		setDraftHydrated(true);
	}, [nextStockNumber]);

	// Auto-save wizard progress to localStorage
	useEffect(() => {
		if (!draftHydrated) return;
		const timer = window.setTimeout(() => {
			try {
				window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
				setLastSavedText(
					`Auto-saved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
				);
			} catch {
				// Ignore storage quota issues for huge blobs (blobs live in IndexedDB)
			}
		}, 400);
		return () => window.clearTimeout(timer);
	}, [draft, draftHydrated]);

	const patchDraft = useCallback((patch: Partial<VehicleDraftInput>) => {
		setDraft((prev) => ({ ...prev, ...patch }));
	}, []);

	const handleDecoded = useCallback((specs: DecodedVehicleSpecs) => {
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
		setDraft((prev) => ({ ...prev, ...patch }));
	}, []);

	const clearLocalDraft = () => {
		try {
			window.localStorage.removeItem(DRAFT_STORAGE_KEY);
		} catch {
			// ignore
		}
	};

	const [saving, setSaving] = useState(false);

	const handleSaveAsDraft = async () => {
		if (saving) return;
		setSaving(true);
		try {
			const created = await createVehicle({
				...draft,
				make: draft.make.trim() || "Draft",
				model: draft.model.trim() || "Vehicle",
				published: false,
			});
			clearLocalDraft();
			toast.success(`Saved draft (${created.stock})`);
			navigate({ to: "/admin/inventory" });
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save draft");
		} finally {
			setSaving(false);
		}
	};

	const handlePublish = async () => {
		if (saving) return;
		if (!draft.make.trim() || !draft.model.trim()) {
			toast.error("Enter Make and Model before publishing");
			setStep(1);
			return;
		}
		if (!draft.callForPrice && draft.price <= 0) {
			toast.error("Enter a selling price or enable 'Call for Price'");
			setStep(3);
			return;
		}
		setSaving(true);
		try {
			const created = await createVehicle({
				...draft,
				published: true,
			});
			clearLocalDraft();
			toast.success(`Published ${created.fullTitle} (${created.stock})`);
			navigate({ to: "/admin/inventory" });
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not publish vehicle",
			);
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-5 pb-20">
			{/* Top header & auto-save indicator */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2.5">
					<div>
						<h2 className="text-base font-semibold tracking-tight">
							{draft.make && draft.model
								? `${draft.year} ${draft.make} ${draft.model} ${draft.trim}`.trim()
								: "New vehicle"}
						</h2>
						<p className="text-sm text-muted-foreground tabular-nums">
							Stock {draft.stock}
							{lastSavedText ? ` · ${lastSavedText}` : ""}
						</p>
					</div>
				</div>

				<div className="flex items-center gap-2">
					<Button
						type="button"
						variant="ghost"
						size="admin-sm"
						className="text-muted-foreground"
						onClick={() => {
							clearLocalDraft();
							setDraft(createEmptyDraft(nextStockNumber));
							setStep(0);
							setLastSavedText(null);
							toast.info("Cleared draft form");
						}}
					>
						Reset form
					</Button>
					<Button
						type="button"
						variant="outline"
						size="admin-sm"
						onClick={handleSaveAsDraft}
					>
						<Save className="size-3.5" />
						Save draft
					</Button>
				</div>
			</div>

			{/* Step indicator bar */}
			<nav aria-label="Add vehicle steps" className="grid grid-cols-4 gap-2">
				{STEPS.map((s) => {
					const active = step === s.id;
					const done = step > s.id;
					return (
						<button
							key={s.id}
							type="button"
							onClick={() => setStep(s.id)}
							className={cn(
								"flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors",
								active
									? "border-primary bg-card text-foreground"
									: done
										? "border-border bg-muted/40 text-foreground"
										: "border-border bg-card/50 text-muted-foreground hover:text-foreground",
							)}
						>
							<span
								className={cn(
									"grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums",
									active
										? "bg-primary text-primary-foreground"
										: done
											? "bg-success/15 text-success"
											: "bg-muted text-muted-foreground",
								)}
							>
								{done ? <Check className="size-3" /> : s.id + 1}
							</span>
							<span className="truncate text-xs font-medium">{s.label}</span>
						</button>
					);
				})}
			</nav>

			{/* Active step content */}
			<div>
				{step === 0 && (
					<VinStep
						draft={draft}
						onChange={patchDraft}
						onDecoded={handleDecoded}
						onSkipManual={() => setStep(1)}
					/>
				)}
				{step === 1 && <DetailsStep draft={draft} onChange={patchDraft} />}
				{step === 2 && <MediaStep draft={draft} onChange={patchDraft} />}
				{step === 3 && <PricingStep draft={draft} onChange={patchDraft} />}
			</div>

			{/* Sticky bottom step action bar */}
			<div className="sticky bottom-16 z-20 flex items-center justify-between gap-2 rounded-lg border bg-card/95 p-3 shadow-sm backdrop-blur-md lg:bottom-4">
				<Button
					type="button"
					variant="outline"
					size="admin"
					disabled={step === 0}
					onClick={() => {
						setStep((s) => Math.max(0, s - 1));
						window.scrollTo({ top: 0, behavior: "smooth" });
					}}
				>
					Back
				</Button>

				<div className="flex items-center gap-2">
					{step < STEPS.length - 1 ? (
						<Button
							type="button"
							size="admin"
							onClick={() => {
								setStep((s) => Math.min(STEPS.length - 1, s + 1));
								window.scrollTo({ top: 0, behavior: "smooth" });
							}}
						>
							Continue to {STEPS[step + 1].label}
							<ChevronRight className="size-4" />
						</Button>
					) : (
						<>
							<Button
								type="button"
								variant="outline"
								size="admin"
								onClick={handleSaveAsDraft}
							>
								Save as draft
							</Button>
							<Button type="button" size="admin" onClick={handlePublish}>
								Publish vehicle
							</Button>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
