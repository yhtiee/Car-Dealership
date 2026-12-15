import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	ArrowLeft,
	ArrowRight,
	Camera,
	Check,
	ImagePlus,
	Loader2,
	Phone,
	RotateCw,
	Search,
	X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { inputCls } from "#/components/leads/lead-form";
import { MarketingConsents } from "#/components/leads/marketing-consents";
import {
	HoneypotField,
	leadSubmitErrorMessage,
	TurnstileWidget,
	useSpamGuard,
} from "#/components/leads/turnstile-widget";
import { Button } from "#/components/ui/button";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { useDealer } from "#/lib/dealer";
import { digitsOnly, groupThousands, money } from "#/lib/format";
import { getLeadAttribution } from "#/lib/lead-attribution";
import {
	containsSensitiveFinancialInfo,
	leadSchema,
	MAX_LEAD_PHOTOS,
	SENSITIVE_MSG,
	type TITLE_HOLDER_OPTIONS,
	type TITLE_STATUS_OPTIONS,
} from "#/lib/leads";
import { shrinkPhoto, UnreadablePhotoError } from "#/lib/photo-resize";
import { disclosures } from "#/lib/site";
import { uploadFileWithProgress } from "#/lib/upload";
import {
	decodeVinNhtsa,
	isVinFormat,
	normaliseVin,
	vinCheckDigitValid,
} from "#/lib/vin";
import { createLeadPhotoUploadFn, submitLead } from "#/server/leads.functions";
import type { Vehicle } from "#/types/vehicle";

type Mode = "sell" | "trade";
type StepId = "want" | "car" | "photos" | "you";
type Condition = "excellent" | "good" | "fair" | "rough";
type ContactPref = "call" | "text" | "email";

const STEP_TITLE: Record<StepId, string> = {
	want: "Your next car",
	car: "Your car",
	photos: "Photos",
	you: "Your details",
};
const CONDITIONS: { id: Condition; label: string; hint: string }[] = [
	{ id: "excellent", label: "Excellent", hint: "Looks and drives like new" },
	{ id: "good", label: "Good", hint: "Normal wear, no problems" },
	{ id: "fair", label: "Fair", hint: "Needs some work" },
	{ id: "rough", label: "Rough", hint: "Needs a lot of work or doesn't run" },
];
const FLAGS = [
	"Been in an accident",
	"Warning lights on",
	"Mechanical problems",
	"Only one key",
	"Modified",
];
type TitleStatusOption = (typeof TITLE_STATUS_OPTIONS)[number];
type TitleHolderOption = (typeof TITLE_HOLDER_OPTIONS)[number];
const TITLE_CHOICES: { id: TitleStatusOption; label: string }[] = [
	{ id: "clean", label: "Clean" },
	{ id: "rebuilt", label: "Rebuilt" },
	{ id: "salvage", label: "Salvage" },
	{ id: "other", label: "Other brand" },
	{ id: "not_sure", label: "Not sure" },
];
const TITLE_HOLDER_CHOICES: { id: TitleHolderOption; label: string }[] = [
	{ id: "me", label: "Title is in my name" },
	{ id: "other", label: "Title is in someone else's name" },
];
const CHIP =
	"inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong px-4 text-[15px] font-medium text-text-2 transition-colors hover:border-foreground has-[:checked]:border-foreground has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-soft";
const CONTACT_PREFS: { id: ContactPref; label: string }[] = [
	{ id: "call", label: "Call" },
	{ id: "text", label: "Text" },
	{ id: "email", label: "Email" },
];
const SUGGESTED_SHOTS = [
	"Front",
	"Back",
	"Both sides",
	"Inside (front seats)",
	"Dashboard showing the mileage",
	"Any damage",
];
const MAKES = [
	"Acura",
	"Audi",
	"BMW",
	"Buick",
	"Cadillac",
	"Chevrolet",
	"Chrysler",
	"Dodge",
	"Ford",
	"GMC",
	"Honda",
	"Hyundai",
	"Infiniti",
	"Jeep",
	"Kia",
	"Land Rover",
	"Lexus",
	"Lincoln",
	"Mazda",
	"Mercedes-Benz",
	"Mini",
	"Mitsubishi",
	"Nissan",
	"Porsche",
	"Ram",
	"Subaru",
	"Tesla",
	"Toyota",
	"Volkswagen",
	"Volvo",
];
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from(
	{ length: THIS_YEAR + 2 - 1950 },
	(_, i) => THIS_YEAR + 1 - i,
);

/** "MERCEDES-BENZ" → "Mercedes-Benz", "BMW" stays "BMW" (known makes win). */
function niceMake(raw: string): string {
	const known = MAKES.find((m) => m.toLowerCase() === raw.toLowerCase());
	if (known) return known;
	return raw.toLowerCase().replace(/(^|[\s-])\w/g, (c) => c.toUpperCase());
}

type PhotoStatus = "queued" | "working" | "done" | "error";
interface UploadPhoto {
	id: string;
	file: File;
	preview: string;
	status: PhotoStatus;
	progress: number;
	path?: string;
	error?: string;
}

/** Text answers kept for the browser tab, so a reload doesn't lose them. */
interface Draft {
	draftId: string;
	targetStock?: string;
	vin: string;
	year: string;
	make: string;
	model: string;
	mileage: string;
	condition: Condition | null;
	flags: string[];
	titleStatus: TitleStatusOption | null;
	titleHolder: TitleHolderOption | null;
	hasLoan: boolean | null;
	payoff: string;
	lender: string;
	name: string;
	phone: string;
	email: string;
	pref: ContactPref;
	asking: string;
	comments: string;
	sms: boolean;
	mEmail: boolean;
	mSms: boolean;
}

const newId = () =>
	typeof crypto !== "undefined" && "randomUUID" in crypto
		? crypto.randomUUID()
		: "00000000-0000-4000-8000-000000000000".replace(/0/g, () =>
				Math.floor(Math.random() * 16).toString(16),
			);

/**
 * Sell / trade-in form (PRD §7.6), built for phones first:
 * one short step at a time, big targets, plain words, and photos that really upload
 * (shrunk on the device, stored privately for the dealership).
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
			? ["want", "car", "photos", "you"]
			: ["car", "photos", "you"];
	const storageKey = `ar_${mode}_draft_v1`;

	const [step, setStep] = useState(0);
	const [dir, setDir] = useState(1);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const [done, setDone] = useState<string | null>(null);

	const [draftId, setDraftId] = useState("");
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
	const [titleStatus, setTitleStatus] = useState<TitleStatusOption | null>(
		null,
	);
	const [titleHolder, setTitleHolder] = useState<TitleHolderOption | null>(
		null,
	);
	const [hasLoan, setHasLoan] = useState<boolean | null>(null);
	const [payoff, setPayoff] = useState("");
	const [lender, setLender] = useState("");
	const [mEmail, setMEmail] = useState(false);
	const [mSms, setMSms] = useState(false);
	const [photos, setPhotos] = useState<UploadPhoto[]>([]);
	const [name, setName] = useState("");
	const [phone, setPhone] = useState("");
	const [email, setEmail] = useState("");
	const [pref, setPref] = useState<ContactPref>("call");
	const [asking, setAsking] = useState("");
	const [comments, setComments] = useState("");
	const [sms, setSms] = useState(false);
	const spam = useSpamGuard();

	const formRef = useRef<HTMLFormElement>(null);
	const restored = useRef(false);
	const lastDecodedVin = useRef("");
	const current = steps[step];

	// Restore a saved draft once, after hydration.
	useEffect(() => {
		let saved: Partial<Draft> | null = null;
		try {
			const raw = window.sessionStorage.getItem(storageKey);
			saved = raw ? (JSON.parse(raw) as Partial<Draft>) : null;
		} catch {
			saved = null;
		}
		setDraftId(saved?.draftId || newId());
		if (saved) {
			if (!initialStock && saved.targetStock) {
				setTarget(vehicles.find((v) => v.stock === saved.targetStock) ?? null);
			}
			setVin(saved.vin ?? "");
			lastDecodedVin.current = saved.vin ?? "";
			setYear(saved.year ?? "");
			setMake(saved.make ?? "");
			setModel(saved.model ?? "");
			setMileage(saved.mileage ?? "");
			setCondition(saved.condition ?? null);
			setFlags(saved.flags ?? []);
			setTitleStatus(saved.titleStatus ?? null);
			setTitleHolder(saved.titleHolder ?? null);
			setHasLoan(saved.hasLoan ?? null);
			setPayoff(saved.payoff ?? "");
			setLender(saved.lender ?? "");
			setName(saved.name ?? "");
			setPhone(saved.phone ?? "");
			setEmail(saved.email ?? "");
			setPref(saved.pref ?? "call");
			setAsking(saved.asking ?? "");
			setComments(saved.comments ?? "");
			setSms(saved.sms ?? false);
			setMEmail(saved.mEmail ?? false);
			setMSms(saved.mSms ?? false);
		}
		restored.current = true;
	}, [storageKey, initialStock, vehicles]);

	// Save the draft as they type.
	useEffect(() => {
		if (!restored.current || done) return;
		const draft: Draft = {
			draftId,
			targetStock: target?.stock,
			vin,
			year,
			make,
			model,
			mileage,
			condition,
			flags,
			titleStatus,
			titleHolder,
			hasLoan,
			payoff,
			lender,
			name,
			phone,
			email,
			pref,
			asking,
			comments,
			sms,
			mEmail,
			mSms,
		};
		try {
			window.sessionStorage.setItem(storageKey, JSON.stringify(draft));
		} catch {
			// Storage can be unavailable (private mode); the form still works.
		}
	}, [
		storageKey,
		done,
		draftId,
		target,
		vin,
		year,
		make,
		model,
		mileage,
		condition,
		flags,
		titleStatus,
		titleHolder,
		hasLoan,
		payoff,
		lender,
		name,
		phone,
		email,
		pref,
		asking,
		comments,
		sms,
		mEmail,
		mSms,
	]);

	// Free photo previews when leaving the page.
	const photosRef = useRef(photos);
	photosRef.current = photos;
	useEffect(
		() => () => {
			for (const p of photosRef.current) URL.revokeObjectURL(p.preview);
		},
		[],
	);

	// Decode the VIN as soon as 17 valid characters are in.
	useEffect(() => {
		if (!isVinFormat(vin) || vin === lastDecodedVin.current) return;
		lastDecodedVin.current = vin;
		let cancelled = false;
		setDecoding(true);
		setDecoded(null);
		decodeVinNhtsa(vin)
			.then((d) => {
				if (cancelled) return;
				if (!d || (!d.make && !d.model)) {
					setErrors((e) => ({
						...e,
						vin: "We couldn't look up that VIN. Check it, or just fill in the details below.",
					}));
					return;
				}
				if (d.year) setYear(String(d.year));
				if (d.make) setMake(niceMake(d.make));
				if (d.model) setModel([d.model, d.trim].filter(Boolean).join(" "));
				setDecoded(
					[d.year, d.make && niceMake(d.make), d.model, d.trim]
						.filter(Boolean)
						.join(" "),
				);
				setErrors(
					({ vin: _v, year: _y, make: _m, model: _mo, ...rest }) => rest,
				);
			})
			.catch(() => {
				if (!cancelled)
					setErrors((e) => ({
						...e,
						vin: "We couldn't look up that VIN right now. Please fill in the details below.",
					}));
			})
			.finally(() => {
				if (!cancelled) setDecoding(false);
			});
		return () => {
			cancelled = true;
		};
	}, [vin]);

	/* ---------- Photos: shrink, then upload, two at a time ---------- */

	const patchPhoto = (id: string, patch: Partial<UploadPhoto>) =>
		setPhotos((list) =>
			list.map((p) => (p.id === id ? { ...p, ...patch } : p)),
		);

	const uploadOne = async (photo: UploadPhoto) => {
		try {
			const blob = await shrinkPhoto(photo.file);
			const mimeType = (
				["image/jpeg", "image/png", "image/webp"].includes(blob.type)
					? blob.type
					: "image/jpeg"
			) as "image/jpeg" | "image/png" | "image/webp";
			const { signedUrl, path } = await createLeadPhotoUploadFn({
				data: { draftId, mimeType, sizeBytes: blob.size },
			});
			await uploadFileWithProgress(signedUrl, blob, (progress) =>
				patchPhoto(photo.id, { progress }),
			);
			patchPhoto(photo.id, { status: "done", progress: 100, path });
		} catch (err) {
			patchPhoto(photo.id, {
				status: "error",
				error:
					err instanceof UnreadablePhotoError
						? err.message
						: err instanceof Error && /up to|Too many/.test(err.message)
							? err.message
							: "Didn't upload. Tap to try again.",
			});
		}
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: uploadOne only uses stable setters and draftId.
	useEffect(() => {
		if (!draftId) return;
		const active = photos.filter((p) => p.status === "working").length;
		const next = photos
			.filter((p) => p.status === "queued")
			.slice(0, Math.max(0, 2 - active));
		if (next.length === 0) return;
		setPhotos((list) =>
			list.map((p) =>
				next.some((n) => n.id === p.id)
					? { ...p, status: "working", progress: 0, error: undefined }
					: p,
			),
		);
		for (const p of next) void uploadOne(p);
	}, [photos, draftId]);

	const addPhotos = (files: FileList | null) => {
		const list = [...(files ?? [])].filter(
			(f) => f.type.startsWith("image/") || f.name.match(/\.(heic|heif)$/i),
		);
		const room = MAX_LEAD_PHOTOS - photos.length;
		if (list.length > room) {
			toast.message(`You can add up to ${MAX_LEAD_PHOTOS} photos.`);
		}
		const added = list.slice(0, Math.max(0, room)).map(
			(file): UploadPhoto => ({
				id: newId(),
				file,
				preview: URL.createObjectURL(file),
				status: "queued",
				progress: 0,
			}),
		);
		if (added.length) setPhotos((p) => [...p, ...added]);
	};

	const removePhoto = (id: string) =>
		setPhotos((list) => {
			const gone = list.find((p) => p.id === id);
			if (gone) URL.revokeObjectURL(gone.preview);
			return list.filter((p) => p.id !== id);
		});

	const uploading = photos.filter(
		(p) => p.status === "queued" || p.status === "working",
	).length;
	const uploaded = photos.filter((p) => p.status === "done");
	const failed = photos.filter((p) => p.status === "error").length;

	/* ---------- Steps ---------- */

	const validate = (id: StepId): Record<string, string> => {
		const e: Record<string, string> = {};
		if (id === "car") {
			if (vin && !isVinFormat(vin))
				e.vin = "A VIN has 17 letters and numbers. Fix it or clear the box.";
			if (!year) e.year = "Choose the year.";
			if (!make.trim()) e.make = "Enter the make, e.g. Toyota.";
			if (!model.trim()) e.model = "Enter the model, e.g. Camry.";
			if (!digitsOnly(mileage) || Number(digitsOnly(mileage)) <= 0)
				e.mileage = "Enter the mileage.";
			if (!condition) e.condition = "Choose the closest match.";
			if (!titleStatus) e.titleStatus = "Choose the title status, or Not sure.";
			if (hasLoan === null) e.hasLoan = "Let us know if there's a loan on it.";
			if (hasLoan && containsSensitiveFinancialInfo(lender))
				e.lender = "Just the lender's name, please. No account numbers.";
		}
		if (id === "you") {
			if (containsSensitiveFinancialInfo(comments)) e.comments = SENSITIVE_MSG;
			if (name.trim().length < 2) e.name = "Enter your name.";
			if (digitsOnly(phone).length < 10)
				e.phone = "Enter a 10-digit phone number.";
			if (!/^\S+@\S+\.\S+$/.test(email.trim()))
				e.email = "Enter an email address like name@example.com.";
		}
		return e;
	};

	/** Show errors and move the cursor to the first problem. */
	const showErrors = (e: Record<string, string>) => {
		setErrors(e);
		const first = Object.keys(e)[0];
		if (!first) return;
		requestAnimationFrame(() => {
			const el = document.getElementById(`sf-${first}`);
			el?.scrollIntoView({ behavior: "smooth", block: "center" });
			el?.focus({ preventScroll: true });
		});
	};

	const scrollToTop = () =>
		requestAnimationFrame(() => {
			const el = formRef.current;
			if (!el) return;
			const top = el.getBoundingClientRect().top;
			if (top < 64 || top > window.innerHeight * 0.35)
				el.scrollIntoView({ behavior: "smooth", block: "start" });
		});

	const go = (d: number) => {
		if (d > 0) {
			const e = validate(current);
			if (Object.keys(e).length) return showErrors(e);
			if (current === "photos" && uploading > 0) return;
		}
		setErrors({});
		setDir(d);
		setStep((s) => Math.max(0, Math.min(steps.length - 1, s + d)));
		scrollToTop();
	};

	const submit = async () => {
		const e = validate("you");
		if (Object.keys(e).length) return showErrors(e);
		if (uploading > 0) {
			toast.message("Hang on, your photos are still uploading.");
			return;
		}
		if (spam.turnstileConfigured && !spam.turnstileToken && !spam.website) {
			toast.error("Please complete the security check before sending.");
			return;
		}
		setSubmitting(true);
		try {
			const payload = leadSchema.parse({
				type: mode,
				name: name.trim(),
				phone,
				email: email.trim(),
				contactPreference: pref,
				message: comments,
				consent: true,
				smsConsent: sms,
				marketingEmailConsent: mEmail,
				marketingSmsConsent: mSms,
				stock: target?.stock,
				customerVehicle: {
					vin: vin || undefined,
					year,
					make: make.trim(),
					model: model.trim(),
					mileage: digitsOnly(mileage),
					condition: condition ?? "good",
					flags,
					titleStatus: titleStatus ?? undefined,
					titleHolder: hasLoan ? "lender" : (titleHolder ?? undefined),
					hasLoan: hasLoan ?? undefined,
					payoffAmount: hasLoan ? digitsOnly(payoff) || undefined : undefined,
					lenderName: hasLoan ? lender.trim() || undefined : undefined,
					askingPrice: digitsOnly(asking) || undefined,
					photoCount: uploaded.length,
					photos: uploaded.flatMap((p) => (p.path ? [p.path] : [])),
				},
				...spam.getPayload(),
			});
			const res = await submitLead({
				data: { ...payload, attribution: getLeadAttribution() },
			});
			try {
				window.sessionStorage.removeItem(storageKey);
			} catch {
				// ignore
			}
			setDone(res.reference);
			formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
		} catch (err) {
			spam.resetTurnstile();
			toast.error(leadSubmitErrorMessage(err));
		} finally {
			setSubmitting(false);
		}
	};

	const yourCar = `${year} ${make} ${model}`.trim();

	if (done) {
		return (
			<Done
				mode={mode}
				name={name}
				reference={done}
				yourCar={yourCar}
				mileage={mileage}
				photo={uploaded[0]?.preview ?? photos[0]?.preview}
				target={target}
			/>
		);
	}

	const fieldProps = (key: string) => ({
		id: `sf-${key}`,
		"aria-invalid": errors[key] ? true : undefined,
		"aria-describedby": errors[key] ? `sf-${key}-error` : undefined,
	});
	const label = "text-[15px] font-medium";
	const optional = (
		<span className="font-normal text-muted-foreground"> (optional)</span>
	);

	return (
		<form
			ref={formRef}
			noValidate
			onSubmit={(e) => {
				e.preventDefault();
				if (current === "you") void submit();
				else go(1);
			}}
			className="scroll-mt-[calc(var(--hdr-h)+16px)] overflow-clip rounded-2xl border bg-card shadow-card"
		>
			{/* Progress: "Step 2 of 3 · Photos" */}
			<div className="border-b px-5 pt-5 pb-4 sm:px-9">
				<p className="text-sm text-muted-foreground" aria-live="polite">
					Step {step + 1} of {steps.length}
					<span aria-hidden> · </span>
					<span className="font-semibold text-foreground">
						{STEP_TITLE[current]}
					</span>
				</p>
				<div
					className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--range-track)]"
					aria-hidden
				>
					<motion.div
						className="h-full bg-primary"
						animate={{ width: `${((step + 1) / steps.length) * 100}%` }}
						transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
					/>
				</div>
			</div>

			<div className="px-5 py-7 sm:px-9 sm:py-9">
				<AnimatePresence mode="wait" initial={false} custom={dir}>
					<motion.div
						key={current}
						custom={dir}
						initial={{ opacity: 0, x: dir * 20 }}
						animate={{ opacity: 1, x: 0 }}
						exit={{ opacity: 0, x: dir * -20 }}
						transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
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
									title="Tell us about your car"
									sub="Have your VIN? Type it in and we'll fill in the rest for you."
								/>

								<div className="grid gap-2">
									<label htmlFor="sf-vin" className={label}>
										VIN{optional}
									</label>
									<div className="relative">
										<input
											{...fieldProps("vin")}
											value={vin}
											onChange={(e) => {
												setVin(normaliseVin(e.target.value).slice(0, 17));
												setDecoded(null);
												if (errors.vin)
													setErrors(({ vin: _v, ...rest }) => rest);
											}}
											placeholder="17 letters and numbers"
											spellCheck={false}
											autoCapitalize="characters"
											autoComplete="off"
											className={cn(inputCls, "pr-12 uppercase tracking-wider")}
										/>
										{decoding && (
											<Loader2 className="absolute top-1/2 right-4 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
										)}
									</div>
									{decoded && (
										<p className="flex items-center gap-2 text-[15px] font-semibold text-success">
											<Check className="size-4 flex-none" /> Found it: {decoded}
										</p>
									)}
									{decoded && !vinCheckDigitValid(vin) && (
										<p className="text-sm text-muted-foreground">
											Please double-check the VIN; one character may be off.
										</p>
									)}
									<FieldError id="vin" error={errors.vin} />
									<details className="group text-sm text-text-2">
										<summary className="w-fit cursor-pointer font-medium text-foreground underline decoration-border-strong underline-offset-4">
											Where do I find my VIN?
										</summary>
										<ul className="mt-2 list-disc space-y-1 pl-5">
											<li>
												On the dashboard, driver's side: look through the
												windshield.
											</li>
											<li>On the driver's door frame (open the door).</li>
											<li>On your registration or insurance card.</li>
										</ul>
									</details>
								</div>

								<div className="grid gap-4 sm:grid-cols-2">
									<div className="grid gap-1.5">
										<label htmlFor="sf-year" className={label}>
											Year
										</label>
										<select
											{...fieldProps("year")}
											value={year}
											onChange={(e) => setYear(e.target.value)}
											className={cn(
												inputCls,
												"cursor-pointer appearance-none bg-[length:18px] bg-[right_14px_center] bg-no-repeat pr-10",
												!year && "text-placeholder",
											)}
											style={{
												backgroundImage:
													"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
											}}
										>
											<option value="">Choose year</option>
											{YEARS.map((y) => (
												<option key={y} value={String(y)}>
													{y}
												</option>
											))}
										</select>
										<FieldError id="year" error={errors.year} />
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-make" className={label}>
											Make
										</label>
										<input
											{...fieldProps("make")}
											list="sf-makes"
											autoCapitalize="words"
											autoComplete="off"
											placeholder="e.g. Toyota"
											className={inputCls}
											value={make}
											onChange={(e) => setMake(e.target.value)}
										/>
										<datalist id="sf-makes">
											{MAKES.map((m) => (
												<option key={m} value={m} />
											))}
										</datalist>
										<FieldError id="make" error={errors.make} />
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-model" className={label}>
											Model
										</label>
										<input
											{...fieldProps("model")}
											autoCapitalize="words"
											autoComplete="off"
											className={inputCls}
											value={model}
											onChange={(e) => setModel(e.target.value)}
											placeholder="e.g. Camry SE"
										/>
										<FieldError id="model" error={errors.model} />
									</div>
									<div className="grid gap-1.5">
										<label htmlFor="sf-mileage" className={label}>
											Mileage
										</label>
										<div className="relative">
											<input
												{...fieldProps("mileage")}
												inputMode="numeric"
												autoComplete="off"
												className={cn(inputCls, "pr-16 tabular-nums")}
												value={mileage}
												onChange={(e) =>
													setMileage(groupThousands(e.target.value))
												}
												placeholder="e.g. 48,000"
											/>
											<span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground">
												miles
											</span>
										</div>
										<FieldError id="mileage" error={errors.mileage} />
									</div>
								</div>

								<fieldset className="grid gap-2.5">
									<legend className={cn(label, "mb-2.5")}>
										What condition is it in?
									</legend>
									<div className="grid gap-2.5 sm:grid-cols-2">
										{CONDITIONS.map((c, i) => (
											<label
												key={c.id}
												className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border-strong p-4 transition-colors hover:border-foreground has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-soft"
											>
												<input
													type="radio"
													name="condition"
													id={i === 0 ? "sf-condition" : undefined}
													value={c.id}
													checked={condition === c.id}
													onChange={() => setCondition(c.id)}
													aria-describedby={
														errors.condition ? "sf-condition-error" : undefined
													}
													className="mt-1 size-5 flex-none accent-[var(--primary)]"
												/>
												<span className="grid gap-0.5">
													<b className="text-base">{c.label}</b>
													<span className="text-sm text-muted-foreground">
														{c.hint}
													</span>
												</span>
											</label>
										))}
									</div>
									<FieldError id="condition" error={errors.condition} />
								</fieldset>

								<fieldset className="grid gap-2.5">
									<legend className={cn(label, "mb-2.5")}>
										What does the title say?
									</legend>
									<div className="flex flex-wrap gap-2">
										{TITLE_CHOICES.map((t, i) => (
											<label key={t.id} className={CHIP}>
												<input
													type="radio"
													name="titleStatus"
													id={i === 0 ? "sf-titleStatus" : undefined}
													className="sr-only"
													checked={titleStatus === t.id}
													onChange={() => setTitleStatus(t.id)}
												/>
												{titleStatus === t.id && <Check className="size-4" />}
												{t.label}
											</label>
										))}
									</div>
									<FieldError id="titleStatus" error={errors.titleStatus} />
								</fieldset>

								<fieldset className="grid gap-2.5">
									<legend className={cn(label, "mb-2.5")}>
										Is there a loan on the car?
									</legend>
									<div className="flex flex-wrap gap-2">
										{(
											[
												[true, "Yes, I still owe on it"],
												[false, "No, it's paid off"],
											] as const
										).map(([val, text], i) => (
											<label key={text} className={CHIP}>
												<input
													type="radio"
													name="hasLoan"
													id={i === 0 ? "sf-hasLoan" : undefined}
													className="sr-only"
													checked={hasLoan === val}
													onChange={() => setHasLoan(val)}
												/>
												{hasLoan === val && <Check className="size-4" />}
												{text}
											</label>
										))}
									</div>
									<FieldError id="hasLoan" error={errors.hasLoan} />
									{hasLoan === true && (
										<div className="mt-2 grid gap-4 sm:grid-cols-2">
											<div className="grid gap-1.5">
												<label htmlFor="sf-payoff" className={label}>
													Approximate payoff{optional}
												</label>
												<input
													{...fieldProps("payoff")}
													inputMode="numeric"
													autoComplete="off"
													className={cn(inputCls, "tabular-nums")}
													value={payoff}
													onChange={(e) =>
														setPayoff(groupThousands(e.target.value))
													}
													placeholder="e.g. 8,500"
												/>
											</div>
											<div className="grid gap-1.5">
												<label htmlFor="sf-lender" className={label}>
													Lender name{optional}
												</label>
												<input
													{...fieldProps("lender")}
													autoComplete="off"
													maxLength={80}
													className={inputCls}
													value={lender}
													onChange={(e) => setLender(e.target.value)}
													placeholder="e.g. Boeing Employees' Credit Union"
												/>
												<FieldError id="lender" error={errors.lender} />
											</div>
											<p className="text-sm text-muted-foreground sm:col-span-2">
												Just the name and a rough amount. Please don&apos;t
												enter account numbers: we confirm the exact payoff with
												your lender later, with your permission.
											</p>
										</div>
									)}
									{hasLoan === false && (
										<div className="mt-2 flex flex-wrap gap-2">
											{TITLE_HOLDER_CHOICES.map((t) => (
												<label key={t.id} className={CHIP}>
													<input
														type="radio"
														name="titleHolder"
														className="sr-only"
														checked={titleHolder === t.id}
														onChange={() => setTitleHolder(t.id)}
													/>
													{titleHolder === t.id && <Check className="size-4" />}
													{t.label}
												</label>
											))}
										</div>
									)}
								</fieldset>

								<fieldset>
									<legend className={cn(label, "mb-1")}>
										Anything we should know?{optional}
									</legend>
									<p className="mb-3 text-sm text-muted-foreground">
										Tick any that apply.
									</p>
									<div className="flex flex-wrap gap-2">
										{FLAGS.map((f) => (
											<label
												key={f}
												className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border-strong px-4 text-[15px] font-medium text-text-2 transition-colors hover:border-foreground has-[:checked]:border-foreground has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-soft"
											>
												<input
													type="checkbox"
													className="sr-only"
													checked={flags.includes(f)}
													onChange={() =>
														setFlags((x) =>
															x.includes(f)
																? x.filter((y) => y !== f)
																: [...x, f],
														)
													}
												/>
												{flags.includes(f) && <Check className="size-4" />}
												{f}
											</label>
										))}
									</div>
								</fieldset>
							</div>
						)}

						{current === "photos" && (
							<div className="grid gap-6">
								<StepTitle
									title="Add some photos"
									sub="Optional, but photos help us give you a better, faster offer. Your photos are only seen by our team."
								/>

								{photos.length < MAX_LEAD_PHOTOS && (
									<label className="relative flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-strong px-4 py-6 text-center transition-colors hover:border-brand hover:bg-brand-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-soft">
										<ImagePlus className="size-8 text-brand" />
										<span className="text-lg font-semibold">
											Take or choose photos
										</span>
										<span className="text-sm text-muted-foreground">
											You can pick several at once
										</span>
										<input
											id="sf-photos"
											type="file"
											accept="image/*"
											multiple
											className="sr-only"
											onChange={(e) => {
												addPhotos(e.target.files);
												e.target.value = "";
											}}
										/>
									</label>
								)}

								{photos.length > 0 && (
									<div>
										<p className="mb-2 text-sm text-muted-foreground tabular-nums">
											{photos.length} of {MAX_LEAD_PHOTOS} photos
											{uploading > 0 && ` · uploading ${uploading}…`}
										</p>
										<ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
											{photos.map((p, i) => (
												<li
													key={p.id}
													className="relative aspect-square overflow-hidden rounded-xl bg-shot ring-1 ring-border"
												>
													<img
														src={p.preview}
														alt={`Your car, ${i + 1} of ${photos.length}`}
														className={cn(
															"size-full object-cover",
															p.status !== "done" && "opacity-60",
														)}
													/>
													{(p.status === "queued" ||
														p.status === "working") && (
														<span className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-black/50">
															<span
																className="block h-full bg-white transition-[width]"
																style={{ width: `${p.progress}%` }}
															/>
														</span>
													)}
													{p.status === "done" && (
														<span className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-success text-white">
															<Check className="size-3.5" />
															<span className="sr-only">Uploaded</span>
														</span>
													)}
													{p.status === "error" && (
														<button
															type="button"
															onClick={() =>
																patchPhoto(p.id, {
																	status: "queued",
																	error: undefined,
																})
															}
															className="absolute inset-0 grid place-content-center justify-items-center gap-1 bg-black/60 p-1 text-center text-xs font-semibold text-white"
														>
															<RotateCw className="size-5" />
															{p.error ?? "Try again"}
														</button>
													)}
													<button
														type="button"
														onClick={() => removePhoto(p.id)}
														aria-label={`Remove photo ${i + 1}`}
														className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-black/70 text-white"
													>
														<X className="size-4" />
													</button>
												</li>
											))}
										</ul>
										{failed > 0 && uploading === 0 && (
											<p className="mt-2 text-sm text-muted-foreground">
												Tap a photo marked "try again" to retry, or remove it.
												Photos that didn't upload won't be sent.
											</p>
										)}
									</div>
								)}

								<div className="rounded-2xl bg-surface-inset p-4">
									<p className="mb-2 flex items-center gap-2 text-[15px] font-medium">
										<Camera className="size-4 text-brand" /> Good photos to take
									</p>
									<ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-text-2">
										{SUGGESTED_SHOTS.map((s) => (
											<li key={s}>• {s}</li>
										))}
									</ul>
								</div>
							</div>
						)}

						{current === "you" && (
							<div className="grid gap-5">
								<StepTitle
									title={
										mode === "trade"
											? "Where should we send your preliminary trade-in value?"
											: "Where should we send your preliminary offer?"
									}
									sub="We usually reply within one business day. No obligation."
								/>
								<div className="grid gap-4 sm:grid-cols-2">
									<Field id="name" label="Your name" error={errors.name}>
										<input
											{...fieldProps("name")}
											autoComplete="name"
											autoCapitalize="words"
											className={inputCls}
											value={name}
											onChange={(e) => setName(e.target.value)}
										/>
									</Field>
									<Field id="phone" label="Phone number" error={errors.phone}>
										<input
											{...fieldProps("phone")}
											type="tel"
											inputMode="tel"
											autoComplete="tel"
											className={inputCls}
											value={phone}
											onChange={(e) => setPhone(e.target.value)}
											placeholder="(425) 555-0123"
										/>
									</Field>
									<Field
										id="email"
										label="Email"
										error={errors.email}
										className="sm:col-span-2"
									>
										<input
											{...fieldProps("email")}
											type="email"
											inputMode="email"
											autoComplete="email"
											autoCapitalize="none"
											spellCheck={false}
											className={inputCls}
											value={email}
											onChange={(e) => setEmail(e.target.value)}
										/>
									</Field>
								</div>

								<fieldset>
									<legend className={cn(label, "mb-2")}>
										Best way to reach you
									</legend>
									<div className="grid grid-cols-3 gap-2">
										{CONTACT_PREFS.map((c) => (
											<label
												key={c.id}
												className="flex min-h-12 cursor-pointer items-center justify-center rounded-md border border-border-strong text-[15px] font-semibold transition-colors hover:border-foreground has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-soft"
											>
												<input
													type="radio"
													name="contact-pref"
													value={c.id}
													checked={pref === c.id}
													onChange={() => setPref(c.id)}
													className="sr-only"
												/>
												{c.label}
											</label>
										))}
									</div>
								</fieldset>

								<Field
									id="asking"
									label={
										mode === "trade"
											? "What would you like for it?"
											: "Asking price"
									}
									optional
								>
									<div className="relative">
										<span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground">
											$
										</span>
										<input
											{...fieldProps("asking")}
											inputMode="numeric"
											autoComplete="off"
											className={cn(inputCls, "pl-8 tabular-nums")}
											value={asking}
											onChange={(e) =>
												setAsking(groupThousands(e.target.value))
											}
											placeholder="Leave blank if you're not sure"
										/>
									</div>
								</Field>

								<Field
									id="comments"
									label="Anything else?"
									optional
									error={errors.comments}
								>
									<textarea
										{...fieldProps("comments")}
										rows={3}
										maxLength={1000}
										className={cn(
											inputCls,
											"min-h-24 resize-y py-3.5 leading-normal",
										)}
										value={comments}
										onChange={(e) => setComments(e.target.value)}
										placeholder="Service history, recent repairs, extras…"
									/>
								</Field>

								<label className="flex cursor-pointer items-start gap-3 text-[15px] text-text-2">
									<input
										type="checkbox"
										className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
										checked={sms}
										onChange={(e) => setSms(e.target.checked)}
									/>
									<span>
										Also text me my preliminary{" "}
										{mode === "trade" ? "trade-in value" : "offer"}
										<span className="block text-sm text-muted-foreground">
											Message and data rates may apply. Reply STOP to opt out.
										</span>
									</span>
								</label>

								<MarketingConsents
									email={mEmail}
									sms={mSms}
									onEmail={setMEmail}
									onSms={setMSms}
								/>

								<p className="text-sm text-muted-foreground">
									By sending, you agree we can contact you by phone, text or
									email about your car. We never ask for your Social Security
									number or bank details. {disclosures.preliminaryOffer}
								</p>

								<TurnstileWidget
									action={`lead_${mode}`}
									onToken={spam.setTurnstileToken}
									onError={spam.setTurnstileError}
									resetKey={spam.resetKey}
								/>
								{spam.turnstileError && (
									<p className="text-sm text-amber-600 dark:text-amber-400">
										Security check couldn&apos;t load. Refresh the page or call
										us if you have trouble sending.
									</p>
								)}
							</div>
						)}
					</motion.div>
				</AnimatePresence>
			</div>

			{/* Honeypot (PRD §12.3): hidden from people and assistive tech. */}
			<HoneypotField value={spam.website} onChange={spam.setWebsite} />

			<div className="sticky bottom-[calc(80px+env(safe-area-inset-bottom))] z-10 flex items-center gap-3 border-t bg-card px-5 py-4 sm:px-9 lg:bottom-0">
				{step > 0 ? (
					<Button
						type="button"
						variant="outline"
						onClick={() => go(-1)}
						className="px-5"
					>
						<ArrowLeft /> Back
					</Button>
				) : (
					<span className="hidden text-sm text-muted-foreground sm:inline">
						Takes about two minutes
					</span>
				)}
				{current === "you" ? (
					<Button
						type="submit"
						disabled={submitting || uploading > 0}
						className="ml-auto flex-1 sm:flex-none sm:min-w-[220px]"
					>
						{submitting ? (
							<>
								<Loader2 className="animate-spin" /> Sending…
							</>
						) : mode === "trade" ? (
							"Send my trade-in"
						) : (
							"Send my details"
						)}
					</Button>
				) : (
					<Button
						type="submit"
						disabled={current === "photos" && uploading > 0}
						className="ml-auto flex-1 sm:flex-none sm:min-w-[180px]"
					>
						{current === "photos" && uploading > 0 ? (
							<>
								<Loader2 className="animate-spin" /> Uploading {uploading}{" "}
								{uploading === 1 ? "photo" : "photos"}…
							</>
						) : (
							<>
								{current === "photos" && photos.length === 0
									? "Skip photos"
									: current === "want" && !target
										? "Not sure yet, skip"
										: "Next"}
								<ArrowRight />
							</>
						)}
					</Button>
				)}
			</div>
		</form>
	);
}

function StepTitle({ title, sub }: { title: string; sub: string }) {
	return (
		<div>
			<h2 className="text-[clamp(24px,2.6vw,32px)] font-semibold leading-tight tracking-[-0.025em]">
				{title}
			</h2>
			<p className="mt-2 max-w-[52ch] text-[15px] text-text-2">{sub}</p>
		</div>
	);
}

function FieldError({ id, error }: { id: string; error?: string }) {
	if (!error) return null;
	return (
		<p
			id={`sf-${id}-error`}
			className="text-sm font-medium text-red-500 light:text-red-700"
		>
			{error}
		</p>
	);
}

function Field({
	id,
	label,
	error,
	optional,
	className,
	children,
}: {
	id: string;
	label: string;
	error?: string;
	optional?: boolean;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<div className={cn("grid gap-1.5", className)}>
			<label htmlFor={`sf-${id}`} className="text-[15px] font-medium">
				{label}
				{optional && (
					<span className="font-normal text-muted-foreground"> (optional)</span>
				)}
			</label>
			{children}
			<FieldError id={id} error={error} />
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
				title="Which car would you like next?"
				sub="Pick one of ours, or skip this if you're not sure yet. Your trade-in value comes off its price."
			/>
			<label className="relative block">
				<span className="sr-only">Search our cars</span>
				<Search className="pointer-events-none absolute top-1/2 left-4.5 size-[18px] -translate-y-1/2 text-muted-foreground" />
				<input
					type="search"
					value={q}
					onChange={(e) => setQ(e.target.value)}
					placeholder="Search, e.g. Tacoma or SUV"
					className={cn(inputCls, "pl-12")}
				/>
			</label>
			{list.length === 0 ? (
				<p className="text-[15px] text-muted-foreground">
					No cars match that. Try another word, or skip this step.
				</p>
			) : (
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
								src={v.coverImageUrl}
								alt=""
								className="rounded-xl"
								sizes="220px"
							/>
							<p className="mt-2 truncate px-1 text-[15px] font-semibold">
								{v.title}
							</p>
							<p className="px-1 pb-1 text-sm text-muted-foreground tabular-nums">
								{v.callForPrice ? "Call for price" : money(v.price)}
							</p>
							{target?.id === v.id && (
								<span className="absolute top-3 right-3 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground">
									<Check className="size-4" />
									<span className="sr-only">Selected</span>
								</span>
							)}
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/** Confirmation: what we got, what happens next, and how to reach us. */
function Done({
	mode,
	name,
	reference,
	yourCar,
	mileage,
	photo,
	target,
}: {
	mode: Mode;
	name: string;
	reference: string;
	yourCar: string;
	mileage: string;
	photo?: string;
	target: Vehicle | null;
}) {
	const dealer = useDealer();
	const first = name.trim().split(/\s+/)[0] ?? "";
	const next =
		mode === "trade"
			? [
					"We look over your car's details and photos.",
					"We send a preliminary trade-in value, usually within one business day.",
					"Come in for a test drive while we inspect your car and verify the title and any loan payoff.",
				]
			: [
					"We look over your car's details and photos.",
					"We send a preliminary offer, usually within one business day.",
					"If you accept, we inspect the car in Everett, verify ownership, title and any loan payoff, then finalize the price.",
				];
	return (
		<div className="overflow-hidden rounded-2xl border bg-card shadow-card">
			<div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[1.1fr_1fr] md:items-start">
				<div>
					<span className="mb-5 grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
						<Check className="size-6" />
					</span>
					<h2 className="text-[clamp(26px,3vw,38px)] font-semibold leading-tight tracking-[-0.03em]">
						Thanks{first ? `, ${first}` : ""}. We've got it.
					</h2>
					<p className="mt-3 text-[15px] text-text-2">
						We've emailed you a confirmation. Here's what happens next:
					</p>
					<ol className="mt-4 grid gap-3">
						{next.map((t, i) => (
							<li key={t} className="flex gap-3 text-[15px]">
								<span className="grid size-7 flex-none place-items-center rounded-full bg-surface-inset text-sm font-semibold tabular-nums">
									{i + 1}
								</span>
								<span className="pt-0.5">{t}</span>
							</li>
						))}
					</ol>
					<p className="mt-5 text-sm text-muted-foreground">
						Your reference: {reference}
					</p>
					<p className="mt-3 text-xs leading-relaxed text-muted-foreground">
						{disclosures.preliminaryOffer}
					</p>
				</div>
				<div className="grid gap-4">
					<CarTile
						title={yourCar || "Your car"}
						sub={
							digitsOnly(mileage)
								? `${groupThousands(mileage)} miles`
								: mode === "trade"
									? "Your trade-in"
									: "Your car"
						}
						photo={photo}
					/>
					{mode === "trade" && target && (
						<div className="flex items-center gap-3 rounded-2xl bg-surface-inset p-3">
							<div className="w-24 flex-none overflow-hidden rounded-lg">
								<VehiclePhoto
									photo={target.photos[0]}
									src={target.coverImageUrl}
									alt=""
									sizes="96px"
								/>
							</div>
							<div className="min-w-0">
								<p className="text-xs text-muted-foreground">Trading up to</p>
								<p className="truncate font-semibold">{target.title}</p>
								<p className="text-sm text-muted-foreground tabular-nums">
									{target.callForPrice ? "Call for price" : money(target.price)}
								</p>
							</div>
						</div>
					)}
				</div>
			</div>
			<div className="flex flex-wrap gap-3 border-t px-6 py-5 sm:px-10">
				{dealer.tel && dealer.phone && (
					<Button asChild>
						<a href={`tel:${dealer.tel}`}>
							<Phone /> Call us: {dealer.phone}
						</a>
					</Button>
				)}
				{mode === "trade" && target ? (
					<Button asChild variant="outline">
						<Link
							to="/vehicle/$slug"
							params={{ slug: target.slug }}
							hash="test-drive"
						>
							Book a test drive
						</Link>
					</Button>
				) : (
					<Button asChild variant="outline">
						<Link to="/inventory">Browse our cars</Link>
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
