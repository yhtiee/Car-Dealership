import { Link } from "@tanstack/react-router";
import { ArrowRight, Lock } from "lucide-react";
import type * as React from "react";
import { Reveal } from "#/components/common/reveal";
import {
	ApplyIllustration,
	DriveIllustration,
	EnquireIllustration,
	EstimateIllustration,
	PrivacyIllustration,
} from "#/components/finance/finance-illustrations";
import { PaymentCalculator } from "#/components/finance/payment-calculator";
import { Button } from "#/components/ui/button";
import { site } from "#/lib/site";

const live = site.features.financingApplication;

const STEPS: {
	title: string;
	text: string;
	Art: (p: { delay?: number; className?: string }) => React.ReactNode;
	soon?: boolean;
}[] = [
	{
		title: "Estimate",
		text: "See your monthly payment in seconds.",
		Art: EstimateIllustration,
	},
	{
		title: "Enquire",
		text: "A two-minute form. No SSN, no credit check.",
		Art: EnquireIllustration,
	},
	{
		title: "Apply securely",
		text: "Through our approved lender's protected application.",
		Art: ApplyIllustration,
		soon: !live,
	},
	{
		title: "Drive home",
		text: "We line up the options and explain every number.",
		Art: DriveIllustration,
	},
];

const PROMISES = [
	"No SSN on our forms",
	"No bank details by email",
	"Applications only through our approved lender",
];

/**
 * Home financing section, from the client brief: calculator, enquiry form,
 * secure application through an approved provider (switched off until it's live),
 * future lender integrations, and no sensitive data on ordinary forms or email.
 */
export function FinanceSection() {
	return (
		<section className="pb-20 lg:pb-30" aria-labelledby="fin-h">
			<div className="container-page">
				<Reveal className="mb-10 grid gap-4 lg:mb-14 lg:grid-cols-[1fr_auto] lg:items-end">
					<div>
						<p className="kicker">Financing</p>
						<h2 id="fin-h" className="h-section mt-3.5">
							Financing, made simple.
						</h2>
					</div>
					<p className="lead max-w-[40ch] lg:pb-1.5">
						Know your payment first. Apply only when you're ready.
					</p>
				</Reveal>

				{/* Steps */}
				<ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
					{STEPS.map(({ title, text, Art, soon }, i) => (
						<Reveal
							as="li"
							key={title}
							delay={i * 60}
							className="group relative flex gap-4 rounded-[22px] border bg-card p-4 shadow-card sm:block sm:p-5"
						>
							<div className="grid w-28 flex-none place-items-center rounded-2xl bg-surface-inset sm:w-full sm:py-5">
								<Art delay={i * 120} className="h-20 w-full sm:h-24" />
							</div>
							<div className="min-w-0 self-center sm:mt-5">
								<div className="flex flex-wrap items-center gap-2">
									<span className="font-mono text-xs font-semibold text-brand tabular-nums">
										0{i + 1}
									</span>
									<h3 className="text-lg font-semibold tracking-[-0.02em]">
										{title}
									</h3>
									{soon && (
										<span className="rounded-full bg-chip px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
											Coming soon
										</span>
									)}
								</div>
								<p className="mt-1.5 text-[15px] leading-snug text-text-2">
									{text}
								</p>
							</div>
						</Reveal>
					))}
				</ol>

				{/* Calculator + privacy + CTAs */}
				<div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
					<Reveal className="rounded-[28px] border bg-card p-5 shadow-card sm:p-8 lg:p-10">
						<div className="mb-6 flex items-baseline justify-between gap-3">
							<h3 className="text-xl font-semibold tracking-[-0.02em]">
								Estimate your payment
							</h3>
							<span className="text-[13px] text-muted-foreground">Step 01</span>
						</div>
						<PaymentCalculator />
					</Reveal>

					<Reveal
						delay={80}
						className="flex flex-col rounded-[28px] border bg-[radial-gradient(80%_60%_at_100%_0%,var(--brand-soft),transparent_70%),var(--card)] p-5 shadow-card sm:p-8 lg:p-10"
					>
						<PrivacyIllustration className="h-24 w-44" delay={200} />
						<h3 className="mt-5 text-2xl font-semibold leading-tight tracking-[-0.025em]">
							Your details stay protected.
						</h3>
						<ul className="mt-5 grid gap-2.5">
							{PROMISES.map((p) => (
								<li
									key={p}
									className="flex items-center gap-3 text-[15px] text-text-2"
								>
									<span
										aria-hidden
										className="size-1.5 flex-none rounded-full bg-brand"
									/>
									{p}
								</li>
							))}
						</ul>
						<p className="mt-5 text-sm text-muted-foreground">
							Have a bank or credit union? Bring your pre-approval. We'll work
							with it.
						</p>

						<div className="mt-auto grid gap-3 pt-8">
							<Button asChild>
								<Link to="/financing" hash="enquiry">
									Start a financing enquiry <ArrowRight />
								</Link>
							</Button>
							{live ? (
								<Button asChild variant="outline">
									<Link to="/financing" hash="apply">
										<Lock /> Apply securely
									</Link>
								</Button>
							) : (
								<Button
									variant="outline"
									disabled
									aria-describedby="apply-soon"
									className="justify-between px-5"
								>
									<span className="inline-flex items-center gap-2.5">
										<Lock /> Apply securely
									</span>
									<span
										id="apply-soon"
										className="text-xs font-semibold text-muted-foreground"
									>
										Coming soon
									</span>
								</Button>
							)}
						</div>
					</Reveal>
				</div>
			</div>
		</section>
	);
}
