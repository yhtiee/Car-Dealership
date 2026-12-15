import { cn } from "cn";
import { ArrowLeft, ArrowRight, Check, Info, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { MarketingConsents } from "#/components/leads/marketing-consents";
import {
	HoneypotField,
	leadSubmitErrorMessage,
	TurnstileWidget,
	useSpamGuard,
} from "#/components/leads/turnstile-widget";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { useDealer } from "#/lib/dealer";
import { CREDIT_BANDS } from "#/lib/finance";
import { money } from "#/lib/format";
import { DAY_NAMES, formatHour, type Hours } from "#/lib/hours";
import { getLeadAttribution } from "#/lib/lead-attribution";
import {
	CONSENT_TEXT,
	containsSensitiveFinancialInfo,
	type LeadType,
	leadSchema,
	SENSITIVE_MSG,
} from "#/lib/leads";
import { submitLead } from "#/server/leads.functions";
import type { Vehicle } from "#/types/vehicle";

export const inputCls =
	"min-h-[52px] w-full rounded-md border border-input bg-surface-inset px-4 text-base text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-placeholder focus:border-brand focus:ring-[3px] focus:ring-brand-soft aria-invalid:border-destructive";
export const selectTriggerCls =
	"h-[52px]! w-full cursor-pointer rounded-md border-input bg-surface-inset! px-4 text-base text-foreground shadow-none hover:bg-surface-inset! focus-visible:border-brand focus-visible:ring-[3px] focus-visible:ring-brand-soft aria-invalid:border-destructive";

type StepId = "when" | "offer" | "situation" | "topic" | "you" | "reach";

/** Every enquiry is a short guided form: one group of questions per step, each with a reason. */
const STEPS: Record<Exclude<LeadType, "sell" | "trade" | "quote">, StepId[]> = {
	availability: ["you", "reach"],
	test_drive: ["when", "you", "reach"],
	offer: ["offer", "you", "reach"],
	finance: ["situation", "you", "reach"],
	contact: ["topic", "you", "reach"],
};

const STEP_NAME: Record<StepId, string> = {
	when: "When",
	offer: "Your offer",
	situation: "Your situation",
	topic: "Topic",
	you: "Your details",
	reach: "Finish",
};

export const CONTACT_TOPICS = [
	"A vehicle",
	"Find me a vehicle",
	"Financing",
	"Selling or trading in",
	"Service or paperwork",
	"Something else",
];
const DOWN = [
	"Not sure",
	"Under $2,000",
	"$2,000 – $5,000",
	"$5,000 – $10,000",
	"$10,000+",
];

function copyFor(
	step: StepId,
	type: LeadType,
	vehicle?: { fullTitle: string },
): { title: string; why: string } {
	switch (step) {
		case "when":
			return {
				title: "When suits you?",
				why: "Pick a day and a one-hour window. We'll have the car warmed up and ready, and confirm by phone or text.",
			};
		case "offer":
			return {
				title: "What would you like to pay?",
				why: "Make a fair offer. We reply with a yes, a counter-offer or a quick call, usually the same day.",
			};
		case "situation":
			return {
				title: "Where are you starting from?",
				why: "A rough idea is all we need to line up the right lenders. Nothing here checks or affects your credit.",
			};
		case "topic":
			return {
				title: "What can we help with?",
				why: "So the right person gets back to you first time.",
			};
		case "you":
			return {
				title: "Who should we get back to?",
				why:
					type === "finance"
						? "We'll call with options. We never ask for your SSN, date of birth or bank details on this website."
						: vehicle
							? `We'll use these only to reply about the ${vehicle.fullTitle}.`
							: "We'll use these only to reply to you.",
			};
		case "reach":
			return {
				title:
					type === "contact" ? "What would you like to say?" : "Anything else?",
				why:
					type === "finance"
						? "Next: we review, then call within one business day with options. A lender only checks credit later, when you choose to apply."
						: type === "test_drive"
							? "Bring a valid driver's licence. Bringing a trade-in or need a car seat fitted? Tell us here."
							: "Questions, timing, trade-in plans. Anything that helps us help you.",
			};
	}
}

interface Values {
	name: string;
	phone: string;
	email: string;
	contactPreference: "call" | "text" | "email";
	message: string;
	consent: boolean;
	smsConsent: boolean;
	marketingEmailConsent: boolean;
	marketingSmsConsent: boolean;
	preferredDate: string;
	preferredTime: string;
	offerAmount: string;
	creditRange: "not_sure" | "excellent" | "good" | "fair" | "rebuilding";
	downPayment: string;
	monthlyBudget: string;
	hasTrade: boolean | null;
	needsFinance: boolean | null;
	subject: string;
}

function timeSlots(
	date: string,
	hours: Hours,
): { closed: boolean; slots: string[] } {
	if (!date) return { closed: false, slots: [] };
	const h = hours[new Date(`${date}T12:00:00`).getDay()];
	if (!h) return { closed: true, slots: [] };
	const slots: string[] = [];
	for (let x = h[0]; x < h[1] - 0.5; x++)
		slots.push(`${formatHour(x)} – ${formatHour(x + 1)}`);
	return { closed: false, slots };
}

/**
 * Step-by-step enquiry form for every lead type except sell/trade (those use SellFlow).
 * Vehicle context is attached automatically (PRD LD-01). Client validates per step;
 * the server re-validates everything.
 */
export function LeadForm({
	type,
	vehicle,
	className,
	onDone,
	defaultSubject,
	initialBudget,
	placement = "page",
}: {
	type: LeadType;
	vehicle?: Pick<
		Vehicle,
		"stock" | "fullTitle" | "price" | "photos" | "coverImageUrl"
	>;
	className?: string;
	onDone?: () => void;
	/** Contact form: preselected topic (set by the contact intent tiles). */
	defaultSubject?: string;
	/** Finance: monthly budget carried over from the budget finder. */
	initialBudget?: number;
	/** "sheet" when rendered inside a side panel (no mobile action bar to clear). */
	placement?: "page" | "sheet";
}) {
	const dealer = useDealer();
	const uid = useId();
	const steps: StepId[] =
		type === "sell" || type === "trade" || type === "quote"
			? ["you", "reach"]
			: type === "contact" && defaultSubject
				? ["you", "reach"]
				: STEPS[type];
	const [i, setI] = useState(0);
	const formRef = useRef<HTMLFormElement>(null);
	const [dir, setDir] = useState(1);
	const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>(
		{},
	);
	const [submitting, setSubmitting] = useState(false);
	const [reference, setReference] = useState<string | null>(null);
	const spam = useSpamGuard();
	const [v, setV] = useState<Values>({
		name: "",
		phone: "",
		email: "",
		contactPreference: "call",
		message: "",
		consent: false,
		smsConsent: false,
		marketingEmailConsent: false,
		marketingSmsConsent: false,
		preferredDate: "",
		preferredTime: "",
		offerAmount: "",
		creditRange: "not_sure",
		downPayment: "Not sure",
		monthlyBudget: initialBudget ? String(initialBudget) : "",
		hasTrade: null,
		needsFinance: null,
		subject: defaultSubject ?? "",
	});
	const set = <K extends keyof Values>(k: K, val: Values[K]) =>
		setV((x) => ({ ...x, [k]: val }));
	const step = steps[i];
	const copy = copyFor(step, type, vehicle);
	const today = new Date().toISOString().slice(0, 10);

	const validate = (s: StepId) => {
		const e: Partial<Record<keyof Values, string>> = {};
		if (s === "when") {
			if (!v.preferredDate) e.preferredDate = "Pick a date.";
			if (!v.preferredTime) e.preferredTime = "Pick a time.";
		}
		if (s === "offer" && !(Number(v.offerAmount.replace(/\D/g, "")) > 0))
			e.offerAmount = "Enter an amount.";
		if (s === "topic" && !v.subject) e.subject = "Pick a topic.";
		if (s === "you") {
			if (v.name.trim().length < 2) e.name = "Please enter your name.";
			if (v.phone.replace(/\D/g, "").length < 10)
				e.phone = "Enter a 10-digit phone number.";
			if (!/^\S+@\S+\.\S+$/.test(v.email)) e.email = "Enter a valid email.";
		}
		if (s === "reach") {
			if (type === "contact" && v.message.trim().length < 2)
				e.message = "Please add a message.";
			if (containsSensitiveFinancialInfo(v.message)) e.message = SENSITIVE_MSG;
			if (!v.consent) e.consent = "Please confirm so we can reply.";
		}
		setErrors(e);
		return Object.keys(e).length === 0;
	};

	// Less scrolling: after a step change, bring the form top into view (only if it's off-screen)
	// and move focus to the first field. On touch devices we skip focus so the keyboard doesn't pop.
	const stepChanged = useRef(false);
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs when the step changes
	useEffect(() => {
		if (!stepChanged.current) {
			stepChanged.current = true;
			return;
		}
		const el = formRef.current;
		if (!el) return;
		const top = el.getBoundingClientRect().top;
		const hdr =
			placement === "page"
				? Number.parseFloat(
						getComputedStyle(document.documentElement).getPropertyValue(
							"--hdr-h",
						),
					) || 64
				: 0;
		if (top < hdr || top > window.innerHeight * 0.35)
			el.scrollIntoView({ behavior: "smooth", block: "start" });
		if (window.matchMedia("(pointer: fine)").matches) {
			window.setTimeout(() => {
				el.querySelector<HTMLElement>(
					"[data-step] input:not([type=checkbox]), [data-step] select, [data-step] textarea",
				)?.focus({ preventScroll: true });
			}, 240);
		}
	}, [i]);

	const focusFirstError = () =>
		window.setTimeout(() => {
			const bad = formRef.current?.querySelector<HTMLElement>(
				"[aria-invalid=true]",
			);
			bad?.focus({ preventScroll: true });
			bad?.scrollIntoView({ behavior: "smooth", block: "center" });
		}, 0);

	const go = (d: number) => {
		if (d > 0 && !validate(step)) return focusFirstError();
		setErrors({});
		setDir(d);
		setI((x) => Math.max(0, Math.min(steps.length - 1, x + d)));
	};

	const submit = async () => {
		if (!validate("reach")) return focusFirstError();
		if (spam.turnstileConfigured && !spam.turnstileToken && !spam.website) {
			toast.error("Please complete the security check before sending.");
			return;
		}
		setSubmitting(true);
		try {
			const payload = leadSchema.parse({
				type,
				name: v.name,
				phone: v.phone,
				email: v.email,
				contactPreference: v.contactPreference,
				message: v.message,
				consent: true,
				smsConsent: v.smsConsent,
				marketingEmailConsent: v.marketingEmailConsent,
				marketingSmsConsent: v.marketingSmsConsent,
				stock: vehicle?.stock,
				preferredDate: type === "test_drive" ? v.preferredDate : undefined,
				preferredTime: type === "test_drive" ? v.preferredTime : undefined,
				offerAmount:
					type === "offer" ? v.offerAmount.replace(/\D/g, "") : undefined,
				creditRange: type === "finance" ? v.creditRange : undefined,
				downPayment: type === "finance" ? v.downPayment : undefined,
				monthlyBudget:
					type === "finance" && v.monthlyBudget
						? v.monthlyBudget.replace(/\D/g, "")
						: undefined,
				hasTrade: v.hasTrade ?? undefined,
				needsFinance: v.needsFinance ?? undefined,
				subject: type === "contact" ? v.subject : undefined,
				...spam.getPayload(),
			});
			const res = await submitLead({
				data: { ...payload, attribution: getLeadAttribution() },
			});
			setReference(res.reference);
			toast.success("Sent. We'll be in touch shortly.");
		} catch (err) {
			spam.resetTurnstile();
			toast.error(leadSubmitErrorMessage(err));
		} finally {
			setSubmitting(false);
		}
	};

	if (reference) {
		const whenText =
			type === "test_drive" && v.preferredDate
				? ` for ${new Date(`${v.preferredDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}, ${v.preferredTime}`
				: "";
		return (
			// biome-ignore lint/a11y/useSemanticElements: live confirmation region; <output> is for calculation results
			<div
				className={cn(
					"grid justify-items-center gap-2 px-2 py-8 text-center",
					className,
				)}
				role="status"
			>
				<span className="mb-3 grid size-14 place-items-center rounded-full bg-brand-soft text-brand">
					<Check className="size-6" />
				</span>
				<h3 className="text-[24px] font-semibold tracking-[-0.02em]">
					{type === "test_drive"
						? "Test drive requested"
						: type === "offer"
							? "Offer sent"
							: "Thanks, we've got it"}
				</h3>
				<p className="max-w-[38ch] text-text-2">
					{type === "test_drive"
						? `We'll confirm your test drive${whenText} by ${v.contactPreference}.`
						: vehicle
							? `We'll get back to you about the ${vehicle.fullTitle}, usually within an hour during opening hours.`
							: "We'll get back to you, usually within an hour during opening hours."}
				</p>
				<p className="mt-1 text-xs text-muted-foreground">
					Reference {reference}
				</p>
				{onDone && (
					<Button variant="outline" className="mt-5" onClick={onDone}>
						Done
					</Button>
				)}
			</div>
		);
	}

	const label = "text-sm font-medium text-text-2";
	const err = (k: keyof Values) =>
		errors[k] && (
			<span className="text-[13px] text-red-400 light:text-red-700">
				{errors[k]}
			</span>
		);
	const pill =
		"inline-flex min-h-11 items-center justify-center rounded-md border border-border-strong px-4 text-sm font-medium text-text-2 transition-colors hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";
	const choice =
		"rounded-2xl border border-border-strong text-left transition-colors hover:border-foreground aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:shadow-[inset_0_0_0_1px_var(--brand)]";
	const yesNo = (k: "hasTrade" | "needsFinance", q: string) => (
		<fieldset>
			<legend className={cn(label, "mb-2.5")}>{q}</legend>
			<div className="grid grid-cols-2 gap-2 sm:max-w-[260px]">
				{[true, false].map((b) => (
					<button
						key={String(b)}
						type="button"
						aria-pressed={v[k] === b}
						onClick={() => set(k, b)}
						className={pill}
					>
						{b ? "Yes" : "No"}
					</button>
				))}
			</div>
		</fieldset>
	);
	const slots = timeSlots(v.preferredDate, dealer.hours);

	return (
		<form
			ref={formRef}
			noValidate
			className={cn(
				"grid scroll-mt-[calc(var(--hdr-h)+16px)] gap-6",
				placement === "sheet" && "scroll-mt-4",
				className,
			)}
			onSubmit={(e) => {
				e.preventDefault();
				if (i < steps.length - 1) go(1);
				else void submit();
			}}
		>
			{vehicle && i === 0 && (
				<div className="flex items-center gap-3 rounded-lg border bg-surface-inset p-2.5">
					<VehiclePhoto
						photo={vehicle.photos[0]}
						src={vehicle.coverImageUrl}
						alt=""
						className="w-21 flex-none rounded-lg"
						sizes="84px"
					/>
					<div className="min-w-0">
						<b className="block truncate text-sm">{vehicle.fullTitle}</b>
						<span className="text-[13px] text-muted-foreground tabular-nums">
							{vehicle.stock} · {money(vehicle.price)}
						</span>
					</div>
				</div>
			)}

			{/* Progress */}
			<div>
				<div className="flex items-center justify-between text-[13px]">
					<span className="font-semibold">{STEP_NAME[step]}</span>
					<span className="text-muted-foreground tabular-nums">
						Step {i + 1} of {steps.length}
					</span>
				</div>
				<div
					className="mt-2.5 grid gap-1.5"
					style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}
				>
					{steps.map((s, idx) => (
						<span
							key={s}
							className={cn(
								"h-[3px] rounded-full transition-colors duration-300",
								idx <= i ? "bg-primary" : "bg-[var(--range-track)]",
							)}
						/>
					))}
				</div>
			</div>

			<AnimatePresence mode="wait" initial={false} custom={dir}>
				<motion.div
					key={step}
					custom={dir}
					initial={{ opacity: 0, x: dir * 20 }}
					animate={{ opacity: 1, x: 0 }}
					exit={{ opacity: 0, x: dir * -20 }}
					transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
					className="grid gap-5"
					data-step
				>
					<div>
						<h3 className="text-[22px] font-semibold leading-tight tracking-[-0.025em]">
							{copy.title}
						</h3>
						<p className="mt-2 flex gap-2 text-[15px] leading-relaxed text-text-2">
							<Info
								className="mt-[3px] size-4 flex-none text-brand"
								aria-hidden
							/>
							{copy.why}
						</p>
					</div>

					{step === "when" && (
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="grid gap-1.5">
								<label htmlFor={`${uid}-date`} className={label}>
									Day
								</label>
								<input
									id={`${uid}-date`}
									type="date"
									min={today}
									className={inputCls}
									value={v.preferredDate}
									onChange={(e) =>
										setV((x) => ({
											...x,
											preferredDate: e.target.value,
											preferredTime: "",
										}))
									}
									aria-invalid={!!errors.preferredDate}
								/>
								{err("preferredDate")}
							</div>
							<div className="grid gap-1.5">
								<label htmlFor={`${uid}-time`} className={label}>
									Time
								</label>
								<Select
									value={v.preferredTime || undefined}
									disabled={slots.closed || !v.preferredDate}
									onValueChange={(val) => set("preferredTime", val)}
								>
									<SelectTrigger
										id={`${uid}-time`}
										className={selectTriggerCls}
										aria-invalid={!!errors.preferredTime}
									>
										<SelectValue
											placeholder={
												slots.closed
													? `Closed ${DAY_NAMES[new Date(`${v.preferredDate}T12:00:00`).getDay()]}s`
													: v.preferredDate
														? "Choose a time"
														: "Pick a day first"
											}
										/>
									</SelectTrigger>
									<SelectContent>
										{slots.slots.map((s) => (
											<SelectItem key={s} value={s}>
												{s}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
								{err("preferredTime")}
							</div>
						</div>
					)}

					{step === "offer" && (
						<>
							<div className="grid gap-1.5">
								<label htmlFor={`${uid}-offer`} className={label}>
									Your offer
								</label>
								<input
									id={`${uid}-offer`}
									inputMode="numeric"
									placeholder={
										vehicle ? `Listed at ${money(vehicle.price)}` : "$"
									}
									className={cn(
										inputCls,
										"h-16 text-xl font-semibold tabular-nums",
									)}
									value={v.offerAmount}
									onChange={(e) => set("offerAmount", e.target.value)}
									aria-invalid={!!errors.offerAmount}
								/>
								{err("offerAmount")}
							</div>
							<div className="grid gap-5 sm:grid-cols-2">
								{yesNo("hasTrade", "Trading in a car?")}
								{yesNo("needsFinance", "Paying with financing?")}
							</div>
						</>
					)}

					{step === "situation" && (
						<>
							<fieldset>
								<legend className={cn(label, "mb-2.5")}>Credit, roughly</legend>
								<div className="grid grid-cols-2 gap-2.5">
									{[
										{
											id: "not_sure",
											label: "Not sure",
											hint: "That's fine",
										} as const,
										...CREDIT_BANDS,
									].map((b) => (
										<button
											key={b.id}
											type="button"
											aria-pressed={v.creditRange === b.id}
											onClick={() => set("creditRange", b.id)}
											className={cn(choice, "grid gap-0.5 px-4 py-3")}
										>
											<b className="text-[15px]">{b.label}</b>
											<span className="text-[13px] text-muted-foreground">
												{b.hint}
											</span>
										</button>
									))}
								</div>
							</fieldset>
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="grid gap-1.5">
									<label htmlFor={`${uid}-budget`} className={label}>
										Comfortable monthly payment
									</label>
									<input
										id={`${uid}-budget`}
										inputMode="numeric"
										placeholder="$ per month"
										className={cn(inputCls, "tabular-nums")}
										value={v.monthlyBudget}
										onChange={(e) => set("monthlyBudget", e.target.value)}
									/>
								</div>
								<div className="grid gap-1.5">
									<label htmlFor={`${uid}-down`} className={label}>
										Down payment
									</label>
									<Select
										value={v.downPayment}
										onValueChange={(val) => set("downPayment", val)}
									>
										<SelectTrigger
											id={`${uid}-down`}
											className={selectTriggerCls}
										>
											<SelectValue placeholder="Down payment" />
										</SelectTrigger>
										<SelectContent>
											{DOWN.map((d) => (
												<SelectItem key={d} value={d}>
													{d}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</div>
							</div>
							{yesNo("hasTrade", "Trading in a car?")}
						</>
					)}

					{step === "topic" && (
						<>
							<div className="grid gap-2.5 sm:grid-cols-2">
								{CONTACT_TOPICS.map((t) => (
									<button
										key={t}
										type="button"
										aria-pressed={v.subject === t}
										onClick={() => set("subject", t)}
										className={cn(
											choice,
											"min-h-[52px] px-4 text-[15px] font-medium",
										)}
									>
										{t}
									</button>
								))}
							</div>
							{err("subject")}
						</>
					)}

					{step === "you" && (
						<>
							<div className="grid gap-1.5">
								<label htmlFor={`${uid}-name`} className={label}>
									Name
								</label>
								<input
									id={`${uid}-name`}
									autoComplete="name"
									className={inputCls}
									value={v.name}
									onChange={(e) => set("name", e.target.value)}
									aria-invalid={!!errors.name}
								/>
								{err("name")}
							</div>
							<div className="grid gap-4 sm:grid-cols-2">
								<div className="grid gap-1.5">
									<label htmlFor={`${uid}-phone`} className={label}>
										Phone
									</label>
									<input
										id={`${uid}-phone`}
										type="tel"
										autoComplete="tel"
										className={inputCls}
										value={v.phone}
										onChange={(e) => set("phone", e.target.value)}
										aria-invalid={!!errors.phone}
									/>
									{err("phone")}
								</div>
								<div className="grid gap-1.5">
									<label htmlFor={`${uid}-email`} className={label}>
										Email
									</label>
									<input
										id={`${uid}-email`}
										type="email"
										autoComplete="email"
										className={inputCls}
										value={v.email}
										onChange={(e) => set("email", e.target.value)}
										aria-invalid={!!errors.email}
									/>
									{err("email")}
								</div>
							</div>
							<fieldset>
								<legend className={cn(label, "mb-2.5")}>
									Best way to reach you
								</legend>
								<div className="flex flex-wrap gap-2">
									{(["call", "text", "email"] as const).map((p) => (
										<button
											key={p}
											type="button"
											aria-pressed={v.contactPreference === p}
											onClick={() => set("contactPreference", p)}
											className={cn(pill, "capitalize")}
										>
											{p}
										</button>
									))}
								</div>
							</fieldset>
						</>
					)}

					{step === "reach" && (
						<>
							<div className="grid gap-1.5">
								<label htmlFor={`${uid}-msg`} className={label}>
									{type === "contact" ? "Message" : "Message (optional)"}
								</label>
								<textarea
									id={`${uid}-msg`}
									rows={4}
									className={cn(
										inputCls,
										"min-h-28 resize-y py-3.5 leading-normal",
									)}
									value={v.message}
									onChange={(e) => set("message", e.target.value)}
									aria-invalid={!!errors.message}
								/>
								{err("message")}
							</div>
							<div className="grid gap-1">
								<label className="flex cursor-pointer items-start gap-3 text-sm leading-normal text-text-2">
									<input
										type="checkbox"
										className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
										checked={v.consent}
										onChange={(e) => set("consent", e.target.checked)}
									/>
									{CONSENT_TEXT.contact}
								</label>
								{err("consent")}
							</div>
							<label className="flex cursor-pointer items-start gap-3 text-sm leading-normal text-text-2">
								<input
									type="checkbox"
									className="mt-0.5 size-5 flex-none accent-[var(--primary)]"
									checked={v.smsConsent}
									onChange={(e) => set("smsConsent", e.target.checked)}
								/>
								{CONSENT_TEXT.sms}
							</label>
							<MarketingConsents
								email={v.marketingEmailConsent}
								sms={v.marketingSmsConsent}
								onEmail={(c) => set("marketingEmailConsent", c)}
								onSms={(c) => set("marketingSmsConsent", c)}
							/>
							<TurnstileWidget
								action={`lead_${type}`}
								onToken={spam.setTurnstileToken}
								onError={spam.setTurnstileError}
								resetKey={spam.resetKey}
							/>
							{spam.turnstileError && (
								<p className="text-[13px] text-amber-600 dark:text-amber-400">
									Security check couldn&apos;t load. Refresh the page or call us
									if you have trouble sending.
								</p>
							)}
						</>
					)}
				</motion.div>
			</AnimatePresence>

			{/* Honeypot (PRD §12.3): hidden from people and assistive tech. */}
			<HoneypotField value={spam.website} onChange={spam.setWebsite} />

			<div
				className={cn(
					"sticky z-10 -mx-1 flex items-center justify-between gap-3 border-t bg-[var(--form-bg,var(--card))] px-1 pt-4 pb-1",
					placement === "page"
						? "bottom-[calc(80px+env(safe-area-inset-bottom))] lg:bottom-0"
						: "bottom-0 pb-4",
				)}
			>
				{i > 0 ? (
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
						Under a minute
					</span>
				)}
				<Button type="submit" disabled={submitting} className="min-w-[160px]">
					{submitting ? (
						<Loader2 className="animate-spin" />
					) : i < steps.length - 1 ? (
						<>
							Continue <ArrowRight />
						</>
					) : type === "test_drive" ? (
						"Request test drive"
					) : type === "offer" ? (
						"Send offer"
					) : (
						"Send"
					)}
				</Button>
			</div>
		</form>
	);
}
