import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Carousel } from "#/components/carousel/carousel";
import { Reveal } from "#/components/common/reveal";
import {
	FAQS,
	Faq,
	WhatWeDo,
	WhyAutoRoyal,
} from "#/components/home/about-sections";
import { CategoryIndex } from "#/components/home/category-index";
import { FinanceSection } from "#/components/home/finance-section";
import { Hero, VehicleSearch } from "#/components/home/hero";
import { Reviews, VisitUs } from "#/components/home/sections";
import { SellTradeSection } from "#/components/home/sell-trade-section";
import { VehicleSlide } from "#/components/vehicle/vehicle-slide";
import {
	ADMIN_INVENTORY_STORAGE_KEY,
	ADMIN_SYNC_EVENT,
	computeHomeDataFromAdmin,
	readStoredAdminVehicles,
	type SyncedHomeData,
} from "#/lib/admin/home-sync";
import { dealerJsonLd, jsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getHomeData } from "#/server/inventory.functions";

export const Route = createFileRoute("/")({
	loader: () => getHomeData(),
	head: () => {
		const s = seo({
			title: "Trusted Auto Dealer in Everett, WA",
			description:
				"Discover quality pre-owned cars, SUVs and trucks at competitive prices. Exceptional service. Exceptional value.",
			path: "/",
			image: `${site.url}/og/home.jpg`,
			imageAlt:
				"Auto Royal: Trusted Auto Dealer in Everett, WA. Quality pre-owned cars, SUVs and trucks.",
		});
		return {
			...s,
			scripts: [
				dealerJsonLd(),
				jsonLd({
					"@context": "https://schema.org",
					"@type": "FAQPage",
					mainEntity: FAQS.map((f) => ({
						"@type": "Question",
						name: f.q,
						acceptedAnswer: { "@type": "Answer", text: f.a },
					})),
				}),
			],
		};
	},
	component: Home,
});

/** Featured and just-added cars, alternating, each car once. */
function mixLineup<T extends { id: string | number }>(a: T[], b: T[]): T[] {
	const seen = new Set<T["id"]>();
	const out: T[] = [];
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		for (const v of [a[i], b[i]]) {
			if (v && !seen.has(v.id)) {
				seen.add(v.id);
				out.push(v);
			}
		}
	}
	return out;
}

function Home() {
	const initialData = Route.useLoaderData();
	const [homeData, setHomeData] = useState<SyncedHomeData>(initialData);

	useEffect(() => {
		const syncFromAdmin = () => {
			const stored = readStoredAdminVehicles();
			if (stored) {
				setHomeData(computeHomeDataFromAdmin(stored));
			} else {
				setHomeData(initialData);
			}
		};
		syncFromAdmin();

		const onStorage = (e: StorageEvent) => {
			if (e.key === ADMIN_INVENTORY_STORAGE_KEY) syncFromAdmin();
		};
		window.addEventListener("storage", onStorage);
		window.addEventListener(ADMIN_SYNC_EVENT, syncFromAdmin);
		return () => {
			window.removeEventListener("storage", onStorage);
			window.removeEventListener(ADMIN_SYNC_EVENT, syncFromAdmin);
		};
	}, [initialData]);

	const { featured, recent, total, makes, modelsByMake, categoryStats } =
		homeData;
	const lineup = mixLineup(featured, recent);

	return (
		<>
			<Hero options={{ makes, modelsByMake, total }} />
			<VehicleSearch options={{ makes, modelsByMake, total }} />

			<section className="section" aria-labelledby="deals-h">
				<Reveal className="container-page">
					<div className="section-head">
						<p className="kicker mb-4">Featured vehicles</p>
						<h2 id="deals-h" className="h-section">
							Best Quality <span className="text-brand">Used Car Deals</span>
						</h2>
						<p className="lead mx-auto mt-5 max-w-[58ch]">
							Drive your next car for less with the best used car deals,
							affordable used car deals, SUV used car deals and used trucks
							curated just for you.
						</p>
					</div>
				</Reveal>
				<Carousel
					label="Featured and just added vehicles"
					variant="cards"
					autoplay={5000}
				>
					{lineup.map((v) => (
						<VehicleSlide key={v.id} vehicle={v} />
					))}
				</Carousel>
			</section>

			<CategoryIndex stats={categoryStats} />

			<FinanceSection />

			<SellTradeSection />
			<WhatWeDo />
			<WhyAutoRoyal />
			<Reviews />
			<Faq />
			<VisitUs />
		</>
	);
}
