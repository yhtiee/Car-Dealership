import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type * as React from "react";
import { Reveal } from "#/components/common/reveal";
import {
	ApplyIllustration,
	DriveIllustration,
	EnquireIllustration,
	EstimateIllustration,
	PrivacyIllustration,
} from "#/components/finance/finance-illustrations";
import { Disclosure } from "#/components/legal/disclosure";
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
		title: "Inquire",
		text: "A two-minute financing inquiry, not a credit application. No SSN.",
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
		text: "We explain the options and every number. Your own bank works too.",
		Art: DriveIllustration,
	},
];

const PROMISES = [
	"No SSN on our forms",
	"No bank details by email",
	"Applications only through our approved lender",
];

/**
 * Home financing section: centred header, the four steps, then the privacy promises
 * and a single "Check if you qualify" CTA (the calculator lives on /financing).
 */
export function FinanceSection() {
	return (
		<section className="section" aria-labelledby="fin-h">
			<div className="container-page">
				<Reveal className="section-head">
					<p className="kicker mb-4">Financing</p>
					<h2 id="fin-h" className="h-section">
						Financing, <span className="text-brand">Made Simple</span>
					</h2>
					<p className="lead mx-auto mt-5 max-w-[46ch]">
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
							className="group relative flex gap-4 rounded-lg border bg-card p-4 shadow-card sm:block sm:p-5"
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
										<span className="rounded-sm bg-chip px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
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

				{/* Privacy + CTA */}
				<Reveal className="mt-5 grid items-center gap-8 rounded-2xl border bg-[radial-gradient(80%_60%_at_100%_0%,var(--brand-soft),transparent_70%),var(--card)] p-5 shadow-card sm:p-8 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-12 lg:p-10">
					<PrivacyIllustration className="h-24 w-44" delay={200} />
					<div>
						<h3 className="text-2xl font-semibold leading-tight tracking-[-0.025em]">
							Your details stay protected.
						</h3>
						<ul className="mt-4 grid gap-2.5 sm:grid-cols-2 sm:gap-x-8">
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
							<li className="flex items-center gap-3 text-[15px] text-text-2">
								<span
									aria-hidden
									className="size-1.5 flex-none rounded-full bg-brand"
								/>
								Bring your own bank pre-approval
							</li>
						</ul>
					</div>
					<Button asChild size="lg" className="w-full lg:w-auto">
						<Link to="/financing" hash="enquiry">
							Send a financing inquiry <ArrowRight />
						</Link>
					</Button>
				</Reveal>
				<Disclosure
					kind="financing"
					className="mx-auto mt-8 max-w-[90ch] text-center"
				/>
			</div>
		</section>
	);
}
