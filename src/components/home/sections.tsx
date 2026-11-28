import { Link } from "@tanstack/react-router";
import {
	ArrowRight,
	FileText,
	MapPin,
	MessageSquare,
	Navigation,
	Star,
	Tag,
} from "lucide-react";
import { MapPlaceholder } from "#/components/common/map-placeholder";
import { HoursTable, OpenStatus } from "#/components/common/open-status";
import { Reveal } from "#/components/common/reveal";
import { SectionHeading } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { photoUrl } from "#/lib/images";
import { site } from "#/lib/site";
import { CATEGORIES, CATEGORY_META, type Category } from "#/types/vehicle";

export function TrustStrip() {
	const items = [
		{ Icon: Star, title: "4.9 Google rating", sub: "Sample until connected" },
		{ Icon: FileText, title: "History report", sub: "Included with every car" },
		{
			Icon: Tag,
			title: "Transparent pricing",
			sub: "Posted online, fees shown",
		},
		{ Icon: MapPin, title: "Everett, WA", sub: "Snohomish County" },
	];
	return (
		<Reveal className="container-page border-b">
			<ul className="grid grid-cols-2 lg:grid-cols-4">
				{items.map(({ Icon, title, sub }, i) => (
					<li
						key={title}
						className={`flex items-center gap-3.5 py-5 lg:border-l lg:px-6 lg:py-8 lg:first:border-l-0 lg:first:pl-0 ${i > 1 ? "border-t lg:border-t-0" : ""}`}
					>
						<span className="grid size-10 flex-none place-items-center rounded-full bg-brand-soft text-brand">
							<Icon className="size-[18px]" />
						</span>
						<span>
							<b className="block text-[15px] font-semibold leading-tight">
								{title}
							</b>
							<span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
								{sub}
							</span>
						</span>
					</li>
				))}
			</ul>
		</Reveal>
	);
}

export function Categories({ counts }: { counts: Record<Category, number> }) {
	return (
		<section className="pb-20 lg:pb-30" aria-labelledby="cat-h">
			<div className="container-page">
				<SectionHeading
					kicker="Shop by category"
					title="Pick your lane"
					id="cat-h"
				/>
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
					{CATEGORIES.map((c, i) => (
						<Reveal key={c} delay={i * 40}>
							<Link
								to="/inventory"
								search={{ category: c }}
								className="group block overflow-hidden rounded-[var(--radius)] border bg-card shadow-card transition-colors hover:border-border-strong"
							>
								<VehiclePhoto
									photo={CATEGORY_META[c].photo}
									alt={`${CATEGORY_META[c].label} vehicles`}
									sizes="(min-width: 1024px) 33vw, 50vw"
								/>
								<div className="flex items-center justify-between gap-2.5 p-3 sm:px-4 sm:py-3.5">
									<div>
										<b className="text-base font-semibold tracking-[-0.02em] sm:text-lg">
											{CATEGORY_META[c].label}
										</b>
										<span className="mt-0.5 hidden text-[13px] text-muted-foreground sm:block">
											{CATEGORY_META[c].blurb}
										</span>
									</div>
									<span className="inline-flex flex-none items-center gap-1 rounded-full bg-chip px-3 py-1.5 text-[13px] font-semibold tabular-nums transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
										{counts[c]} <ArrowRight className="size-3.5" />
									</span>
								</div>
							</Link>
						</Reveal>
					))}
				</div>
			</div>
		</section>
	);
}

/** Spotlight: original approved structure (full-bleed photo, story over it). Always a dark island. */
export function Spotlight({ slug }: { slug: string }) {
	return (
		<section
			className="force-dark spot-scrim relative isolate flex min-h-[640px] items-end overflow-hidden bg-black lg:min-h-[860px]"
			aria-labelledby="spot-h"
		>
			<img
				src={photoUrl("turbosRear", 2000)}
				srcSet={`${photoUrl("turbosRear", 1000)} 1000w, ${photoUrl("turbosRear", 2000)} 2000w`}
				sizes="100vw"
				alt="Rear of a grey 2021 Porsche 911 Turbo S beaded with rain, light bar glowing"
				loading="lazy"
				className="absolute inset-0 size-full object-cover opacity-[0.86]"
			/>
			<div className="container-page relative z-[2] w-full pt-24 pb-14 lg:pb-24">
				<Reveal>
					<p className="kicker">Spotlight</p>
					<h2
						id="spot-h"
						className="mt-3.5 max-w-[12ch] font-semibold leading-[1.02] tracking-[-0.035em] text-[clamp(40px,6vw,88px)]"
					>
						Built for Northwest weather.
					</h2>
					<p className="mt-5 mb-7 max-w-[46ch] text-lg leading-relaxed text-text-2">
						The 2021 911 Turbo S. All-wheel drive, 640 horsepower and one
						careful owner. Rain on the glass, nothing in the way.
					</p>
				</Reveal>
				<Reveal delay={60}>
					<dl className="mb-7 grid max-w-[640px] grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] bg-white/15 md:grid-cols-4">
						{[
							["Power", "640 hp"],
							["Drive", "AWD"],
							["Mileage", "9,800 mi"],
							["Price", "$214,900"],
						].map(([k, v]) => (
							<div key={k} className="bg-black/55 px-4 py-3.5 backdrop-blur-md">
								<dt className="text-xs tracking-wide text-muted-foreground">
									{k}
								</dt>
								<dd
									className={`mt-0.5 text-lg font-semibold tabular-nums ${k === "Price" ? "text-brand" : ""}`}
								>
									{v}
								</dd>
							</div>
						))}
					</dl>
					<div className="flex flex-wrap gap-3">
						<Button asChild>
							<Link to="/vehicle/$slug" params={{ slug }}>
								See the Turbo S <ArrowRight />
							</Link>
						</Button>
						<Button asChild variant="outline">
							<Link to="/vehicle/$slug" params={{ slug }} hash="test-drive">
								Book a test drive
							</Link>
						</Button>
					</div>
				</Reveal>
			</div>
		</section>
	);
}

/** Warm "paper" band in both themes. */
export function SellBand() {
	return (
		<section
			className="force-light bg-[color-mix(in_oklab,var(--acc-l)_7%,#fff)] py-20 lg:py-30"
			aria-labelledby="sell-h"
		>
			<div className="container-page grid items-center gap-9 lg:grid-cols-2 lg:gap-20">
				<Reveal>
					<p className="kicker">Sell or trade</p>
					<h2 id="sell-h" className="h-section mt-3.5">
						Get an offer on your car.
					</h2>
					<p className="lead mt-4.5">
						A real number, usually within one business day. Take it as cash or
						put it toward your next car.
					</p>
					<ol className="my-7 grid gap-2.5">
						{[
							["Tell us about it.", "Year, make, model, miles."],
							["Add photos.", "From your phone, optional."],
							["Get your offer.", "No obligation."],
						].map(([b, s], i) => (
							<li
								key={b}
								className="flex items-center gap-3.5 rounded-2xl border bg-white px-4 py-3.5"
							>
								<span className="grid size-8 flex-none place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
									{i + 1}
								</span>
								<span>
									<b>{b}</b> <span className="text-muted-foreground">{s}</span>
								</span>
							</li>
						))}
					</ol>
					<div className="flex flex-wrap gap-3">
						<Button asChild>
							<Link to="/sell-your-car">Sell your car</Link>
						</Button>
						<Button asChild variant="outline">
							<Link to="/trade-in">Trade in</Link>
						</Button>
					</div>
				</Reveal>
				<Reveal
					delay={80}
					className="overflow-hidden rounded-3xl shadow-[0_30px_60px_-30px_rgb(0_0_0/0.35)]"
				>
					<img
						src={photoUrl("key", 1200)}
						alt="A hand holding out a car key"
						loading="lazy"
						className="aspect-[4/3] w-full object-cover object-[50%_40%]"
					/>
				</Reveal>
			</div>
		</section>
	);
}

function Stars({ size = 18 }: { size?: number }) {
	return (
		<span className="flex gap-0.5 text-star">
			{["s1", "s2", "s3", "s4", "s5"].map((k) => (
				<Star
					key={k}
					style={{ width: size, height: size }}
					className="fill-current stroke-none"
				/>
			))}
		</span>
	);
}

/** Sample reviews until the Google Business Profile is connected (PRD HM-09). */
export function Reviews() {
	const quotes = [
		{
			text: "No pressure at all. They let me take the 911 out for a proper drive.",
			name: "Tom W.",
			place: "Snohomish",
		},
		{
			text: "Fair number on my trade in twenty minutes. Home in a RAV4 the same day.",
			name: "Megan R.",
			place: "Everett",
		},
	];
	return (
		<section className="py-20 lg:py-30" aria-labelledby="rev-h">
			<div className="container-page">
				<Reveal className="mb-10 flex flex-wrap items-end justify-between gap-5">
					<div>
						<p className="kicker" id="rev-h">
							Reviews
						</p>
						<div className="mt-3.5 flex items-center gap-3.5">
							<span className="text-[56px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
								4.9
							</span>
							<div>
								<Stars />
								<p className="mt-1 text-sm text-muted-foreground">
									128 Google reviews
								</p>
							</div>
						</div>
					</div>
					<p className="inline-flex items-center gap-2 rounded-full border border-dashed border-border-strong px-3.5 py-2 text-[13px] text-text-2">
						<MessageSquare className="size-4" /> Sample reviews: Google reviews
						will appear here
					</p>
				</Reveal>
				<Reveal as="div" className="border-l-[3px] border-brand pl-6">
					<blockquote>
						<p className="max-w-[24ch] font-medium leading-tight tracking-[-0.03em] text-[clamp(26px,3.2vw,44px)]">
							"Drove up from Seattle for the Mach 1. It was better than the
							photos, and the price was the price."
						</p>
						<footer className="mt-5 text-[15px] text-muted-foreground">
							<b className="text-foreground">Priya S.</b> · Seattle
						</footer>
					</blockquote>
				</Reveal>
				<ul className="mt-12 grid gap-4 md:grid-cols-2">
					{quotes.map((q, i) => (
						<Reveal
							as="li"
							delay={i * 60}
							key={q.name}
							className="rounded-[var(--radius)] border bg-card p-6 shadow-card"
						>
							<Stars size={14} />
							<p className="my-3.5 text-[17px] leading-normal">"{q.text}"</p>
							<p className="text-sm text-muted-foreground">
								<b className="font-semibold text-foreground">{q.name}</b> ·{" "}
								{q.place}
							</p>
						</Reveal>
					))}
				</ul>
			</div>
		</section>
	);
}

export function VisitUs() {
	return (
		<section className="pb-20 lg:pb-30" aria-labelledby="visit-h">
			<div className="container-page grid gap-4 lg:grid-cols-[7fr_5fr] lg:gap-5">
				<Reveal>
					<MapPlaceholder className="aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[520px]" />
				</Reveal>
				<Reveal
					delay={60}
					className="rounded-3xl border bg-card p-7 shadow-card lg:p-10"
				>
					<p className="kicker">Visit us</p>
					<h2 id="visit-h" className="sr-only">
						Visit us
					</h2>
					<address className="mt-3.5 text-[22px] font-semibold not-italic leading-snug tracking-[-0.02em]">
						{site.address.street}
						<br />
						{site.address.city}, {site.address.region} {site.address.postalCode}
					</address>
					<OpenStatus pill className="mt-4.5 mb-2" />
					<HoursTable className="mt-2" />
					<div className="mt-6 flex flex-wrap gap-2.5">
						<Button asChild className="flex-[1_1_160px]">
							<a
								href={site.mapsDirections}
								target="_blank"
								rel="noopener noreferrer"
							>
								<Navigation /> Directions
							</a>
						</Button>
						<Button asChild variant="outline" className="flex-[1_1_160px]">
							<Link to="/contact">
								<MessageSquare /> Contact us
							</Link>
						</Button>
					</div>
					<div className="mt-6 flex items-center gap-3.5 border-t pt-5">
						<div className="grid size-14 flex-none place-items-center rounded-full border border-dashed border-border-strong text-center text-[9px] uppercase leading-tight tracking-wider text-muted-foreground">
							Owner photo
						</div>
						<p className="text-[15px] leading-normal text-text-2">
							"Every car here is one I'd drive myself."{" "}
							<Link
								to="/about"
								className="font-semibold text-foreground underline decoration-brand underline-offset-[3px]"
							>
								Meet [Owner name]
							</Link>
						</p>
					</div>
				</Reveal>
			</div>
		</section>
	);
}
