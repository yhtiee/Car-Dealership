import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeftRight, ArrowUpRight, BadgeDollarSign } from "lucide-react";
import { Reveal } from "#/components/common/reveal";
import {
	DescribeArt,
	HomeArt,
	OfferArt,
	PaidArt,
	PickArt,
	SellArt,
	TradeArt,
	ValueArt,
} from "#/components/sell/sell-illustrations";

const PANELS = [
	{
		key: "sell",
		label: "Sell it",
		Icon: BadgeDollarSign,
		title: "Cash for your car.",
		steps: [
			{ text: "Describe it", Art: DescribeArt },
			{ text: "Offer in 1 day", Art: OfferArt },
			{ text: "Paid same day", Art: PaidArt },
		],
		cta: "Get my offer",
		to: "/sell-your-car" as const,
		Art: SellArt,
		theme: "force-light bg-white",
	},
	{
		key: "trade",
		label: "Trade it",
		Icon: ArrowLeftRight,
		title: "Trade up in one visit.",
		steps: [
			{ text: "Pick your next car", Art: PickArt },
			{ text: "We value yours", Art: ValueArt },
			{ text: "Drive home", Art: HomeArt },
		],
		cta: "Start my trade-in",
		to: "/trade-in" as const,
		Art: TradeArt,
		theme: "force-dark bg-[#0d0d0d]",
	},
];

/**
 * Sell or trade: a cream band (a rest from the black) holding two contrasting "doors",
 * white for selling and black for trading, joined by a gold "or". The hovered door
 * widens on desktop. Forms live on /sell-your-car and /trade-in.
 */
export function SellTradeSection() {
	return (
		<section
			className="force-light bg-[#f6f1e7] py-20 lg:py-30"
			aria-labelledby="st-h"
		>
			<div className="container-page">
				<Reveal className="mx-auto mb-10 max-w-[720px] text-center lg:mb-14">
					<p className="kicker">Sell or trade</p>
					<h2 id="st-h" className="h-section mt-3.5">
						Two ways to move <span className="text-brand">your car.</span>
					</h2>
				</Reveal>

				<div className="relative flex flex-col gap-4 lg:min-h-[600px] lg:flex-row lg:gap-5">
					{PANELS.map(
						({ key, label, Icon, title, steps, cta, to, Art, theme }, i) => (
							<Link
								key={key}
								to={to}
								className={cn(
									"group relative isolate flex min-w-0 flex-col overflow-hidden rounded-[32px] p-6 text-foreground shadow-[0_40px_80px_-50px_rgb(60_40_0/0.55)] transition-[flex-grow] duration-500 ease-out-expo sm:p-9 lg:flex-1 lg:hover:flex-[1.3]",
									theme,
								)}
							>
								<div
									aria-hidden
									className="absolute inset-0 -z-10 bg-[radial-gradient(70%_60%_at_50%_0%,var(--brand-soft),transparent_70%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
								/>

								<div className="flex items-center justify-between gap-4">
									<span className="inline-flex items-center gap-2 rounded-full border border-border-strong px-3.5 py-1.5 text-[13px] font-semibold">
										<Icon className="size-4 text-brand" /> {label}
									</span>
									<span className="font-mono text-xs text-muted-foreground tabular-nums">
										0{i + 1} / 02
									</span>
								</div>

								<Art className="mx-auto mt-6 w-full max-w-[460px] transition-transform duration-500 ease-out-expo group-hover:scale-[1.04] lg:mt-auto" />

								<div className="mt-6 lg:mt-auto">
									<h3 className="font-semibold leading-[1.02] tracking-[-0.035em] text-[clamp(30px,3vw,44px)]">
										{title}
									</h3>
									<ol className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
										{steps.map(({ text, Art: StepIll }, n) => (
											<li
												key={text}
												className="grid content-start justify-items-center gap-2 rounded-2xl bg-chip p-2.5 text-center sm:p-3"
											>
												<StepIll
													className="h-11 w-full sm:h-12"
													delay={300 + n * 150}
												/>
												<span className="text-[12px] font-medium leading-tight sm:text-[13px]">
													<span className="mr-1 font-mono text-[10px] font-semibold text-brand sm:text-[11px]">
														0{n + 1}
													</span>
													{text}
												</span>
											</li>
										))}
									</ol>
									<div className="mt-7 flex items-center justify-between gap-4 border-t pt-5">
										<span className="text-[15px] font-semibold">{cta}</span>
										<span className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-300 group-hover:rotate-45">
											<ArrowUpRight className="size-5" />
										</span>
									</div>
								</div>
							</Link>
						),
					)}

					{/* The "or" medallion joining the two doors */}
					<span
						aria-hidden
						className="pointer-events-none absolute top-1/2 left-1/2 z-10 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[var(--acc-d)] bg-[#f6f1e7] font-semibold text-[15px] text-[#3f3f3f] lg:size-16"
					>
						or
					</span>
				</div>
			</div>
		</section>
	);
}
