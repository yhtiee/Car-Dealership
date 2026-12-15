import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { DirectionsButton } from "#/components/common/directions-button";
import { OpenStatus } from "#/components/common/open-status";
import { Reveal } from "#/components/common/reveal";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { useDealer } from "#/lib/dealer";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getSearchOptions } from "#/server/inventory.functions";

export const Route = createFileRoute("/about")({
	loader: () => getSearchOptions(),
	head: () =>
		seo({
			title: "About Us | Used Car Dealer in Everett, WA",
			description: `${site.name} in Everett, WA offers quality pre-owned cars, SUVs and trucks at competitive prices. ${site.slogan}`,
			path: "/about",
		}),
	component: AboutPage,
});

const PROMISES = [
	[
		"The price is the price",
		"Every price is posted online with fees explained up front. No surprises at the desk.",
	],
	[
		"Nothing hidden",
		"History report links on our listings, and any known issues written on the listing.",
	],
	[
		"Take your time",
		"Proper test drives, honest answers, and nobody following you around the lot.",
	],
];

function AboutPage() {
	const dealer = useDealer();
	const { total } = Route.useLoaderData();
	const numbers = [
		[`#${site.dealerLicence}`, "Washington dealer license"],
		["Everett", "Locally owned and operated"],
		[String(total), "Cars in stock today"],
	];
	return (
		<>
			{/* 1 · One statement */}
			<section className="pt-[calc(var(--hdr-h)+28px)] pb-10 lg:pt-[calc(var(--hdr-h)+44px)] lg:pb-14">
				<div className="container-page">
					<Breadcrumbs
						items={[{ label: "Home", to: "/" }, { label: "About" }]}
					/>
					<div className="mt-5 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
						<h1 className="max-w-[15ch] font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(44px,6.4vw,96px)]">
							We only sell cars{" "}
							<span className="text-brand">we'd drive ourselves.</span>
						</h1>
						<p className="lead max-w-[38ch] lg:pb-2">
							We offer quality pre-owned cars, SUVs and trucks at competitive
							prices in Everett, WA.
						</p>
					</div>
				</div>
			</section>
			<Reveal className="container-page">
				<VehiclePhoto
					photo="rav4"
					alt="Quality pre-owned SUV ready for the road"
					className="rounded-2xl"
					sizes="(min-width: 1360px) 1280px, 100vw"
					priority
				/>
			</Reveal>

			{/* 2 · Meet the owner */}
			<section
				className="container-page grid gap-10 py-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center lg:gap-20 lg:py-32"
				aria-label="Meet the owner"
			>
				<Reveal className="overflow-hidden rounded-2xl border bg-surface-inset">
					<img
						src="/profile.jpeg"
						alt={`${site.ownerName}, ${site.ownerTitle} of ${site.name}`}
						width={1280}
						height={1600}
						loading="lazy"
						decoding="async"
						className="aspect-[4/5] size-full object-cover"
					/>
				</Reveal>
				<Reveal delay={60}>
					<p className="kicker">Meet the owner</p>
					<h2 className="mt-5 font-semibold leading-[1.05] tracking-[-0.035em] text-[clamp(32px,3.6vw,52px)]">
						{site.ownerName}
					</h2>
					<p className="mt-2 text-lg text-muted-foreground">
						{site.ownerTitle} of {site.name}
					</p>
					<div className="mt-8 grid max-w-[60ch] gap-5 text-lg leading-relaxed text-text-2">
						<p>
							{site.ownerName} is the founder and owner of {site.name}, an
							independent, licensed motor vehicle dealership based in Everett,
							Washington. As a local entrepreneur with experience in business
							ownership and customer service, Ismail established Auto Royal with
							a commitment to providing quality pre-owned vehicles, transparent
							pricing and a straightforward car-buying experience.
						</p>
						<p>
							Our goal is to build lasting relationships with our customers by
							prioritizing integrity, value and customer satisfaction.
						</p>
					</div>
				</Reveal>
			</section>

			{/* 3 · By the numbers */}
			<section className="border-y" aria-label="By the numbers">
				<dl className="container-page grid grid-cols-2 md:grid-cols-3">
					{numbers.map(([n, l], i) => (
						<Reveal
							key={l}
							delay={i * 40}
							className={`py-10 md:py-14 ${i % 2 ? "pl-6 md:pl-8" : ""} ${i > 0 ? "md:border-l md:pl-8" : ""} ${i >= 2 ? "border-t md:border-t-0" : ""}`}
						>
							<dd className="font-light leading-none tracking-[-0.05em] tabular-nums text-[clamp(44px,5vw,72px)]">
								{n}
							</dd>
							<dt className="mt-3 text-sm text-muted-foreground">{l}</dt>
						</Reveal>
					))}
				</dl>
			</section>

			{/* 5 · Promises */}
			<section
				className="container-page pb-24 lg:pb-32"
				aria-labelledby="prom-h"
			>
				<p className="kicker mb-3.5">What we stand for</p>
				<h2 id="prom-h" className="h-section mb-12">
					Three promises.
				</h2>
				<ol className="grid gap-10 md:grid-cols-3 md:gap-12">
					{PROMISES.map(([t, d], i) => (
						<Reveal as="li" key={t} delay={i * 60} className="border-t pt-6">
							<span className="block font-light leading-none tracking-[-0.04em] text-muted-foreground tabular-nums text-[56px]">
								0{i + 1}
							</span>
							<b className="mt-5 block text-xl tracking-[-0.02em]">{t}</b>
							<p className="mt-2 max-w-[34ch] text-text-2">{d}</p>
						</Reveal>
					))}
				</ol>
			</section>

			{/* 6 · Visit band */}
			<section className="container-page pb-24">
				<div className="force-dark relative isolate overflow-hidden rounded-2xl bg-black px-7 py-12 sm:px-12 lg:px-16 lg:py-20">
					<div
						aria-hidden
						className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_100%_0%,var(--brand-soft),transparent_70%)]"
					/>
					<div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
						<div>
							<h2 className="h-section">Come and see us.</h2>
							<p className="mt-4 text-lg text-text-2">
								{dealer.streetLine}, {dealer.city}, {dealer.region}{" "}
								{dealer.postalCode}. Twenty-five minutes north of Seattle.
							</p>
							<OpenStatus pill className="mt-6" />
						</div>
						<div className="flex flex-wrap gap-3 lg:justify-end">
							<DirectionsButton page="about" />
							<Button asChild variant="outline">
								<Link to="/inventory">
									Browse inventory <ArrowRight />
								</Link>
							</Button>
						</div>
					</div>
				</div>
			</section>
		</>
	);
}
