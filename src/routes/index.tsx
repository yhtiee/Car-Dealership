import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Carousel } from "#/components/carousel/carousel";
import { Reveal } from "#/components/common/reveal";
import { PaymentCalculator } from "#/components/finance/payment-calculator";
import { Hero } from "#/components/home/hero";
import {
	Categories,
	Reviews,
	SellBand,
	Spotlight,
	TrustStrip,
	VisitUs,
} from "#/components/home/sections";
import { SectionHeading } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { VehicleSlide } from "#/components/vehicle/vehicle-slide";
import { ESTIMATE_FOOTNOTE } from "#/lib/finance";
import { HERO } from "#/lib/images";
import { dealerJsonLd, seo } from "#/lib/seo";
import { getHomeData } from "#/server/inventory.functions";

export const Route = createFileRoute("/")({
	loader: () => getHomeData(),
	head: () => {
		const s = seo({
			title: "Quality Pre-Owned Luxury, Classic & Everyday Cars in Everett, WA",
			description:
				"Drive Royal. Drive with Confidence. Quality pre-owned classic cars, high-end luxury, premium and everyday vehicles, SUVs and trucks in Everett, WA.",
			path: "/",
		});
		return { ...s, scripts: [dealerJsonLd()] };
	},
	component: Home,
});

function Home() {
	const { featured, recent, categoryCounts, total, makes, modelsByMake } =
		Route.useLoaderData();
	const all = [...featured, ...recent];
	const priceOf = (stock: string, fallback: number) =>
		all.find((v) => v.stock === stock)?.price ?? fallback;
	const spotlightSlug = "2021-porsche-911-turbo-s-stk1041";

	return (
		<>
			<Hero
				options={{ makes, modelsByMake, total }}
				heroPrice={{
					dark: priceOf(HERO.dark.stock, 16900),
					light: priceOf(HERO.light.stock, 164900),
				}}
			/>
			<TrustStrip />

			<section className="py-20 lg:py-30" aria-labelledby="lineup-h">
				<Reveal className="container-page">
					<SectionHeading
						kicker="Featured"
						title="The line-up"
						id="lineup-h"
						action={
							<Link
								to="/inventory"
								className="inline-flex items-center gap-2 text-[15px] font-semibold hover:text-brand"
							>
								All {total} vehicles <ArrowRight className="size-4" />
							</Link>
						}
					/>
				</Reveal>
				<Carousel label="Featured line-up" variant="hero">
					{featured.map((v) => (
						<VehicleSlide key={v.id} vehicle={v} size="hero" />
					))}
				</Carousel>
			</section>

			<Categories counts={categoryCounts} />
			<Spotlight slug={spotlightSlug} />

			<section className="py-20 lg:py-30" aria-labelledby="recent-h">
				<Reveal className="container-page">
					<SectionHeading
						kicker="Recently added"
						title="Fresh in this week"
						id="recent-h"
						action={
							<Link
								to="/inventory"
								search={{ sort: "newest" }}
								className="inline-flex items-center gap-2 text-[15px] font-semibold hover:text-brand"
							>
								See what's new <ArrowRight className="size-4" />
							</Link>
						}
					/>
				</Reveal>
				<Carousel label="Recently added" variant="cards">
					{recent.map((v) => (
						<VehicleSlide key={v.id} vehicle={v} />
					))}
				</Carousel>
				<p className="container-page mt-4.5 text-[13px] leading-relaxed text-muted-foreground">
					{ESTIMATE_FOOTNOTE}
				</p>
			</section>

			<section className="pb-20 lg:pb-30" aria-labelledby="fin-h">
				<div className="container-page">
					<div className="grid gap-9 rounded-[28px] border bg-[radial-gradient(70%_55%_at_100%_0%,var(--brand-soft),transparent_70%),var(--card)] px-5 py-7 shadow-card lg:grid-cols-[5fr_7fr] lg:gap-16 lg:p-16">
						<Reveal>
							<p className="kicker">Financing</p>
							<h2 id="fin-h" className="h-section mt-3.5">
								See the payment, not the pressure.
							</h2>
							<p className="lead mt-4.5 mb-6.5">
								Play with the numbers here. When you're ready, a two-minute
								enquiry. No SSN on this site, ever.
							</p>
							<div className="flex flex-wrap gap-3">
								<Button asChild>
									<Link to="/financing" hash="enquiry">
										Financing enquiry
									</Link>
								</Button>
								<Button asChild variant="outline">
									<Link to="/financing">How it works</Link>
								</Button>
							</div>
						</Reveal>
						<Reveal delay={80}>
							<PaymentCalculator />
						</Reveal>
					</div>
				</div>
			</section>

			<SellBand />
			<Reviews />
			<VisitUs />
		</>
	);
}
