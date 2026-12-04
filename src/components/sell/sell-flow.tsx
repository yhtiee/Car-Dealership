import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	ArrowLeft,
	ArrowRight,
	Camera,
	Check,
	Loader2,
	Plus,
	Search,
	X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { inputCls, selectTriggerCls } from "#/components/leads/lead-form";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { money } from "#/lib/format";
import { getLeadAttribution } from "#/lib/lead-attribution";
import { leadSchema } from "#/lib/leads";
import { site } from "#/lib/site";
import {
	decodeVinNhtsa,
	isVinFormat,
	normaliseVin,
	vinCheckDigitValid,
} from "#/lib/vin";
import { submitLead } from "#/server/leads.functions";
import type { Vehicle } from "#/types/vehicle";

type Mode = "sell" | "trade";
type StepId = "want" | "car" | "condition" | "photos" | "you";
type Condition = "excellent" | "good" | "fair" | "rough";

const STEP_LABEL: Record<StepId, string> = {
	want: "Next car",
	car: "Your car",
	condition: "Condition",
	photos: "Photos",
	you: "You",
};
const CONDITIONS: { id: Condition; label: string; hint: string }[] = [
	{ id: "excellent", label: "Excellent", hint: "Looks and drives like new" },
	{ id: "good", label: "Good", hint: "Minor wear, no issues" },
	{ id: "fair", label: "Fair", hint: "Some cosmetic or mechanical needs" },
	{ id: "rough", label: "Rough", hint: "Needs work or doesn't run" },
];
const FLAGS = [
	"Accident history",
	"Warning lights on",
	"Mechanical issues",
	"Still owe money on it",
	"One key only",
	"Modified",
];
const PHOTO_SLOTS = [
	{ id: "front", label: "Front ¾" },
	{ id: "rear", label: "Rear ¾" },
	{ id: "side", label: "Driver side" },
	{ id: "interior", label: "Interior" },
	{ id: "odometer", label: "Odometer" },
	{ id: "damage", label: "Any damage" },
] as const;
const MAKES = [
	"Acura",
	"Audi",
	"BMW",
	"Chevrolet",
	"Dodge",
	"Ford",
	"GMC",
	"Honda",
	"Hyundai",
	"Jeep",
	"Kia",
	"Land Rover",
	"Lexus",
	"Mazda",
	"Mercedes-Benz",
	"Nissan",
	"Porsche",
	"Ram",
	"Subaru",
	"Tesla",
	"Toyota",
	"Volkswagen",
	"Volvo",
];
const YEARS = Array.from(
	{ length: new Date().getFullYear() + 2 - 1950 },
	(_, i) => new Date().getFullYear() + 1 - i,
);

interface Photo {
	url: string;
	name: string;
}

/**
 * Guided sell / trade-in flow (PRD §7.6). One focused card, one question group per step,
 * VIN-first, photo slots that tell people what to shoot. Trade-in adds "pick your next car" first
 * and ends on a "Your car → Their car" summary.
 */
export function SellFlow({
	mode,
	vehicles = [],
	initialStock,
}: {
	mode: Mode;
	vehicles?: Vehicle[];
	initialStock?: string;
}) {
	const steps: StepId[] =
		mode === "trade"
			? ["want", "car", "condition", "photos", "you"]
			: ["car", "condition", "photos", "you"];
	const [step, setStep] = useState(0);
	const [dir, setDir] = useState(1);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const [done, setDone] = useState<string | null>(null);

	// Data
	const [target, setTarget] = useState<Vehicle | null>(
		() => vehicles.find((v) => v.stock === initialStock?.toUpperCase()) ?? null,
	);
	const [vin, setVin] = useState("");
	const [decoding, setDecoding] = useState(false);
	const [decoded, setDecoded] = useState<string | null>(null);
	const [year, setYear] = useState("");
	const [make, setMake] = useState("");
	const [model, setModel] = useState("");
	const [mileage, setMileage] = useState("");
	const [condition, setCondition] = useState<Condition | null>(null);
	const [flags, setFlags] = useState<string[]>([]);
	const [photos, setPhotos] = useState<Record<string, Photo>>({});
	const [extras, setExtras] = useState<Photo[]>([]);
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [email, setEmail] = useState("");
	const [asking, setAsking] = useState("");
	const [comments, setComments] = useState("");
	const [consent, setConsent] = useState(false);
	const [sms, setSms] = useState(false);

	const topRef = useRef<HTMLFormElement>(null);
	const photoCount = Object.keys(photos).length + extras.length;
	const current = steps[step];

	// Free object URLs when leaving the page.
	const urls = useRef<string[]>([]);
	useEffect(
		() => () => {
			for (const u of urls.current) URL.revokeObjectURL(u);
		},
		[],
	);
	const toPhoto = (f: File): Photo => {
		const url = URL.createObjectURL(f);
		urls.current.push(url);
		return { url, name: f.name };
	};

	const decode = async () => {
		const v = normaliseVin(vin);
		setVin(v);
		if (!isVinFormat(v))
			return setErrors({
				vin: "A VIN is 17 letters and numbers (no I, O or Q).",
			});
		setErrors({});
		if (!vinCheckDigitValid(v))
			toast.message(
				"That VIN's check digit doesn't match. Decoding anyway; please double-check it.",
			);
		setDecoding(true);
		try {
			const d = await decodeVinNhtsa(v);
			if (!d) throw new Error("none");
			if (d.year) setYear(d.year);
			if (d.make) setMake(d.make.charAt(0) + d.make.slice(1).toLowerCase());
			setModel([d.model, d.trim].filter(Boolean).join(" "));
			setDecoded([d.year, d.make, d.model, d.trim].filter(Boolean).join(" "));
		} catch {
			toast.error(
				"Couldn't decode that VIN right now. Please enter the details below.",
			);
		} finally {
			setDecoding(false);
		}
	};

	const validate = (id: StepId): Record<string, string> => {
		const e: Record<string, string> = {};
		if (id === "car") {
			if (!year) e.year = "Choose a year.";
			if (!make.trim()) e.make = "Enter the make.";
			if (!model.trim()) e.model = "Enter the model.";
			if (!mileage || Number(mileage.replace(/\D/g, "")) <= 0)
				e.mileage = "Enter the mileage.";
		}
		if (id === "condition" && !condition)
			e.condition = "Pick the closest match.";
		if (id === "you") {
			if (name.trim().length < 2) e.name = "Please enter your name.";
			if (phone.replace(/\D/g, "").length < 10)
				e.phone = "Enter a 10-digit phone number.";
			if (!/^\S+@\S+\.\S+$/.test(email)) e.email = "Enter a valid email.";
			if (!consent) e.consent = "Please confirm so we can send your offer.";
		}
		return e;
	};

	const go = (d: number) => {
		if (d > 0) {
			const e = validate(current);
			setErrors(e);
			if (Object.keys(e).length) return;
		}
		setDir(d);
		setStep((s) => Math.max(0, Math.min(steps.length - 1, s + d)));
		// Less scrolling: only bring the card top back if it's off-screen.
		requestAnimationFrame(() => {
			const el = topRef.current;
			if (!el) return;
			const top = el.getBoundingClientRect().top;
			if (top < 64 || top > window.innerHeight * 0.35)
				el.scrollIntoView({ behavior: "smooth", block: "start" });
		});
	};

	const submit = async () => {
		const e = validate("you");
		setErrors(e);
		if (Object.keys(e).length) return;
		setSubmitting(true);
		try {
			const payload = leadSchema.parse({
				type: mode,
				name,
				phone,
				email,
				contactPreference: "call",
				message: comments,
				consent: true,
				smsConsent: sms,
				stock: target?.stock,
				customerVehicle: {
					vin: vin || undefined,
					year,
					make,
					model,
					mileage: mileage.replace(/\D/g, ""),
					condition: condition ?? "good",
					flags,
					askingPrice: asking ? asking.replace(/\D/g, "") : undefined,
					photoCount,
				},
			});
			const res = await submitLead({
				data: { ...payload, attribution: getLeadAttribution() },
			});
			setDone(res.reference);
			topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
		} catch (err) {
			const msg =
				err instanceof Error && /Social Security/.test(err.message)
					? "Please remove anything that looks like an SSN from your comments."
					: site.phone
						? `Something went wrong. Please call us on ${site.phone}.`
						: "Something went wrong. Please try again or reach out via our contact page.";
			toast.error(msg);
		} finally {
			setSubmitting(false);
		}
	};

	const yourCar = `${year} ${make} ${model}`.trim();
	const frontPhoto =
		photos.front?.url ?? Object.values(photos)[0]?.url ?? extras[0]?.url;

	if (done) {
		return mode === "trade" ? (
			<TradeResult
				yourCar={yourCar}
				yourPhoto={frontPhoto}
				target={target}
				name={name}
				reference={done}
			/>
		) : (
			<SellResult
				yourCar={yourCar}
				yourPhoto={frontPhoto}
				mileage={mileage}
				name={name}
				reference={done}
			/>
		);
	}

	const err = (k: string) =>
		errors[k] && (
			<span className="text-[13px] text-red-400 light:text-red-700">
				{errors[k]}
			</span>
		);
	const label = "text-sm font-medium text-text-2";

	return (
		<form
			ref={topRef}
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				if (current === "you") void submit();
				else go(1);
			}}
			className="scroll-mt-[calc(var(--hdr-h)+16px)] overflow-clip rounded-[28px] border bg-card shadow-card"
		>
			{/* Progress */}
			<div className="border-b px-6 pt-5 pb-4 sm:px-9">
				<ol className="flex items-center gap-2 overflow-x-auto text-[13px] font-medium no-scrollbar">
					{steps.map((s, i) => (
						<li
							key={s}
							className={cn(
								"flex flex-none items-center gap-2",
								i === step
									? "text-foreground"
									: i < step
										? "text-text-2"
										: "text-muted-foreground",
							)}
						>
							<span
								className={cn(
									"grid size-6 place-items-center rounded-full text-[11px] font-semibold tabular-nums",
									i < step
										? "bg-foreground text-background"
										: i === step
											? "bg-primary text-primary-foreground"
											: "border border-border-strong",
								)}
							>
								{i < step ? <Check className="size-3.5" /> : i + 1}
							</span>
							{STEP_LABEL[s]}
							{i < steps.length - 1 && (
								<span aria-hidden className="mx-1 h-px w-6 bg-border-strong" />
							)}
						</li>
					))}
				</ol>
				<div className="mt-4 h-[3px] overflow-hidden rounded-full bg-[var(--range-track)]">
					<motion.div
						className="h-full bg-primary"
						animate={{ width: `${((step + 1) / steps.length) * 100}%` }}
						transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
					/>
				</div>
			</div>

			<div className="px-6 py-8 sm:px-9 sm:py-10">
				<AnimatePresence mode="wait" initial={false} custom={dir}>
					<motion.div
						key={current}
						custom={dir}
						initial={{ opacity: 0, x: dir * 24 }}
						animate={{ opacity: 1, x: 0 }}
						exit={{ opacity: 0, x: dir * -24 }}
						transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
					>
						{current === "want" && (
							<PickTarget
								vehicles={vehicles}
								target={target}
								onPick={setTarget}
							/>
						)}

						{current === "car" && (
							<div className="grid gap-6">
								<StepTitle
									title="Tell us about your car."
									sub="The VIN fills in most of it. You'll find it on the driver's door jamb or your registration."
								/>
								<div className="grid gap-2">
									<label htmlFor="sf-vin" className={label}>
										VIN
									</label>
									<div className="flex gap-2">
										<input
											id="sf-vin"
											value={vin}
											onChange={(e) => {
												setVin(normaliseVin(e.target.value));
												setDecoded(null);
											}}
											onKeyDown={(e) => {
												if (e.key === "Enter") {
													e.preventDefault();
													void decode();
												}
											}}
											placeholder="17 characters"
											spellCheck={false}
											autoComplete="off"
											className={cn(
												inputCls,
												"h-16 min-h-16 font-mono text-lg tracking-[0.08em] uppercase",
											)}
										/>
										<Button
											type="button"
											onClick={decode}
											disabled={decoding || vin.length < 11}
											className="h-16 min-h-16 flex-none rounded-[14px] px-6"
										>
											{decoding ? (
												<Loader2 className="animate-spin" />
											) : (
												"Decode"
											)}
										</Button>
									</div>
									{err("vin")}
									{decoded && (
										<p className="flex items-center gap-2 text-sm font-semibold text-success">
											<Check className="size-4" /> {decoded}
										</p>
									)}
								</div>
								<div className="flex items-center gap-4 text-[13px] text-muted-foreground">
									<span className="h-px flex-1 bg-border" /> or enter it
									yourself <span className="h-px flex-1 bg-border" />
								</div>
								<div className="grid grid-cols-2 gap-3 sm:gap-4">
									<div className="grid gap-1.5">
										<label htmlFor="sf-year" className={label}>
											Year
										</label>
										<Select
											value={year || undefined}
											onValueChange={(val) => setYear(val)}
										>
											<SelectTrigger id="sf-year" className={selectTriggerCls}>
												<SelectValue placeholder="Year" />
											</SelectTrigger>
											<SelectContent>
												{YEARS.map((y) => (
													<SelectItem key={y} value={String(y)}>
														{y}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
										{err("year")}
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-make" className={label}>
											Make
										</label>
										<input
											id="sf-make"
											list="sf-makes"
											className={inputCls}
											value={make}
											onChange={(e) => setMake(e.target.value)}
										/>
										<datalist id="sf-makes">
											{MAKES.map((m) => (
												<option key={m} value={m} />
											))}
										</datalist>
										{err("make")}
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-model" className={label}>
											Model and trim
										</label>
										<input
											id="sf-model"
											className={inputCls}
											value={model}
											onChange={(e) => setModel(e.target.value)}
											placeholder="e.g. CR-V EX"
										/>
										{err("model")}
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-miles" className={label}>
											Mileage
										</label>
										<input
											id="sf-miles"
											inputMode="numeric"
											className={cn(inputCls, "tabular-nums")}
											value={mileage}
											onChange={(e) => setMileage(e.target.value)}
											placeholder="e.g. 48,000"
										/>
										{err("mileage")}
									</div>
								</div>
							</div>
						)}

						{current === "condition" && (
							<div className="grid gap-7">
								<StepTitle
									title="How's it looking?"
									sub="Be honest. It gets the number right the first time."
								/>
								<div className="grid grid-cols-2 gap-2.5">
									{CONDITIONS.map((c) => (
										<button
											key={c.id}
											type="button"
											aria-pressed={condition === c.id}
											onClick={() => setCondition(c.id)}
											className="grid gap-1 rounded-2xl border border-border-strong p-4.5 text-left transition-colors hover:border-foreground aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:shadow-[inset_0_0_0_1px_var(--brand)]"
										>
											<b className="text-[17px]">{c.label}</b>
											<span className="text-sm text-muted-foreground">
												{c.hint}
											</span>
										</button>
									))}
								</div>
								{err("condition")}
								<div>
									<p className={cn(label, "mb-3")}>Anything we should know?</p>
									<div className="flex flex-wrap gap-2">
										{FLAGS.map((f) => (
											<button
												key={f}
												type="button"
												aria-pressed={flags.includes(f)}
												onClick={() =>
													setFlags((x) =>
														x.includes(f)
															? x.filter((y) => y !== f)
															: [...x, f],
													)
												}
												className="inline-flex min-h-10 items-center rounded-full border border-border-strong px-4 text-sm font-medium text-text-2 transition-colors hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
											>
												{f}
											</button>
										))}
									</div>
								</div>
							</div>
						)}

						{current === "photos" && (
							<div className="grid gap-7">
								<StepTitle
									title="Show us the car."
									sub="Six quick shots from your phone. Optional, but cars with photos get stronger offers."
								/>
								<div className="grid grid-cols-3 gap-2 sm:gap-3">
									{PHOTO_SLOTS.map((s) => {
										const p = photos[s.id];
										return (
											<div key={s.id} className="relative">
												<label
													className={cn(
														"relative grid aspect-[4/3] cursor-pointer place-content-center justify-items-center gap-1.5 overflow-hidden rounded-2xl border-[1.5px] border-dashed border-border-strong text-center transition-colors hover:border-brand hover:bg-brand-soft",
														p && "border-solid border-transparent",
													)}
												>
													<input
														type="file"
														accept="image/*"
														capture="environment"
														className="absolute inset-0 cursor-pointer opacity-0"
														onChange={(e) => {
															const f = e.target.files?.[0];
															if (f)
																setPhotos((x) => ({
																	...x,
																	[s.id]: toPhoto(f),
																}));
															e.target.value = "";
														}}
														aria-label={`Add photo: ${s.label}`}
													/>
													{p ? (
														<img
															src={p.url}
															alt={s.label}
															className="absolute inset-0 size-full object-cover"
														/>
													) : (
														<>
															<Camera className="size-5 text-brand" />
															<span className="text-sm font-semibold">
																{s.label}
															</span>
														</>
													)}
												</label>
												{p && (
													<>
														<span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
															{s.label}
														</span>
														<button
															type="button"
															onClick={() =>
																setPhotos(({ [s.id]: _, ...rest }) => rest)
															}
															aria-label={`Remove ${s.label} photo`}
															className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/70 text-white"
														>
															<X className="size-3.5" />
														</button>
													</>
												)}
											</div>
										);
									})}
								</div>
								<div className="flex flex-wrap items-center gap-3">
									<label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border-strong px-4 text-sm font-semibold hover:border-foreground">
										<Plus className="size-4" /> Add more
										<input
											type="file"
											accept="image/*"
											multiple
											className="absolute inset-0 cursor-pointer opacity-0"
											onChange={(e) => {
												const files = [...(e.target.files ?? [])].slice(
													0,
													Math.max(0, 15 - photoCount),
												);
												setExtras((x) => [...x, ...files.map(toPhoto)]);
												e.target.value = "";
											}}
										/>
									</label>
									<span className="text-[13px] text-muted-foreground tabular-nums">
										{photoCount} of 15 photos
									</span>
									{extras.map((p, i) => (
										<span
											key={p.url}
											className="relative size-11 overflow-hidden rounded-lg"
										>
											<img
												src={p.url}
												alt={`Extra ${i + 1}`}
												className="size-full object-cover"
											/>
										</span>
									))}
								</div>
							</div>
						)}

						{current === "you" && (
							<div className="grid gap-5">
								<StepTitle
									title={
										mode === "trade"
											? "Where should we send your value?"
											: "Where should we send your offer?"
									}
									sub="Usually within one business day. No obligation."
								/>
								<div className="grid gap-4 sm:grid-cols-2">
									<Field id="sf-name" label="Name" error={errors.name}>
										<input
											id="sf-name"
											autoComplete="name"
											className={inputCls}
											value={name}
											onChange={(e) => setName(e.target.value)}
										/>
									</Field>
									<Field id="sf-phone" label="Phone" error={errors.phone}>
										<input
											id="sf-phone"
											type="tel"
											autoComplete="tel"
											className={inputCls}
											value={phone}
											onChange={(e) => setPhone(e.target.value)}
										/>
									</Field>
									<Field id="sf-email" label="Email" error={errors.email}>
										<input
											id="sf-email"
											type="email"
											autoComplete="email"
											className={inputCls}
											value={email}
											onChange={(e) => setEmail(e.target.value)}
										/>
									</Field>
									<Field
										id="sf-ask"
										label={
											mode === "trade"
												? "What do you hope to get? (optional)"
												: "Asking price (optional)"
										}
									>
										<input
											id="sf-ask"
											inputMode="numeric"
											className={cn(inputCls, "tabular-nums")}
											value={asking}
											onChange={(e) => setAsking(e.target.value)}
											placeholder="$"
										/>
									</Field>
								</div>
								<Field id="sf-notes" label="Anything else? (optional)">
									<textarea
										id="sf-notes"
										rows={3}
										className={cn(
											inputCls,
											"min-h-24 resize-y py-3.5 leading-normal",
										)}
										value={comments}
										onChange={(e) => setComments(e.target.value)}
										placeholder="Service history, recent work, upgrades…"
									/>
								</Field>
								<label className="flex cursor-pointer items-start gap-3 text-sm text-text-2">
									<input
										type="checkbox"
										className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
										checked={consent}
										onChange={(e) => setConsent(e.target.checked)}
									/>
									I agree to be contacted about my car.
								</label>
								{err("consent")}
								<label className="flex cursor-pointer items-start gap-3 text-sm text-text-2">
									<input
										type="checkbox"
										className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
										checked={sms}
										onChange={(e) => setSms(e.target.checked)}
									/>
									Text me my {mode === "trade" ? "value" : "offer"}. Msg &amp;
									data rates may apply. Reply STOP to opt out.
								</label>
							</div>
						)}
					</motion.div>
				</AnimatePresence>
			</div>

			<div className="sticky bottom-[calc(80px+env(safe-area-inset-bottom))] z-10 flex items-center justify-between gap-3 border-t bg-card px-6 py-4 sm:px-9 lg:bottom-0">
				{step > 0 ? (
					<Button
						type="button"
						variant="ghost"
						onClick={() => go(-1)}
						className="px-4"
					>
						<ArrowLeft /> Back
					</Button>
				) : (
					<span className="text-[13px] text-muted-foreground">
						Takes about two minutes
					</span>
				)}
				{current === "you" ? (
					<Button type="submit" disabled={submitting} className="min-w-[200px]">
						{submitting ? (
							<Loader2 className="animate-spin" />
						) : mode === "trade" ? (
							"Get my trade-in value"
						) : (
							"Get my offer"
						)}
					</Button>
				) : (
					<Button type="submit" className="min-w-[160px]">
						{current === "photos" && photoCount === 0
							? "Skip for now"
							: current === "want" && !target
								? "Not sure yet"
								: "Continue"}{" "}
						<ArrowRight />
					</Button>
				)}
			</div>
		</form>
	);
}

function StepTitle({ title, sub }: { title: string; sub: string }) {
	return (
		<div>
			<h2 className="text-[clamp(26px,2.6vw,34px)] font-semibold leading-tight tracking-[-0.03em]">
				{title}
			</h2>
			<p className="mt-2 max-w-[52ch] text-text-2">{sub}</p>
		</div>
	);
}

function Field({
	id,
	label,
	error,
	children,
}: {
	id: string;
	label: string;
	error?: string;
	children: React.ReactNode;
}) {
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-sm font-medium text-text-2">
				{label}
			</label>
			{children}
			{error && (
				<span className="text-[13px] text-red-400 light:text-red-700">
					{error}
				</span>
			)}
		</div>
	);
}

function PickTarget({
	vehicles,
	target,
	onPick,
}: {
	vehicles: Vehicle[];
	target: Vehicle | null;
	onPick: (v: Vehicle | null) => void;
}) {
	const [q, setQ] = useState("");
	const list = useMemo(() => {
		const t = q.trim().toLowerCase();
		const out = t
			? vehicles.filter((v) =>
					`${v.fullTitle} ${v.body} ${v.category}`.toLowerCase().includes(t),
				)
			: vehicles;
		return out.slice(0, 9);
	}, [q, vehicles]);
	return (
		<div className="grid gap-6">
			<StepTitle
				title="Which car are you trading up to?"
				sub="Pick one now or skip. Your trade value comes off its price."
			/>
			<label className="relative block">
				<span className="sr-only">Search our cars</span>
				<Search className="pointer-events-none absolute top-1/2 left-4.5 size-[18px] -translate-y-1/2 text-muted-foreground" />
				<input
					type="search"
					value={q}
					onChange={(e) => setQ(e.target.value)}
					placeholder="Search our cars"
					className={cn(inputCls, "rounded-full pl-12")}
				/>
			</label>
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{list.map((v) => (
					<button
						key={v.id}
						type="button"
						aria-pressed={target?.id === v.id}
						onClick={() => onPick(target?.id === v.id ? null : v)}
						className="group relative rounded-2xl p-1.5 text-left ring-1 ring-border transition-[box-shadow] hover:ring-border-strong aria-pressed:ring-2 aria-pressed:ring-brand"
					>
						<VehiclePhoto
							photo={v.photos[0]}
							alt=""
							className="rounded-xl"
							sizes="220px"
						/>
						<p className="mt-2 truncate px-1 text-sm font-semibold">
							{v.title}
						</p>
						<p className="px-1 pb-1 text-[13px] text-muted-foreground tabular-nums">
							{money(v.price)}
						</p>
						{target?.id === v.id && (
							<span className="absolute top-3 right-3 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
								<Check className="size-3.5" />
							</span>
						)}
					</button>
				))}
			</div>
		</div>
	);
}

function SellResult({
	yourCar,
	yourPhoto,
	mileage,
	name,
	reference,
}: {
	yourCar: string;
	yourPhoto?: string;
	mileage: string;
	name: string;
	reference: string;
}) {
	return (
		<div className="overflow-hidden rounded-[28px] border bg-card shadow-card">
			<div className="grid gap-8 p-7 sm:p-10 md:grid-cols-[1fr_1.1fr] md:items-center">
				<div>
					<span className="mb-5 grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
						<Check className="size-6" />
					</span>
					<h2 className="text-[clamp(28px,3vw,40px)] font-semibold leading-tight tracking-[-0.03em]">
						Thanks, {name.split(" ")[0]}. Your offer is on its way.
					</h2>
					<p className="mt-3 text-text-2">
						We'll review your {yourCar} and send a real number, usually within
						one business day.
					</p>
					<p className="mt-4 text-xs text-muted-foreground">
						Reference {reference}
					</p>
				</div>
				<CarTile
					title={yourCar}
					sub={
						mileage
							? `${Number(mileage.replace(/\D/g, "")).toLocaleString("en-US")} mi`
							: "Your car"
					}
					photo={yourPhoto}
				/>
			</div>
			<div className="border-t px-7 py-5 sm:px-10">
				<Button asChild variant="outline">
					<Link to="/inventory">Browse inventory while you wait</Link>
				</Button>
			</div>
		</div>
	);
}

function TradeResult({
	yourCar,
	yourPhoto,
	target,
	name,
	reference,
}: {
	yourCar: string;
	yourPhoto?: string;
	target: Vehicle | null;
	name: string;
	reference: string;
}) {
	return (
		<div className="overflow-hidden rounded-[28px] border bg-card shadow-card">
			<div className="p-7 sm:p-10">
				<p className="kicker">Trade-in received · {reference}</p>
				<h2 className="mt-3 text-[clamp(28px,3vw,40px)] font-semibold leading-tight tracking-[-0.03em]">
					Nice choice, {name.split(" ")[0]}.
				</h2>
				<div className="mt-8 grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
					<CarTile title={yourCar} sub="Your trade" photo={yourPhoto} />
					<span className="grid size-12 place-items-center justify-self-center rounded-full bg-primary text-primary-foreground sm:rotate-0">
						<ArrowRight className="size-5 rotate-90 sm:rotate-0" />
					</span>
					{target ? (
						<div>
							<div className="overflow-hidden rounded-2xl ring-1 ring-border">
								<VehiclePhoto
									photo={target.photos[0]}
									alt={target.fullTitle}
									sizes="400px"
								/>
							</div>
							<p className="mt-3 font-semibold">{target.title}</p>
							<p className="text-sm text-muted-foreground tabular-nums">
								{money(target.price)}
							</p>
						</div>
					) : (
						<CarTile title="Your next car" sub="Pick one any time" />
					)}
				</div>
				{target && (
					<div className="mt-8 grid gap-1 rounded-2xl bg-surface-inset p-5 text-[15px] tabular-nums sm:grid-cols-3 sm:gap-6">
						<p>
							<span className="block text-[13px] text-muted-foreground">
								{target.title}
							</span>
							{money(target.price)}
						</p>
						<p>
							<span className="block text-[13px] text-muted-foreground">
								Minus your trade value
							</span>
							– we'll send it within 1 business day
						</p>
						<p>
							<span className="block text-[13px] text-muted-foreground">
								Sales tax
							</span>
							Generally only on the difference in WA
						</p>
					</div>
				)}
			</div>
			<div className="flex flex-wrap gap-3 border-t px-7 py-5 sm:px-10">
				{target ? (
					<>
						<Button asChild>
							<Link
								to="/vehicle/$slug"
								params={{ slug: target.slug }}
								hash="test-drive"
							>
								Book a test drive
							</Link>
						</Button>
						<Button asChild variant="outline">
							<Link to="/inventory" search={{ v: target.slug }}>
								See the {target.model}
							</Link>
						</Button>
					</>
				) : (
					<Button asChild variant="outline">
						<Link to="/inventory">Browse inventory</Link>
					</Button>
				)}
			</div>
		</div>
	);
}

function CarTile({
	title,
	sub,
	photo,
}: {
	title: string;
	sub: string;
	photo?: string;
}) {
	return (
		<div>
			<div className="grid aspect-[3/2] place-items-center overflow-hidden rounded-2xl bg-shot ring-1 ring-border">
				{photo ? (
					<img src={photo} alt={title} className="size-full object-cover" />
				) : (
					<Camera className="size-7 text-muted-foreground" />
				)}
			</div>
			<p className="mt-3 truncate font-semibold">{title}</p>
			<p className="text-sm text-muted-foreground">{sub}</p>
		</div>
	);
}
