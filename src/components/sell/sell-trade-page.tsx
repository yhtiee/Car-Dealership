import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { Reveal } from "#/components/common/reveal";
import { Breadcrumbs } from "#/components/layout/page-header";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import type { PhotoKey } from "#/lib/images";
import { disclosures } from "#/lib/site";
import type { Vehicle } from "#/types/vehicle";
import { SellFlow } from "./sell-flow";

const WE_BUY: { label: string; photo: PhotoKey }[] = [
	{ label: "Commuters", photo: "corolla" },
	{ label: "SUVs", photo: "rav4" },
	{ label: "Trucks", photo: "f150" },
	{ label: "Sedans", photo: "camry" },
];

/** Sell / Trade-in page: a short guided form plus what happens next. */
export function SellTradePage({
	mode,
	vehicles,
	initialStock,
}: {
	mode: "sell" | "trade";
	vehicles?: Vehicle[];
	initialStock?: string;
}) {
	const sell = mode === "sell";
	const timeline = sell
		? [
				["Today", "Three short steps: your car, photos, your details."],
				[
					"Within 1 business day",
					"We send a preliminary, no-obligation offer.",
				],
				[
					"When it suits you",
					"We inspect the car in Everett and verify the title.",
				],
				["Once verified", "Get paid. We confirm and handle any loan payoff."],
			]
		: [
				["Today", "Pick your next car (optional) and tell us about yours."],
				["Within 1 business day", "We send a preliminary trade-in value."],
				["When it suits you", "Test drive while we inspect your trade."],
				["Same day", "Drive home in your next car."],
			];

	return (
		<>
			<section className="pt-[calc(var(--hdr-h)+28px)] pb-10 lg:pt-[calc(var(--hdr-h)+44px)] lg:pb-14">
				<div className="container-page">
					<Breadcrumbs
						items={[
							{ label: "Home", to: "/" },
							{ label: sell ? "Sell your car" : "Trade in" },
						]}
					/>
					<div className="mt-5 grid gap-5 lg:grid-cols-[1fr_auto] lg:items-end">
						<h1 className="max-w-[14ch] font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(44px,6vw,84px)]">
							{sell ? "Sell your car." : "Trade in."}{" "}
							<span className="text-brand">
								{sell ? "Get a fair number." : "Trade up."}
							</span>
						</h1>
						<p className="lead max-w-[40ch] lg:pb-2">
							{sell ? (
								<>
									A preliminary offer, usually within one business day. Trading
									in instead?{" "}
									<Link
										to="/trade-in"
										className="font-semibold text-foreground underline decoration-brand underline-offset-4"
									>
										Trade it in
									</Link>
									.
								</>
							) : (
								<>
									Put your car toward your next one, in one visit. Just selling?{" "}
									<Link
										to="/sell-your-car"
										className="font-semibold text-foreground underline decoration-brand underline-offset-4"
									>
										Sell it to us
									</Link>
									.
								</>
							)}
						</p>
					</div>
				</div>
			</section>

			<section className="container-page grid grid-cols-[minmax(0,1fr)] gap-10 pb-24 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)] lg:items-start lg:gap-14">
				<SellFlow mode={mode} vehicles={vehicles} initialStock={initialStock} />

				<aside className="grid gap-10 lg:sticky lg:top-[calc(var(--hdr-h)+24px)]">
					<Reveal>
						<p className="kicker mb-5">What happens next</p>
						<ol className="relative grid gap-6 border-l border-border-strong pl-6">
							{timeline.map(([when, what], i) => (
								<li key={when} className="relative">
									<span
										aria-hidden
										className={`absolute top-1.5 -left-[29px] size-2.5 rounded-full ${i === 0 ? "bg-brand" : "bg-border-strong"}`}
									/>
									<p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
										{when}
									</p>
									<p className="mt-1 text-[15px] text-text-2">{what}</p>
								</li>
							))}
						</ol>
					</Reveal>

					<Reveal delay={60}>
						<p className="kicker mb-4">We buy everything</p>
						<div className="grid grid-cols-2 gap-2.5">
							{WE_BUY.map((w) => (
								<div key={w.label}>
									<div className="overflow-hidden rounded-xl ring-1 ring-border">
										<VehiclePhoto photo={w.photo} alt="" sizes="180px" />
									</div>
									<p className="mt-1.5 text-[13px] font-medium text-text-2">
										{w.label}
									</p>
								</div>
							))}
						</div>
						<p className="mt-4 text-[13px] text-muted-foreground">
							Paid off or not. Running or not. Cars, SUVs and trucks of all
							makes and models.
						</p>
					</Reveal>

					<p className="flex gap-3 rounded-2xl bg-brand-soft p-4 text-sm leading-relaxed text-text-2">
						<ShieldCheck className="mt-0.5 size-[18px] flex-none text-brand" />
						We only ask for what we need to value your car. Never your SSN or
						bank details.
					</p>
					<p className="text-[13px] leading-relaxed text-muted-foreground">
						{disclosures.preliminaryOffer}
					</p>
				</aside>
			</section>
		</>
	);
}
