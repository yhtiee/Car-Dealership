import { Link } from "@tanstack/react-router";
import {
	AlertTriangle,
	CheckCircle2,
	Loader2,
	ScanBarcode,
	Search,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { VinScannerDialog } from "#/components/admin/vin-scanner-dialog";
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
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import { useAdminInventory } from "#/lib/admin/store";
import { decodeVin, SAMPLE_SCAN_VINS } from "#/lib/admin/vin-decoder";
import { isVinFormat, normaliseVin, vinCheckDigitValid } from "#/lib/vin";
import type { DecodedVehicleSpecs, VehicleDraftInput } from "#/types/admin";

export function VinStep({
	draft,
	excludeVehicleId,
	onChange,
	onDecoded,
	onSkipManual,
}: {
	draft: VehicleDraftInput;
	excludeVehicleId?: number;
	onChange: (patch: Partial<VehicleDraftInput>) => void;
	onDecoded: (specs: DecodedVehicleSpecs) => void;
	onSkipManual?: () => void;
}) {
	const { findByVin } = useAdminInventory();
	const [scannerOpen, setScannerOpen] = useState(false);
	const [decoding, setDecoding] = useState(false);
	const [lastDecoded, setLastDecoded] = useState<DecodedVehicleSpecs | null>(
		null,
	);

	const vin = draft.vin;
	const classicOverride = Boolean(draft.classicVinOverride);
	const validLength = isVinFormat(vin);
	const checkValid = vinCheckDigitValid(vin);
	const duplicate =
		vin.length >= 5 ? findByVin(vin, excludeVehicleId) : undefined;

	const runDecode = async (targetVin: string) => {
		const cleaned = normaliseVin(targetVin);
		if (!isVinFormat(cleaned)) {
			toast.error(
				"Enter a valid 17-character VIN (excluding I, O, Q) to decode",
			);
			return;
		}
		setDecoding(true);
		try {
			const result = await decodeVin(cleaned);
			if (!result.ok) {
				toast.error(result.error);
				return;
			}
			setLastDecoded(result.specs);
			onDecoded(result.specs);
			toast.success(
				`Decoded ${result.specs.year ?? ""} ${result.specs.make ?? ""} ${result.specs.model ?? ""}`.trim() ||
					"Specifications populated from NHTSA vPIC",
			);
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Could not decode VIN. Continue with manual entry.",
			);
		} finally {
			setDecoding(false);
		}
	};

	const handleVinInput = (raw: string) => {
		const next = classicOverride
			? raw
					.toUpperCase()
					.replace(/[^A-Z0-9-]/g, "")
					.slice(0, 17)
			: normaliseVin(raw);
		onChange({ vin: next });
		setLastDecoded(null);
	};

	return (
		<div className="space-y-4">
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">
						Vehicle Identification Number (VIN)
					</CardTitle>
					<CardDescription>
						Enter or scan the 17-character VIN to auto-fill specifications.
						Every decoded field stays editable.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4 p-5">
					<div className="space-y-2">
						<div className="flex items-center justify-between">
							<Label htmlFor="vin-input" className="text-sm">
								VIN
							</Label>
							<span className="text-xs font-medium tabular-nums text-muted-foreground">
								{vin.length} / 17
							</span>
						</div>

						<div className="flex flex-col gap-2 sm:flex-row">
							<Input
								id="vin-input"
								value={vin}
								onChange={(e) => handleVinInput(e.target.value)}
								placeholder="e.g. 1FTFW1E84MFA00001"
								className="text-sm font-medium uppercase tracking-wider tabular-nums"
								autoCapitalize="characters"
								autoCorrect="off"
								spellCheck={false}
							/>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="admin"
									onClick={() => setScannerOpen(true)}
									className="flex-1 sm:flex-none"
								>
									<ScanBarcode className="size-4" />
									Scan VIN
								</Button>
								<Button
									type="button"
									size="admin"
									onClick={() => runDecode(vin)}
									disabled={decoding || !validLength}
									className="flex-1 sm:flex-none"
								>
									{decoding ? (
										<Loader2 className="size-4 animate-spin" />
									) : (
										<Search className="size-4" />
									)}
									{decoding ? "Decoding…" : "Decode VIN"}
								</Button>
							</div>
						</div>

						{/* Live validation feedback */}
						<div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
							<div>
								{vin.length === 0 ? (
									<span className="text-muted-foreground">
										Letters I, O, and Q are automatically excluded.
									</span>
								) : classicOverride ? (
									<span className="text-info">
										Pre-1981 classic VIN override active.
									</span>
								) : !validLength ? (
									<span className="text-muted-foreground">
										{17 - vin.length} more characters needed for standard VIN.
									</span>
								) : checkValid ? (
									<span className="inline-flex items-center gap-1.5 font-medium text-success">
										<CheckCircle2 className="size-3.5" />
										Valid 17-character VIN (ISO 3779 check digit passed)
									</span>
								) : (
									<span className="inline-flex items-center gap-1.5 text-warning">
										<AlertTriangle className="size-3.5" />
										17 characters entered, but check digit (position 9) doesn't
										match standard North American formula — double-check or
										decode anyway.
									</span>
								)}
							</div>

							<div className="flex items-center gap-2">
								<Label
									htmlFor="classic-vin"
									className="cursor-pointer text-xs font-normal text-muted-foreground"
								>
									Pre-1981 classic VIN
								</Label>
								<Switch
									id="classic-vin"
									size="sm"
									checked={classicOverride}
									onCheckedChange={(v) => onChange({ classicVinOverride: v })}
								/>
							</div>
						</div>
					</div>

					{/* Duplicate VIN warning */}
					{duplicate && (
						<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
							<div className="flex items-start gap-2">
								<AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
								<div>
									<p className="font-semibold text-foreground">
										VIN already exists in your inventory
									</p>
									<p className="text-muted-foreground">
										{duplicate.fullTitle} ({duplicate.stock}) · Status:{" "}
										<strong className="capitalize">
											{duplicate.archived
												? "Archived"
												: duplicate.status.replace("_", " ")}
										</strong>
									</p>
								</div>
							</div>
							<Button asChild variant="outline" size="admin-sm">
								<Link
									to="/admin/inventory/$id"
									params={{ id: String(duplicate.id) }}
								>
									Open existing record
								</Link>
							</Button>
						</div>
					)}

					{/* Decoding skeleton while VIN specs load */}
					{decoding && (
						<output
							className="block space-y-3 rounded-md border bg-muted/30 p-3.5"
							aria-busy="true"
							aria-label="Decoding VIN specifications"
						>
							<Skeleton className="h-3.5 w-44" />
							<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
								<Skeleton className="h-4 w-32" />
								<Skeleton className="h-4 w-24" />
								<Skeleton className="h-4 w-28" />
								<Skeleton className="h-4 w-36" />
								<Skeleton className="h-4 w-24" />
								<Skeleton className="h-4 w-28" />
							</div>
						</output>
					)}

					{/* Decoded specs summary */}
					{!decoding && lastDecoded && (
						<div className="rounded-md border border-success/30 bg-success/5 p-3.5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
									<CheckCircle2 className="size-3.5" />
									Specifications auto-populated
								</p>
								<span className="text-[11px] text-muted-foreground">
									{lastDecoded.provider}
								</span>
							</div>
							<div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
								<div>
									<span className="text-muted-foreground">Vehicle: </span>
									<strong className="font-medium">
										{lastDecoded.year} {lastDecoded.make} {lastDecoded.model}
									</strong>
								</div>
								<div>
									<span className="text-muted-foreground">Trim: </span>
									<strong className="font-medium">
										{lastDecoded.trim || "—"}
									</strong>
								</div>
								<div>
									<span className="text-muted-foreground">Body: </span>
									<strong className="font-medium">
										{lastDecoded.body || "—"}
									</strong>
								</div>
								<div>
									<span className="text-muted-foreground">Engine: </span>
									<strong className="font-medium">
										{lastDecoded.engine || "—"}
									</strong>
								</div>
								<div>
									<span className="text-muted-foreground">Drivetrain: </span>
									<strong className="font-medium">
										{lastDecoded.drivetrain || "—"}
									</strong>
								</div>
								<div>
									<span className="text-muted-foreground">Fuel: </span>
									<strong className="font-medium">
										{lastDecoded.fuel || "—"}
									</strong>
								</div>
							</div>
							{lastDecoded.warningText && (
								<p className="mt-2.5 border-t pt-2 text-xs text-warning">
									NHTSA note: {lastDecoded.warningText}
								</p>
							)}
						</div>
					)}

					{/* Admin-only NHTSA open safety recalls notice (PRD IMS-08) */}
					{!decoding &&
						lastDecoded?.openRecalls &&
						lastDecoded.openRecalls.length > 0 && (
							<div className="rounded-md border border-warning/35 bg-warning/5 p-3.5 text-xs">
								<p className="font-semibold text-warning">
									Open NHTSA safety recalls for this Year/Make/Model (
									{lastDecoded.openRecalls.length}) — Admin only
								</p>
								<ul className="mt-2 space-y-1.5 text-muted-foreground">
									{lastDecoded.openRecalls.slice(0, 3).map((rec) => (
										<li key={rec.campaignNumber} className="leading-snug">
											<strong className="text-foreground">
												{rec.campaignNumber}
											</strong>{" "}
											· {rec.component}
										</li>
									))}
								</ul>
							</div>
						)}

					{/* Quick demo VIN pills */}
					<div className="space-y-2 border-t pt-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-xs font-medium text-muted-foreground">
								Quick test VINs (click to fill & decode)
							</p>
							{onSkipManual && (
								<button
									type="button"
									onClick={onSkipManual}
									className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
								>
									Skip VIN & enter manually →
								</button>
							)}
						</div>
						<div className="flex flex-wrap gap-1.5">
							{SAMPLE_SCAN_VINS.slice(0, 4).map((sample) => (
								<button
									key={sample.vin}
									type="button"
									onClick={() => {
										onChange({ vin: sample.vin });
										runDecode(sample.vin);
									}}
									className="rounded-md border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
								>
									{sample.label}
								</button>
							))}
						</div>
					</div>
				</CardContent>
			</Card>

			<VinScannerDialog
				open={scannerOpen}
				onOpenChange={setScannerOpen}
				onDetected={(detectedVin) => {
					onChange({ vin: detectedVin });
					runDecode(detectedVin);
				}}
			/>
		</div>
	);
}
