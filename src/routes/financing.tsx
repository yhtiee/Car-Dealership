import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Reveal } from "#/components/common/reveal";
import { BudgetFinder } from "#/components/finance/budget-finder";
import { Breadcrumbs } from "#/components/layout/page-header";
import { LeadForm } from "#/components/leads/lead-form";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Button } from "#/components/ui/button";
import { photoUrl } from "#/lib/images";
import { seo } from "#/lib/seo";
import {
	getEligibleFinancingProvidersFn,
	startFinancingHandoffFn,
} from "#/server/financing.functions";
import { getFinanceShowcase } from "#/server/inventory.functions";

export const Route = createFileRoute("/financing")({
	loader: async () => {
		const [vehicles, providers] = await Promise.all([
			getFinanceShowcase(),
			getEligibleFinancingProvidersFn(),
		]);
		return { vehicles, providers };
	},
	head: () =>
		seo({
			title: "Car Financing in Everett, WA",
			description:
				"Set a monthly budget and see the cars it buys. No-pressure financing enquiry; we never ask for your SSN on this website.",
			path: "/financing",
		}),
	component: FinancingPage,
});

const STEPS = [
	[
		"Set your budget",
		"Pick a monthly payment that feels right. We show the cars that fit.",
	],
	[
		"Send a short enquiry",
		"Two minutes. No SSN, no hard credit check from this website.",
	],
	[
		"Drive it home",
		"We line up options with our lenders and walk you through every number.",
	],
];

const FAQ = [
	[
		"Will this affect my credit score?",
		"No. Nothing on this website runs a credit check. A lender only checks credit later, with your permission, as part of a formal application.",
	],
	[
		"Can I finance with rebuilding credit?",
		"Often, yes. Our lending partners work across the credit range. A larger down payment or a trade-in can help.",
	],
	[
		"Can I use my own bank or credit union?",
		"Absolutely. Bring your pre-approval and we'll work with it.",
	],
	[
		"What should I bring?",
		"A valid driver's licence, proof of insurance, and recent proof of income and address. We'll confirm anything else before you visit.",
	],
	[
		"Can I trade in a car that isn't paid off?",
		"Yes. We'll handle the payoff with your lender and apply any equity to your next car.",
	],
];

function FinancingPage() {
	const { vehicles, providers } = Route.useLoaderData();
	const [launchingId, setLaunchingId] = useState<string | null>(null);

	const handleLaunchProvider = async (providerId: string) => {
		setLaunchingId(providerId);
		try {
			const res = await startFinancingHandoffFn({ data: { providerId } });
			window.open(res.url, "_blank", "noopener,noreferrer");
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Could not open financing application",
			);
		} finally {
			setLaunchingId(null);
		}
	};

	return (
		<>
			{/* 1 · Budget first */}
			<section
				className="pt-[calc(var(--hdr-h)+28px)] pb-20 lg:pt-[calc(var(--hdr-h)+44px)] lg:pb-28"
				aria-labelledby="fin-title"
			>
				<div className="container-page">
					<Breadcrumbs
						items={[{ label: "Home", to: "/" }, { label: "Financing" }]}
					/>
					<div className="mt-5 mb-12 grid gap-5 lg:mb-16 lg:grid-cols-[1fr_auto] lg:items-end">
						<h1
							id="fin-title"
							className="max-w-[13ch] font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(44px,6vw,88px)]"
						>
							Start with <span className="text-brand">the payment.</span>
						</h1>
						<p className="lead max-w-[38ch] lg:pb-2">
							Tell us what feels comfortable each month. We'll show you the real
							cars that fit, today.
						</p>
					</div>
					<BudgetFinder vehicles={vehicles} />
				</div>
			</section>

			{/* 2 · How it works: three lines, no boxes */}
			<section
				className="border-y py-16 lg:py-20"
				aria-label="How financing works"
			>
				<ol className="container-page grid gap-10 md:grid-cols-3 md:gap-12">
					{STEPS.map(([t, d], i) => (
						<Reveal as="li" key={t} delay={i * 60}>
							<span className="block font-light leading-none tracking-[-0.04em] text-muted-foreground tabular-nums text-[56px]">
								0{i + 1}
							</span>
							<b className="mt-5 block text-xl tracking-[-0.02em]">{t}</b>
							<p className="mt-2 max-w-[32ch] text-text-2">{d}</p>
						</Reveal>
					))}
				</ol>
			</section>

			{/* 3 · Enquiry beside an image, with the privacy promise up front */}
			<section
				id="enquiry"
				className="container-page scroll-mt-[calc(var(--hdr-h)+16px)] py-20 lg:py-28"
				aria-labelledby="enq-h"
			>
				<div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
					<Reveal className="force-dark relative isolate order-2 min-h-[300px] overflow-hidden rounded-[28px] bg-black lg:order-none lg:min-h-full">
						<img
							src={photoUrl("key", 1400)}
							alt="A hand holding out a car key"
							loading="lazy"
							className="absolute inset-0 -z-10 size-full object-cover object-[50%_40%] opacity-85"
						/>
						<div className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/40 to-transparent" />
						<div className="flex h-full flex-col justify-end p-7 lg:p-10">
							<p className="kicker">Your privacy</p>
							<ul className="mt-4 grid gap-2 text-[clamp(26px,2.6vw,36px)] font-semibold leading-[1.1] tracking-[-0.03em]">
								<li>No SSN.</li>
								<li>No hard credit check.</li>
								<li className="text-brand">No pressure.</li>
							</ul>
							<p className="mt-5 max-w-[40ch] text-sm text-text-2">
								Nothing sensitive is collected on this website or sent by email.
								Formal applications happen only through our lender's secure
								system.
							</p>
						</div>
					</Reveal>
					<Reveal
						delay={60}
						className="rounded-[28px] border bg-card p-6 shadow-card sm:p-9 lg:p-12"
					>
						<p className="kicker">Financing enquiry</p>
						<h2
							id="enq-h"
							className="mt-3 mb-7 font-semibold leading-tight tracking-[-0.03em] text-[clamp(28px,3vw,40px)]"
						>
							Tell us a little. We'll do the legwork.
						</h2>
						<LeadForm type="finance" />
						{/* PRD FIN-05/FS-04: secure application stays off until a provider passes compliance checks. */}
						{providers.length > 0 ? (
							<div className="mt-8 space-y-3 border-t pt-6">
								<p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									Secure online application
								</p>
								{providers.map((p) => (
									<div
										key={p.id}
										className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/30 p-4"
									>
										<div className="min-w-0 space-y-0.5">
											<p className="font-semibold text-sm">{p.displayName}</p>
											{(p.headline || p.description) && (
												<p className="text-xs text-muted-foreground">
													{p.headline || p.description}
												</p>
											)}
											{p.disclosureText && (
												<p className="text-[11px] text-muted-foreground/80">
													{p.disclosureText}
												</p>
											)}
										</div>
										<Button
											type="button"
											size="sm"
											disabled={launchingId === p.id}
											onClick={() => void handleLaunchProvider(p.id)}
										>
											{p.ctaLabel}
											<ArrowUpRight className="ml-1 size-3.5" />
										</Button>
									</div>
								))}
							</div>
						) : (
							<div className="mt-8 flex items-center gap-3.5 border-t pt-6 text-sm text-muted-foreground">
								<Lock className="size-4 flex-none" />
								<p>
									<b className="font-semibold text-foreground">
										Secure online application:
									</b>{" "}
									coming soon through our approved lending partner.
								</p>
							</div>
						)}
					</Reveal>
				</div>
			</section>

			{/* 4 · FAQ */}
			<section
				className="container-page grid gap-8 pb-24 lg:grid-cols-[1fr_1.4fr] lg:gap-16"
				aria-labelledby="faq-h"
			>
				<div>
					<p className="kicker">Questions</p>
					<h2 id="faq-h" className="h-section mt-3.5">
						Straight answers.
					</h2>
				</div>
				<div>
					<Accordion type="single" collapsible className="border-t">
						{FAQ.map(([q, a]) => (
							<AccordionItem key={q} value={q}>
								<AccordionTrigger className="py-5 text-[17px] font-semibold hover:no-underline">
									{q}
								</AccordionTrigger>
								<AccordionContent className="pb-5 text-[15px] leading-relaxed text-text-2">
									{a}
								</AccordionContent>
							</AccordionItem>
						))}
					</Accordion>
					{/* <p className="mt-8 text-[13px] leading-relaxed text-muted-foreground">
						Financing is subject to credit approval by participating lenders.
						Rates and terms vary by creditworthiness, vehicle and term. Payment
						examples are illustrations only and not an offer of credit.
					</p> */}
				</div>
			</section>
		</>
	);
}
