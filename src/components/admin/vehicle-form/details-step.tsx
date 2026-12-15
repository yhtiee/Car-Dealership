import { Bold, List, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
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
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Textarea } from "#/components/ui/textarea";
import {
	DISCLOSURE_PRESETS,
	FEATURE_GROUPS,
	type VehicleDraftInput,
} from "#/types/admin";
import {
	BODY_STYLES,
	type BodyStyle,
	CATEGORIES,
	CATEGORY_META,
	type Category,
	DRIVETRAINS,
	type Drivetrain,
	type FuelType,
	type Gearbox,
	TITLE_STATUS_LABELS,
	TITLE_STATUSES,
	type TitleStatus,
	WARRANTY_LABELS,
	WARRANTY_TYPES,
	type WarrantyType,
} from "#/types/vehicle";

const FUEL_TYPES: FuelType[] = ["Gasoline", "Hybrid", "Electric", "Diesel"];
const GEARBOXES: Gearbox[] = ["Automatic", "Manual"];

function FieldLabel({
	htmlFor,
	children,
	decoded,
}: {
	htmlFor?: string;
	children: React.ReactNode;
	decoded?: boolean;
}) {
	return (
		<div className="flex items-center justify-between gap-2">
			<Label htmlFor={htmlFor} className="text-sm font-medium">
				{children}
			</Label>
			{decoded && (
				<span className="rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-medium text-brand">
					Decoded
				</span>
			)}
		</div>
	);
}

export function DetailsStep({
	draft,
	onChange,
}: {
	draft: VehicleDraftInput;
	onChange: (patch: Partial<VehicleDraftInput>) => void;
}) {
	const [highlightInput, setHighlightInput] = useState("");
	const [customFeatureInput, setCustomFeatureInput] = useState("");
	const descRef = useRef<HTMLTextAreaElement | null>(null);

	const decodedSet = new Set(draft.decodedFields ?? []);

	const updateField = <K extends keyof VehicleDraftInput>(
		key: K,
		value: VehicleDraftInput[K],
	) => {
		const nextDecoded = draft.decodedFields?.filter((f) => f !== key);
		onChange({
			[key]: value,
			decodedFields: nextDecoded,
		} as Partial<VehicleDraftInput>);
	};

	const addHighlight = () => {
		const trimmed = highlightInput.trim();
		if (!trimmed) return;
		if (!draft.highlights.includes(trimmed)) {
			onChange({ highlights: [...draft.highlights, trimmed] });
		}
		setHighlightInput("");
	};

	const removeHighlight = (item: string) => {
		onChange({ highlights: draft.highlights.filter((h) => h !== item) });
	};

	const toggleFeature = (group: string, item: string) => {
		const current = draft.features[group] ?? [];
		const next = current.includes(item)
			? current.filter((x) => x !== item)
			: [...current, item];
		onChange({
			features: {
				...draft.features,
				[group]: next,
			},
		});
	};

	const addCustomFeature = () => {
		const trimmed = customFeatureInput.trim();
		if (!trimmed) return;
		const existing = draft.features.Custom ?? [];
		if (!existing.includes(trimmed)) {
			onChange({
				features: {
					...draft.features,
					Custom: [...existing, trimmed],
				},
			});
		}
		setCustomFeatureInput("");
	};

	const toggleDisclosure = (label: string) => {
		const exists = draft.disclosures.includes(label);
		onChange({
			disclosures: exists
				? draft.disclosures.filter((d) => d !== label)
				: [...draft.disclosures, label],
		});
	};

	const applyDescriptionFormat = (mode: "bold" | "bullet") => {
		const el = descRef.current;
		if (!el) return;
		const start = el.selectionStart;
		const end = el.selectionEnd;
		const value = draft.description;
		const selected = value.slice(start, end);

		let nextValue = value;
		if (mode === "bold") {
			nextValue = `${value.slice(0, start)}**${selected || "highlight"}**${value.slice(end)}`;
		} else {
			const prefix = start > 0 && value[start - 1] !== "\n" ? "\n• " : "• ";
			nextValue = `${value.slice(0, start)}${prefix}${selected}${value.slice(end)}`;
		}
		onChange({ description: nextValue });
	};

	return (
		<div className="space-y-5">
			{/* Core specs */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Vehicle specifications</CardTitle>
					<CardDescription>
						Verify decoded fields and enter mileage, colors, and title status.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-year" decoded={decodedSet.has("year")}>
							Year *
						</FieldLabel>
						<Input
							id="f-year"
							type="number"
							min={1920}
							max={2030}
							value={draft.year || ""}
							onChange={(e) =>
								updateField(
									"year",
									Number(e.target.value) || new Date().getFullYear(),
								)
							}
							className="tabular-nums"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-make" decoded={decodedSet.has("make")}>
							Make *
						</FieldLabel>
						<Input
							id="f-make"
							value={draft.make}
							onChange={(e) => updateField("make", e.target.value)}
							placeholder="e.g. Toyota"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-model" decoded={decodedSet.has("model")}>
							Model *
						</FieldLabel>
						<Input
							id="f-model"
							value={draft.model}
							onChange={(e) => updateField("model", e.target.value)}
							placeholder="e.g. RAV4"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-trim" decoded={decodedSet.has("trim")}>
							Trim
						</FieldLabel>
						<Input
							id="f-trim"
							value={draft.trim}
							onChange={(e) => updateField("trim", e.target.value)}
							placeholder="e.g. XLE AWD"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-stock">Stock number *</FieldLabel>
						<Input
							id="f-stock"
							value={draft.stock}
							onChange={(e) =>
								updateField("stock", e.target.value.toUpperCase())
							}
							className="uppercase tracking-wide tabular-nums"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-mileage">Mileage (mi) *</FieldLabel>
						<Input
							id="f-mileage"
							inputMode="numeric"
							value={draft.mileage || ""}
							onChange={(e) =>
								updateField(
									"mileage",
									Number(e.target.value.replace(/[^0-9]/g, "")) || 0,
								)
							}
							placeholder="e.g. 34200"
							className="tabular-nums"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel decoded={decodedSet.has("body")}>Body style</FieldLabel>
						<Select
							value={draft.body}
							onValueChange={(v) => updateField("body", v as BodyStyle)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{BODY_STYLES.map((b) => (
									<SelectItem key={b} value={b}>
										{b}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel decoded={decodedSet.has("category")}>
							Category
						</FieldLabel>
						<Select
							value={draft.category}
							onValueChange={(v) => updateField("category", v as Category)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{CATEGORIES.map((c) => (
									<SelectItem key={c} value={c}>
										{CATEGORY_META[c].label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel>Title status</FieldLabel>
						<Select
							value={draft.titleStatus}
							onValueChange={(v) =>
								updateField("titleStatus", v as TitleStatus)
							}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{TITLE_STATUSES.map((t) => (
									<SelectItem key={t} value={t}>
										{TITLE_STATUS_LABELS[t]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-engine" decoded={decodedSet.has("engine")}>
							Engine
						</FieldLabel>
						<Input
							id="f-engine"
							value={draft.engine}
							onChange={(e) => updateField("engine", e.target.value)}
							placeholder="e.g. 2.5L 4-cyl"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel
							htmlFor="f-transmission"
							decoded={decodedSet.has("transmission")}
						>
							Transmission
						</FieldLabel>
						<Input
							id="f-transmission"
							value={draft.transmission}
							onChange={(e) => updateField("transmission", e.target.value)}
							placeholder="e.g. 8-speed automatic"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel decoded={decodedSet.has("gearbox")}>Gearbox</FieldLabel>
						<Select
							value={draft.gearbox}
							onValueChange={(v) => updateField("gearbox", v as Gearbox)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{GEARBOXES.map((g) => (
									<SelectItem key={g} value={g}>
										{g}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel decoded={decodedSet.has("drivetrain")}>
							Drivetrain
						</FieldLabel>
						<Select
							value={draft.drivetrain}
							onValueChange={(v) => updateField("drivetrain", v as Drivetrain)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{DRIVETRAINS.map((d) => (
									<SelectItem key={d} value={d}>
										{d}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel decoded={decodedSet.has("fuel")}>Fuel type</FieldLabel>
						<Select
							value={draft.fuel}
							onValueChange={(v) => updateField("fuel", v as FuelType)}
						>
							<SelectTrigger className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{FUEL_TYPES.map((f) => (
									<SelectItem key={f} value={f}>
										{f}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-economy" decoded={decodedSet.has("economy")}>
							Fuel economy / range
						</FieldLabel>
						<Input
							id="f-economy"
							value={draft.economy}
							onChange={(e) => updateField("economy", e.target.value)}
							placeholder="e.g. 27/33 mpg or 320 mi range"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-ext">Exterior color</FieldLabel>
						<Input
							id="f-ext"
							value={draft.exteriorColor}
							onChange={(e) => updateField("exteriorColor", e.target.value)}
							placeholder="e.g. Metallic Silver"
						/>
					</div>

					<div className="space-y-1.5">
						<FieldLabel htmlFor="f-int">Interior color</FieldLabel>
						<Input
							id="f-int"
							value={draft.interiorColor}
							onChange={(e) => updateField("interiorColor", e.target.value)}
							placeholder="e.g. Black leather"
						/>
					</div>
				</CardContent>
			</Card>

			{/* Description & Highlights */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Description & highlights</CardTitle>
					<CardDescription>
						Write a clear, honest listing description and short key highlights.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5 p-5">
					<div className="space-y-2">
						<div className="flex items-center justify-between">
							<Label htmlFor="f-desc" className="text-xs">
								Vehicle description
							</Label>
							<div className="flex items-center gap-1">
								<Button
									type="button"
									variant="ghost"
									size="admin-icon"
									className="size-7"
									onClick={() => applyDescriptionFormat("bold")}
									title="Bold selection"
								>
									<Bold className="size-3.5" />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="admin-icon"
									className="size-7"
									onClick={() => applyDescriptionFormat("bullet")}
									title="Add bullet point"
								>
									<List className="size-3.5" />
								</Button>
							</div>
						</div>
						<Textarea
							ref={descRef}
							id="f-desc"
							rows={5}
							value={draft.description}
							onChange={(e) => onChange({ description: e.target.value })}
							placeholder="Describe condition, service history, packages, and why this vehicle stands out…"
						/>
						<div className="flex items-center justify-between text-[11px] text-muted-foreground">
							<span>Supports **bold** emphasis and bullet lines.</span>
							<span className="tabular-nums">
								{draft.description.length} characters
							</span>
						</div>
					</div>

					{/* Highlights chips */}
					<div className="space-y-2">
						<Label htmlFor="f-highlight" className="text-xs">
							Key highlights (shown on cards)
						</Label>
						<div className="flex gap-2">
							<Input
								id="f-highlight"
								value={highlightInput}
								onChange={(e) => setHighlightInput(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "Enter") {
										e.preventDefault();
										addHighlight();
									}
								}}
								placeholder="e.g. One owner, Clean Carfax, Heated seats"
							/>
							<Button
								type="button"
								variant="outline"
								size="admin"
								onClick={addHighlight}
							>
								<Plus className="size-4" />
								Add
							</Button>
						</div>
						{draft.highlights.length > 0 && (
							<div className="flex flex-wrap gap-1.5 pt-1">
								{draft.highlights.map((h) => (
									<Badge
										key={h}
										variant="secondary"
										className="gap-1 rounded-md py-1 pr-1.5 pl-2.5 text-xs font-normal"
									>
										{h}
										<button
											type="button"
											onClick={() => removeHighlight(h)}
											className="rounded hover:text-destructive"
											aria-label={`Remove ${h}`}
										>
											<X className="size-3" />
										</button>
									</Badge>
								))}
							</div>
						)}
					</div>
				</CardContent>
			</Card>

			{/* Features & Disclosures */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">Equipment & disclosures</CardTitle>
					<CardDescription>
						Check notable features and any required vehicle disclosures.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-5 p-5">
					<div className="grid gap-5 sm:grid-cols-2">
						{Object.entries(FEATURE_GROUPS).map(([group, items]) => (
							<div key={group} className="space-y-2">
								<p className="text-xs font-semibold text-foreground">{group}</p>
								<div className="space-y-1.5">
									{items.map((item) => {
										const checked = (draft.features[group] ?? []).includes(
											item,
										);
										const cid = `feat-${group}-${item}`;
										return (
											<div key={item} className="flex items-center gap-2">
												<Checkbox
													id={cid}
													checked={checked}
													onCheckedChange={() => toggleFeature(group, item)}
												/>
												<Label
													htmlFor={cid}
													className="cursor-pointer text-xs font-normal text-muted-foreground"
												>
													{item}
												</Label>
											</div>
										);
									})}
								</div>
							</div>
						))}
					</div>

					{/* Custom feature input */}
					<div className="space-y-2 border-t pt-4">
						<Label htmlFor="custom-feature" className="text-xs">
							Custom equipment
						</Label>
						<div className="flex gap-2">
							<Input
								id="custom-feature"
								value={customFeatureInput}
								onChange={(e) => setCustomFeatureInput(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "Enter") {
										e.preventDefault();
										addCustomFeature();
									}
								}}
								placeholder="Add custom option (e.g. Sport Chrono Package)"
							/>
							<Button
								type="button"
								variant="outline"
								size="admin"
								onClick={addCustomFeature}
							>
								<Plus className="size-4" />
								Add
							</Button>
						</div>
						{(draft.features.Custom?.length ?? 0) > 0 && (
							<div className="flex flex-wrap gap-1.5 pt-1">
								{(draft.features.Custom ?? []).map((item) => (
									<Badge
										key={item}
										variant="secondary"
										className="gap-1 rounded-md py-1 pr-1.5 pl-2.5 text-xs font-normal"
									>
										{item}
										<button
											type="button"
											onClick={() => toggleFeature("Custom", item)}
											className="rounded hover:text-destructive"
											aria-label={`Remove ${item}`}
										>
											<X className="size-3" />
										</button>
									</Badge>
								))}
							</div>
						)}
					</div>

					{/* Disclosures */}
					<div className="space-y-3 border-t pt-4">
						<p className="text-xs font-semibold text-foreground">Disclosures</p>
						<div className="grid gap-2 sm:grid-cols-2">
							{DISCLOSURE_PRESETS.map((preset) => {
								const checked = draft.disclosures.includes(preset);
								const cid = `disc-${preset}`;
								return (
									<div key={preset} className="flex items-center gap-2">
										<Checkbox
											id={cid}
											checked={checked}
											onCheckedChange={() => toggleDisclosure(preset)}
										/>
										<Label
											htmlFor={cid}
											className="cursor-pointer text-xs font-normal text-muted-foreground"
										>
											{preset}
										</Label>
									</div>
								);
							})}
						</div>
						<Input
							value={draft.customDisclosure}
							onChange={(e) => onChange({ customDisclosure: e.target.value })}
							placeholder="Optional additional disclosure statement…"
						/>
					</div>
				</CardContent>
			</Card>

			{/* Warranty & FTC Buyers Guide */}
			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">
						Warranty &amp; FTC Buyers Guide
					</CardTitle>
					<CardDescription>
						Match the Buyers Guide posted on this vehicle. Shown on the vehicle
						page; the Buyers Guide and purchase documents always govern.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-4 p-5 sm:grid-cols-2">
					<div className="space-y-1.5">
						<FieldLabel htmlFor="warranty-type">Warranty</FieldLabel>
						<Select
							value={draft.warrantyType}
							onValueChange={(v) =>
								onChange({ warrantyType: v as WarrantyType })
							}
						>
							<SelectTrigger id="warranty-type" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{WARRANTY_TYPES.map((w) => (
									<SelectItem key={w} value={w}>
										{WARRANTY_LABELS[w]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					<div className="space-y-1.5">
						<FieldLabel htmlFor="warranty-details">
							Warranty details (optional)
						</FieldLabel>
						<Input
							id="warranty-details"
							value={draft.warrantyDetails}
							maxLength={500}
							onChange={(e) => onChange({ warrantyDetails: e.target.value })}
							placeholder="e.g. 30 days / 1,000 miles, powertrain, 50% parts & labor"
						/>
					</div>
					<div className="space-y-1.5 sm:col-span-2">
						<FieldLabel htmlFor="buyers-guide-url">
							Buyers Guide link (optional)
						</FieldLabel>
						<Input
							id="buyers-guide-url"
							type="url"
							inputMode="url"
							value={draft.buyersGuideUrl}
							maxLength={600}
							onChange={(e) => onChange({ buyersGuideUrl: e.target.value })}
							placeholder="https://… (PDF of the completed Buyers Guide)"
						/>
						<p className="text-xs text-muted-foreground">
							When empty, the vehicle page says the Buyers Guide is available at
							the dealership.
						</p>
					</div>
				</CardContent>
			</Card>

			{/* Internal dealer-only notes */}
			<Card className="gap-0 border-dashed bg-muted/20 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-sm">
						Internal dealer notes (private)
					</CardTitle>
					<CardDescription>
						Never shown on the public website. Included only in full backups and
						full CSV exports.
					</CardDescription>
				</CardHeader>
				<CardContent className="grid gap-4 p-5 sm:grid-cols-2">
					<div className="space-y-1.5">
						<Label htmlFor="f-acq-cost" className="text-xs">
							Acquisition cost (USD)
						</Label>
						<div className="relative">
							<span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
								$
							</span>
							<Input
								id="f-acq-cost"
								inputMode="numeric"
								value={draft.acquisitionCost ?? ""}
								onChange={(e) => {
									const n = Number(e.target.value.replace(/[^0-9]/g, ""));
									onChange({ acquisitionCost: n > 0 ? n : null });
								}}
								placeholder="Optional"
								className="pl-6 tabular-nums"
							/>
						</div>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="f-acq-source" className="text-xs">
							Acquisition source
						</Label>
						<Input
							id="f-acq-source"
							value={draft.acquisitionSource}
							onChange={(e) => onChange({ acquisitionSource: e.target.value })}
							placeholder="e.g. Trade-in, Manheim, Private party"
						/>
					</div>
					<div className="space-y-1.5 sm:col-span-2">
						<Label htmlFor="f-internal" className="text-xs">
							Reconditioning & internal notes
						</Label>
						<Textarea
							id="f-internal"
							rows={3}
							value={draft.internalNotes}
							onChange={(e) => onChange({ internalNotes: e.target.value })}
							placeholder="Brake service, detail status, spare key location…"
						/>
					</div>
				</CardContent>
			</Card>
		</div>
	);
}
