import { cn } from "cn";
import { Check, Loader2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { inputCls, selectTriggerCls } from "#/components/leads/lead-form";
import {
	HoneypotField,
	leadSubmitErrorMessage,
	TurnstileWidget,
	useSpamGuard,
} from "#/components/leads/turnstile-widget";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { getLeadAttribution } from "#/lib/lead-attribution";
import { leadSchema } from "#/lib/leads";
import { submitLead } from "#/server/leads.functions";
import { BODY_STYLES, bodyLabel } from "#/types/vehicle";

const BUDGETS = [
	"Not sure yet",
	"Under $10,000",
	"$10,000 – $20,000",
	"$20,000 – $35,000",
	"$35,000 – $50,000",
	"$50,000 – $75,000",
	"$75,000+",
];
const MILEAGE = [
	"No preference",
	"Under 30,000 mi",
	"Under 60,000 mi",
	"Under 100,000 mi",
];
const TIMEFRAMES = [
	"As soon as possible",
	"Within 2 weeks",
	"Within a month",
	"Just researching",
];

interface Values {
	make: string;
	model: string;
	yearMin: string;
	bodyStyle: string;
	maxBudget: string;
	maxMileage: string;
	timeframe: string;
	needsFinance: boolean;
	hasTrade: boolean;
	message: string;
	name: string;
	phone: string;
	email: string;
	contactPreference: "call" | "text" | "email";
	consent: boolean;
}

const EMPTY: Values = {
	make: "",
	model: "",
	yearMin: "",
	bodyStyle: "",
	maxBudget: BUDGETS[0],
	maxMileage: MILEAGE[0],
	timeframe: TIMEFRAMES[0],
	needsFinance: false,
	hasTrade: false,
	message: "",
	name: "",
	phone: "",
	email: "",
	contactPreference: "call",
	consent: false,
};

/** "Get a free car quote": one short form for the car the customer wants + how to reach them. */
export function QuoteDialog({
	open,
	onOpenChange,
	makes,
	initial,
	stock,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	makes: string[];
	/** Prefill, e.g. the make and model of a sold car ("Find me one like this"). */
	initial?: Partial<Pick<Values, "make" | "model" | "message">>;
	/** The car the request started from (sold vehicle page), so the lead is linked to it. */
	stock?: string;
}) {
	const uid = useId();
	const id = (k: string) => `${uid}-${k}`;
	const start = { ...EMPTY, ...initial };
	const [v, setV] = useState<Values>(start);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const [reference, setReference] = useState<string | null>(null);
	const spam = useSpamGuard();
	const set = <K extends keyof Values>(k: K, val: Values[K]) =>
		setV((x) => ({ ...x, [k]: val }));
	const err = (k: string) =>
		errors[k] ? (
			<p className="text-[13px] text-destructive" role="alert">
				{errors[k]}
			</p>
		) : null;

	const reset = () => {
		setV(start);
		setErrors({});
		setReference(null);
		spam.resetAll();
	};

	const submit = async (e: React.FormEvent) => {
		e.preventDefault();
		const e2: Record<string, string> = {};
		if (!v.make.trim() && !v.bodyStyle)
			e2.make = "Tell us a make, or pick a body style.";
		const parsed = leadSchema.safeParse({
			type: "quote",
			stock,
			name: v.name,
			phone: v.phone,
			email: v.email,
			contactPreference: v.contactPreference,
			message: v.message,
			consent: v.consent || undefined,
			needsFinance: v.needsFinance,
			hasTrade: v.hasTrade,
			wantedVehicle: {
				make: v.make,
				model: v.model,
				yearMin: v.yearMin || undefined,
				bodyStyle: v.bodyStyle || undefined,
				maxBudget: v.maxBudget,
				maxMileage: v.maxMileage,
				timeframe: v.timeframe,
			},
			...spam.getPayload(),
		});
		if (!parsed.success) {
			for (const issue of parsed.error.issues) {
				const k = String(issue.path.at(-1) ?? "form");
				e2[k] ??= issue.message;
			}
		}
		setErrors(e2);
		if (Object.keys(e2).length || !parsed.success) return;
		if (spam.turnstileConfigured && !spam.turnstileToken && !spam.website) {
			toast.error("Please complete the security check before sending.");
			return;
		}
		setSubmitting(true);
		try {
			const res = await submitLead({
				data: { ...parsed.data, attribution: getLeadAttribution() },
			});
			setReference(res.reference);
		} catch (err) {
			spam.resetTurnstile();
			toast.error(leadSubmitErrorMessage(err));
		} finally {
			setSubmitting(false);
		}
	};

	const label = "text-sm font-medium text-text-2";

	return (
		<Dialog
			open={open}
			onOpenChange={(o) => {
				onOpenChange(o);
				if (!o && reference) reset();
			}}
		>
			<DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto rounded-[var(--radius)] border-border bg-card p-6 sm:max-w-[640px] sm:p-8">
				{reference ? (
					<div className="grid justify-items-center gap-4 py-6 text-center">
						<span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand">
							<Check className="size-7" />
						</span>
						<DialogTitle className="text-2xl font-semibold tracking-[-0.02em]">
							Quote request sent
						</DialogTitle>
						<DialogDescription className="max-w-[40ch] text-text-2">
							Thanks, {v.name.split(" ")[0]}. We'll look for the right car and
							get back to you within one business day. Your reference is{" "}
							<b className="text-foreground">{reference}</b>.
						</DialogDescription>
						<Button className="mt-2" onClick={() => onOpenChange(false)}>
							Done
						</Button>
					</div>
				) : (
					<>
						<DialogHeader className="text-left">
							<DialogTitle className="text-2xl font-semibold tracking-[-0.02em]">
								Get a free car quote
							</DialogTitle>
							<DialogDescription className="text-text-2">
								Tell us what you're after and we'll come back with matching cars
								and prices. No obligation.
							</DialogDescription>
						</DialogHeader>

						<form onSubmit={submit} noValidate className="grid gap-6">
							<fieldset className="grid gap-4">
								<legend className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-brand">
									The car you want
								</legend>
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="grid gap-1.5">
										<label htmlFor={id("make")} className={label}>
											Make
										</label>
										<input
											id={id("make")}
											list={id("makes")}
											className={inputCls}
											placeholder="e.g. Toyota"
											value={v.make}
											onChange={(e) => set("make", e.target.value)}
											aria-invalid={!!errors.make}
										/>
										<datalist id={id("makes")}>
											{makes.map((m) => (
												<option key={m} value={m} />
											))}
										</datalist>
										{err("make")}
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("model")} className={label}>
											Model
										</label>
										<input
											id={id("model")}
											className={inputCls}
											placeholder="e.g. RAV4"
											value={v.model}
											onChange={(e) => set("model", e.target.value)}
										/>
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("body")} className={label}>
											Body style
										</label>
										<Select
											value={v.bodyStyle || "__any__"}
											onValueChange={(val) =>
												set("bodyStyle", val === "__any__" ? "" : val)
											}
										>
											<SelectTrigger
												id={id("body")}
												className={selectTriggerCls}
											>
												<SelectValue placeholder="Any body style" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="__any__">Any body style</SelectItem>
												{BODY_STYLES.map((b) => (
													<SelectItem key={b} value={b}>
														{bodyLabel(b)}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("year")} className={label}>
											Year (from)
										</label>
										<input
											id={id("year")}
											inputMode="numeric"
											className={inputCls}
											placeholder="e.g. 2018"
											value={v.yearMin}
											onChange={(e) =>
												set(
													"yearMin",
													e.target.value.replace(/\D/g, "").slice(0, 4),
												)
											}
										/>
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("budget")} className={label}>
											Budget
										</label>
										<Select
											value={v.maxBudget}
											onValueChange={(val) => set("maxBudget", val)}
										>
											<SelectTrigger
												id={id("budget")}
												className={selectTriggerCls}
											>
												<SelectValue placeholder="Budget" />
											</SelectTrigger>
											<SelectContent>
												{BUDGETS.map((b) => (
													<SelectItem key={b} value={b}>
														{b}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("miles")} className={label}>
											Mileage
										</label>
										<Select
											value={v.maxMileage}
											onValueChange={(val) => set("maxMileage", val)}
										>
											<SelectTrigger
												id={id("miles")}
												className={selectTriggerCls}
											>
												<SelectValue placeholder="Mileage" />
											</SelectTrigger>
											<SelectContent>
												{MILEAGE.map((m) => (
													<SelectItem key={m} value={m}>
														{m}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>
									<div className="grid gap-1.5 sm:col-span-2">
										<label htmlFor={id("when")} className={label}>
											When are you looking to buy?
										</label>
										<Select
											value={v.timeframe}
											onValueChange={(val) => set("timeframe", val)}
										>
											<SelectTrigger
												id={id("when")}
												className={selectTriggerCls}
											>
												<SelectValue placeholder="Timeframe" />
											</SelectTrigger>
											<SelectContent>
												{TIMEFRAMES.map((t) => (
													<SelectItem key={t} value={t}>
														{t}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									</div>
								</div>
								<div className="flex flex-wrap gap-x-6 gap-y-3">
									<label className="flex cursor-pointer items-center gap-3 text-sm text-text-2">
										<input
											type="checkbox"
											className="size-5 flex-none accent-[var(--primary)]"
											checked={v.needsFinance}
											onChange={(e) => set("needsFinance", e.target.checked)}
										/>
										I'm interested in financing
									</label>
									<label className="flex cursor-pointer items-center gap-3 text-sm text-text-2">
										<input
											type="checkbox"
											className="size-5 flex-none accent-[var(--primary)]"
											checked={v.hasTrade}
											onChange={(e) => set("hasTrade", e.target.checked)}
										/>
										I have a trade-in
									</label>
								</div>
							</fieldset>

							<fieldset className="grid gap-4">
								<legend className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-brand">
									Your details
								</legend>
								<div className="grid gap-4 sm:grid-cols-2">
									<div className="grid gap-1.5 sm:col-span-2">
										<label htmlFor={id("name")} className={label}>
											Full name
										</label>
										<input
											id={id("name")}
											autoComplete="name"
											className={inputCls}
											value={v.name}
											onChange={(e) => set("name", e.target.value)}
											aria-invalid={!!errors.name}
										/>
										{err("name")}
									</div>
									<div className="grid gap-1.5">
										<label htmlFor={id("phone")} className={label}>
											Phone
										</label>
										<input
											id={id("phone")}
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
										<label htmlFor={id("email")} className={label}>
											Email
										</label>
										<input
											id={id("email")}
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
								<div className="grid gap-1.5">
									<span className={label}>Best way to reach you</span>
									<div className="flex gap-2">
										{(["call", "text", "email"] as const).map((p) => (
											<button
												key={p}
												type="button"
												aria-pressed={v.contactPreference === p}
												onClick={() => set("contactPreference", p)}
												className={cn(
													"min-h-11 flex-1 cursor-pointer rounded-xl border text-sm font-medium capitalize transition-colors",
													v.contactPreference === p
														? "border-primary bg-primary text-primary-foreground"
														: "border-input bg-surface-inset hover:border-border-strong",
												)}
											>
												{p}
											</button>
										))}
									</div>
								</div>
								<div className="grid gap-1.5">
									<label htmlFor={id("msg")} className={label}>
										Anything else?{" "}
										<span className="font-normal">(optional)</span>
									</label>
									<textarea
										id={id("msg")}
										className={cn(
											inputCls,
											"min-h-24 resize-y py-3.5 leading-normal",
										)}
										placeholder="Colour, features, must-haves…"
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
										I agree to be contacted about my quote.
									</label>
									{err("consent")}
								</div>
							</fieldset>

							{/* Honeypot (PRD §12.3): hidden from people and assistive tech. */}
							<HoneypotField value={spam.website} onChange={spam.setWebsite} />

							<TurnstileWidget
								action="lead_quote"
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

							<Button type="submit" disabled={submitting} className="w-full">
								{submitting && <Loader2 className="animate-spin" />}
								Get my free quote
							</Button>
						</form>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}
