import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Carousel } from "#/components/carousel/carousel";
import { Reveal } from "#/components/common/reveal";
import { CategoryIndex } from "#/components/home/category-index";
import { FinanceSection } from "#/components/home/finance-section";
import { Hero } from "#/components/home/hero";
import { Reviews, TrustStrip, VisitUs } from "#/components/home/sections";
import { SellTradeSection } from "#/components/home/sell-trade-section";
import { SectionHeading } from "#/components/layout/page-header";
import { VehicleSlide } from "#/components/vehicle/vehicle-slide";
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
	const { featured, recent, total, makes, modelsByMake, categoryStats } =
		Route.useLoaderData();

	return (
		<>
			<Hero options={{ makes, modelsByMake, total }} />
			<TrustStrip />

			<section className="py-20 lg:py-30" aria-labelledby="lineup-h">
				<Reveal className="container-page">
					<SectionHeading
						kicker="Featured Vehicles"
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

			<CategoryIndex stats={categoryStats} total={total} />

			<section className="pb-20 lg:pb-30" aria-labelledby="recent-h">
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
				{/* <p className="container-page mt-4.5 text-[13px] leading-relaxed text-muted-foreground">
					{ESTIMATE_FOOTNOTE}
				</p> */}
			</section>

			<FinanceSection />

			<SellTradeSection />
			<Reviews />
			<VisitUs />
		</>
	);
}
