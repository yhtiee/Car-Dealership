import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Navigation, User } from "lucide-react";
import { Carousel } from "#/components/carousel/carousel";
import { OpenStatus } from "#/components/common/open-status";
import { Reveal } from "#/components/common/reveal";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import type { PhotoKey } from "#/lib/images";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getSearchOptions } from "#/server/inventory.functions";

export const Route = createFileRoute("/about")({
	loader: () => getSearchOptions(),
	head: () =>
		seo({
			title: "About Us | Used Car Dealer in Everett, WA",
			description: `${site.name} in Everett, WA specializes in quality pre-owned classic cars, high-end luxury, premium and everyday vehicles, SUVs and trucks. ${site.slogan}`,
			path: "/about",
		}),
	component: AboutPage,
});

const INSIDE: { photo: PhotoKey; caption: string }[] = [
	{ photo: "mustang67", caption: "Every car gets a proper once-over" },
	{ photo: "gauge", caption: "Gauges, lights, every switch" },
	{ photo: "ramInterior", caption: "Detailed before it's photographed" },
	{ photo: "sl190", caption: "Classics, driven not just displayed" },
	{ photo: "g911", caption: "Air-cooled and well looked after" },
	{ photo: "belair", caption: "Restorations we stand behind" },
];

const NUMBERS = [
	["[X]", "Years in Everett"],
	["[X]+", "Cars sold"],
	["4.9", "Google rating (sample)"],
];

const PROMISES = [
	[
		"The price is the price",
		"Every price is posted online with fees explained up front. No surprises at the desk.",
	],
	[
		"Nothing hidden",
		"A history report with every car, and any known issues written on the listing.",
	],
	[
		"Take your time",
		"Proper test drives, honest answers, and nobody following you around the lot.",
	],
];

function AboutPage() {
	const { total } = Route.useLoaderData();
	const numbers = [...NUMBERS, [String(total), "Cars in stock today"]];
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
							{site.slogan} {site.name} specializes in quality pre-owned
							classic, high-end luxury, premium and everyday cars, SUVs and
							trucks in Everett, WA.
						</p>
					</div>
				</div>
			</section>
			<Reveal className="container-page">
				<VehiclePhoto
					photo="classics911"
					alt="A row of classic Porsche 911s parked together"
					className="rounded-[28px]"
					sizes="(min-width: 1360px) 1280px, 100vw"
					priority
				/>
			</Reveal>

			{/* 2 · Owner's note */}
			<section
				className="container-page grid gap-10 py-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center lg:gap-20 lg:py-32"
				aria-label="A note from the owner"
			>
				<Reveal className="grid aspect-[4/5] place-content-center justify-items-center gap-2.5 rounded-[28px] border-[1.5px] border-dashed border-border-strong bg-surface-inset text-center text-sm text-muted-foreground">
					<User className="size-8" />
					Owner portrait
					<br />
					(client photo)
				</Reveal>
				<Reveal delay={60}>
					<p className="kicker">A note from the owner</p>
					<blockquote className="mt-6">
						<p className="font-medium leading-[1.15] tracking-[-0.03em] text-[clamp(28px,3.4vw,46px)]">
							"Buying a used car shouldn't feel like a gamble. If I wouldn't
							park it in my own driveway, it doesn't go on our lot."
						</p>
						<footer className="mt-8 flex items-center gap-4">
							<span className="h-px w-10 bg-brand" />
							<span>
								<b className="block font-semibold">[Owner name]</b>
								<span className="text-sm text-muted-foreground">
									Owner, {site.name}
								</span>
							</span>
						</footer>
					</blockquote>
					<p className="mt-8 max-w-[56ch] text-lg leading-relaxed text-text-2">
						[Placeholder story, to be written with the owner.] From a weekend
						classic to a daily SUV, we post the real price, include the history
						report and give you the time you need to decide.
					</p>
				</Reveal>
			</section>

			{/* 3 · By the numbers */}
			<section className="border-y" aria-label="By the numbers">
				<dl className="container-page grid grid-cols-2 md:grid-cols-4">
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

			{/* 4 · Inside the dealership */}
			<section className="py-24 lg:py-32" aria-labelledby="inside-h">
				<div className="container-page mb-8 flex items-end justify-between gap-6">
					<div>
						<p className="kicker mb-3.5">Inside the dealership</p>
						<h2 id="inside-h" className="h-section">
							Where the work happens.
						</h2>
					</div>
					<p className="hidden text-[13px] text-muted-foreground md:block">
						Placeholder photography
					</p>
				</div>
				<Carousel label="Inside the dealership" variant="cards">
					{INSIDE.map((x) => (
						<figure key={x.photo}>
							<div className="overflow-hidden rounded-[18px] ring-1 ring-border">
								<VehiclePhoto
									photo={x.photo}
									alt={x.caption}
									sizes="(min-width: 1024px) 410px, 76vw"
								/>
							</div>
							<figcaption className="mt-3 text-[15px] text-text-2">
								{x.caption}
							</figcaption>
						</figure>
					))}
				</Carousel>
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
				<div className="force-dark relative isolate overflow-hidden rounded-[28px] bg-black px-7 py-12 sm:px-12 lg:px-16 lg:py-20">
					<div
						aria-hidden
						className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_100%_0%,var(--brand-soft),transparent_70%)]"
					/>
					<div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
						<div>
							<h2 className="h-section">Come and see us.</h2>
							<p className="mt-4 text-lg text-text-2">
								{site.address.street}, {site.address.city},{" "}
								{site.address.region} {site.address.postalCode}. Twenty-five
								minutes north of Seattle.
							</p>
							<OpenStatus pill className="mt-6" />
						</div>
						<div className="flex flex-wrap gap-3 lg:justify-end">
							<Button asChild>
								<a
									href={site.mapsDirections}
									target="_blank"
									rel="noopener noreferrer"
								>
									<Navigation /> Directions
								</a>
							</Button>
							<Button asChild variant="outline">
								<Link to="/inventory">
									Browse inventory <ArrowRight />
								</Link>
							</Button>
						</div>
					</div>
				</div>
				<p className="mt-4 text-[13px] text-muted-foreground">
					Figures in brackets are placeholders for the client to confirm. WA
					Dealer License #{site.dealerLicence}.
				</p>
			</section>
		</>
	);
}
