import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	ArrowUpRight,
	Car,
	FileSearch,
	HandCoins,
	Plus,
	Repeat,
	Search,
	Wallet,
} from "lucide-react";
import { Accordion as AccordionPrimitive } from "radix-ui";
import { Reveal } from "#/components/common/reveal";
import { DAY_NAMES, hoursLabel, WEEK_ORDER } from "#/lib/hours";
import { site } from "#/lib/site";

/** Shared centred header, same scale as the other home sections. */
function Header({
	id,
	kicker,
	children,
	lead,
}: {
	id: string;
	kicker?: string;
	children: React.ReactNode;
	lead: string;
}) {
	return (
		<Reveal className="section-head">
			{kicker && <p className="kicker mb-4">{kicker}</p>}
			<h2 id={id} className="h-section">
				{children}
			</h2>
			<p className="lead mx-auto mt-5 max-w-[52ch]">{lead}</p>
		</Reveal>
	);
}

/* ------------------------------------------------------------------ */
/* What we do: a hairline grid of six services                         */
/* ------------------------------------------------------------------ */

const SERVICES = [
	{
		Icon: Car,
		title: "Quality used cars",
		text: "Luxury, classic, premium and everyday cars, SUVs and trucks, hand-picked and ready to drive.",
		to: "/inventory",
	},
	{
		Icon: Wallet,
		title: "Financing",
		text: "We line up lenders and walk you through every number. Bring your own pre-approval if you have one.",
		to: "/financing",
	},
	{
		Icon: Repeat,
		title: "Trade-ins",
		text: "Put your current car toward your next one with a fair, clearly explained offer.",
		to: "/trade-in",
	},
	{
		Icon: HandCoins,
		title: "We buy cars",
		text: "Selling outright? Get a real number, usually within one business day.",
		to: "/sell-your-car",
	},
	{
		Icon: Search,
		title: "Car finder",
		text: "Can't see what you want? Tell us the car and we'll go and find it for you.",
		to: "/contact",
	},
	{
		Icon: FileSearch,
		title: "History reports",
		text: "Every car comes with its history report, so you know exactly what you're buying.",
		to: "/inventory",
	},
] as const;

export function WhatWeDo() {
	return (
		<section className="section" aria-labelledby="wwd-h">
			<div className="container-page">
				<Header
					id="wwd-h"
					lead="Everything you need to buy, finance, sell or trade a car, under one roof in Everett, WA."
				>
					What We <span className="text-brand">Do</span>
				</Header>

				<ul className="grid gap-px overflow-hidden rounded-[28px] border bg-border sm:grid-cols-2 lg:grid-cols-3">
					{SERVICES.map(({ Icon, title, text, to }, i) => (
						<Reveal
							as="li"
							key={title}
							delay={(i % 3) * 60}
							className="bg-background"
						>
							<Link
								to={to}
								className="group relative flex h-full flex-col gap-5 p-6 transition-colors hover:bg-hover sm:p-8 lg:p-10"
							>
								{/* gold line grows across the top on hover */}
								<span
									aria-hidden
									className="absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-brand transition-transform duration-500 ease-out-expo group-hover:scale-x-100"
								/>
								<div className="flex items-center justify-between">
									<span className="font-mono text-xs font-semibold text-brand tabular-nums">
										0{i + 1}
									</span>
									<ArrowUpRight className="size-5 text-muted-foreground opacity-0 transition-[opacity,translate] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
								</div>
								<Icon className="size-7 text-foreground" strokeWidth={1.5} />
								<div>
									<h3 className="text-xl font-semibold tracking-[-0.02em]">
										{title}
									</h3>
									<p className="mt-2 text-[15px] leading-relaxed text-text-2">
										{text}
									</p>
								</div>
							</Link>
						</Reveal>
					))}
				</ul>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */
/* Why work with Auto Royal: slogan card + four reasons                */
/* ------------------------------------------------------------------ */

const REASONS = [
	{
		title: "Hand-picked stock",
		text: "We only list cars we'd be happy to drive ourselves, from everyday commuters to rare classics.",
	},
	{
		title: "Prices you can see",
		text: "Every price is posted online with fees shown. No surprises at the desk.",
	},
	{
		title: "No pressure, ever",
		text: "Take your time, ask anything and test drive as much as you like. You decide when you're ready.",
	},
	{
		title: "Local and accountable",
		text: `A licensed Everett dealership (DL #${site.dealerLicence}). We're here after the sale, not just before it.`,
	},
];

export function WhyAutoRoyal() {
	return (
		<section className="section" aria-labelledby="why-h">
			<div className="container-page">
				<Header
					id="why-h"
					lead="A small, independent dealership that treats every buyer the way we'd want to be treated."
				>
					Why Work With <span className="text-brand">Auto Royal</span>
				</Header>

				<div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8">
					<Reveal className="relative isolate flex min-h-[320px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#0a0a0a] p-8 text-white lg:p-12">
						<span
							aria-hidden
							className="absolute -top-24 -right-24 -z-10 size-72 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--acc-d)_45%,transparent),transparent)]"
						/>
						<span
							aria-hidden
							className="font-serif text-[120px] leading-[0.6] text-acc-d-text"
						>
							“
						</span>
						<div>
							<p className="text-[clamp(30px,3.2vw,46px)] font-semibold leading-[1.05] tracking-[-0.035em]">
								Drive Royal.
								<br />
								<span className="text-acc-d-text">Drive with Confidence.</span>
							</p>
							<p className="mt-5 text-sm text-white/65">
								{site.name} · {site.address.city}, {site.address.region}
							</p>
						</div>
					</Reveal>

					<ol className="grid sm:grid-cols-2">
						{REASONS.map((r, i) => (
							<Reveal
								as="li"
								key={r.title}
								delay={i * 60}
								className={cn(
									"border-t py-7 sm:px-6 lg:px-8",
									i % 2 === 0 ? "sm:pl-0 lg:pl-0" : "sm:border-l",
								)}
							>
								<span className="inline-flex items-center gap-3 text-sm font-semibold text-brand">
									<span className="h-px w-6 bg-current" aria-hidden />0{i + 1}
								</span>
								<h3 className="mt-4 text-2xl font-semibold tracking-[-0.025em]">
									{r.title}
								</h3>
								<p className="mt-2 text-[15px] leading-relaxed text-text-2">
									{r.text}
								</p>
							</Reveal>
						))}
					</ol>
				</div>
			</div>
		</section>
	);
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                 */
/* ------------------------------------------------------------------ */

/** "Monday – Friday: 9 AM – 7 PM, Saturday: 9 AM – 6 PM, Sunday: Closed" from site.hours. */
function hoursSummary(): string {
	const groups: { from: number; to: number; label: string }[] = [];
	for (const d of WEEK_ORDER) {
		const label = hoursLabel(d);
		const last = groups.at(-1);
		if (last && last.label === label) last.to = d;
		else groups.push({ from: d, to: d, label });
	}
	return groups
		.map(
			(g) =>
				`${DAY_NAMES[g.from]}${g.from === g.to ? "" : ` – ${DAY_NAMES[g.to]}`}: ${g.label}`,
		)
		.join(", ");
}

export const FAQS: { q: string; a: string }[] = [
	{
		q: "Do you offer financing?",
		a: "Yes. Start a short financing enquiry and we'll line up options from our lenders and explain every number. Our website forms never ask for your SSN or bank details, and you're welcome to bring a pre-approval from your own bank or credit union.",
	},
	{
		q: "Can I trade in my current car?",
		a: "Absolutely. Tell us about your car and we'll give you a real offer, usually within one business day. You can put it toward any car on our lot.",
	},
	{
		q: "Will you buy my car even if I'm not buying one?",
		a: "Yes. We buy cars outright. Send us the details and a few photos and we'll come back with a number.",
	},
	{
		q: "Do your cars come with a history report?",
		a: "Every car on our lot comes with its vehicle history report, so you can see its past before you commit.",
	},
	{
		q: "Can I test drive before I buy?",
		a: "Of course. Book a test drive online or just ask. We'll have the car ready when you arrive. Please bring a valid driver's licence.",
	},
	{
		q: "Are your prices negotiable?",
		a: "Our prices are posted online with fees shown, so you know where you stand. You're always welcome to make an offer on any vehicle.",
	},
	{
		q: "What if I can't find the car I want?",
		a: "Use “Get a free car quote” and tell us the make, model, budget and timing. We'll look for the right car and get back to you.",
	},
	{
		q: "Where are you and when are you open?",
		a: `We're at ${site.address.street}, ${site.address.city}, ${site.address.region} ${site.address.postalCode}. Hours: ${hoursSummary()}.`,
	},
];

export function Faq() {
	return (
		<section className="section" aria-labelledby="faq-h">
			<div className="container-page">
				<Header
					id="faq-h"
					lead="Quick answers about buying, financing, selling and trading with us."
				>
					Frequently Asked <span className="text-brand">Questions</span>
				</Header>

				<Reveal className="mx-auto max-w-[860px]">
					<AccordionPrimitive.Root
						type="single"
						collapsible
						defaultValue="0"
						className="border-t"
					>
						{FAQS.map((f, i) => (
							<AccordionPrimitive.Item
								key={f.q}
								value={String(i)}
								className="group border-b"
							>
								<AccordionPrimitive.Header>
									<AccordionPrimitive.Trigger className="flex w-full cursor-pointer items-center gap-5 py-6 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:py-7">
										<span className="hidden w-8 flex-none font-mono text-xs font-semibold text-muted-foreground tabular-nums transition-colors group-data-[state=open]:text-brand sm:block">
											0{i + 1}
										</span>
										<span className="flex-1 text-lg font-semibold tracking-[-0.02em] sm:text-xl">
											{f.q}
										</span>
										<span className="grid size-10 flex-none place-items-center rounded-full border border-border-strong transition-[background-color,border-color,color,rotate] duration-300 group-data-[state=open]:rotate-45 group-data-[state=open]:border-primary group-data-[state=open]:bg-primary group-data-[state=open]:text-primary-foreground">
											<Plus className="size-4" />
										</span>
									</AccordionPrimitive.Trigger>
								</AccordionPrimitive.Header>
								<AccordionPrimitive.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
									<p className="max-w-[64ch] pr-14 pb-7 text-[15px] leading-relaxed text-text-2 sm:pl-13 sm:text-base">
										{f.a}
									</p>
								</AccordionPrimitive.Content>
							</AccordionPrimitive.Item>
						))}
					</AccordionPrimitive.Root>
				</Reveal>
			</div>
		</section>
	);
}
