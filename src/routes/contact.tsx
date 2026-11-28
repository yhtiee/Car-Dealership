import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import {
	ArrowRight,
	Calculator,
	Calendar,
	KeyRound,
	Mail,
	MapPin,
	MessageSquare,
	Navigation,
	Phone,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { MapPlaceholder } from "#/components/common/map-placeholder";
import { HoursTable, OpenStatus } from "#/components/common/open-status";
import { Breadcrumbs } from "#/components/layout/page-header";
import { LeadForm } from "#/components/leads/lead-form";
import { Button } from "#/components/ui/button";
import { hoursLabel, localNow } from "#/lib/hours";
import { dealerJsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";

export const Route = createFileRoute("/contact")({
	head: () => ({
		...seo({
			title: "Contact, Hours & Directions",
			description: `Contact or visit ${site.name} in ${site.address.city}, WA. Opening hours, directions and a quick contact form.`,
			path: "/contact",
		}),
		scripts: [dealerJsonLd()],
	}),
	component: ContactPage,
});

type Intent = "car" | "drive" | "finance" | "sell" | "visit";

const INTENTS: {
	id: Intent;
	label: string;
	sub: string;
	Icon: typeof MessageSquare;
}[] = [
	{
		id: "car",
		label: "Ask about a car",
		sub: "Availability, history, details",
		Icon: MessageSquare,
	},
	{
		id: "drive",
		label: "Book a test drive",
		sub: "Pick a day and time",
		Icon: Calendar,
	},
	{
		id: "finance",
		label: "Financing",
		sub: "Options for your budget",
		Icon: Calculator,
	},
	{
		id: "sell",
		label: "Sell or trade",
		sub: "Get a real number",
		Icon: KeyRound,
	},
	{
		id: "visit",
		label: "Just visiting",
		sub: "Hours and directions",
		Icon: MapPin,
	},
];

/** Contact (approved idea: "How can we help?"). Five intents, each with the right short path. */
function ContactPage() {
	const [intent, setIntent] = useState<Intent>("car");
	const [today, setToday] = useState<string | null>(null);
	useEffect(() => setToday(hoursLabel(localNow().day)), []);

	return (
		<>
			<section className="pt-[calc(var(--hdr-h)+28px)] pb-10 lg:pt-[calc(var(--hdr-h)+44px)] lg:pb-12">
				<div className="container-page">
					<Breadcrumbs
						items={[{ label: "Home", to: "/" }, { label: "Contact" }]}
					/>
					<div className="mt-5 grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
						<h1 className="font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(44px,6vw,88px)]">
							How can we <span className="text-brand">help?</span>
						</h1>
						<div className="grid gap-2 lg:justify-items-end lg:pb-2">
							<OpenStatus pill />
							<p className="text-sm text-muted-foreground">
								Today {today ?? "…"} ·{" "}
								{site.tel && site.phone ? (
									<a
										href={`tel:${site.tel}`}
										className="font-semibold text-foreground hover:text-brand"
									>
										{site.phone}
									</a>
								) : (
									<span className="font-semibold text-foreground">
										Telephone: Pending
									</span>
								)}
							</p>
						</div>
					</div>
				</div>
			</section>

			{/* Intent tiles */}
			<section className="container-page" aria-label="What do you need?">
				<div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-5 md:px-0">
					{INTENTS.map(({ id, label, sub, Icon }) => (
						<button
							key={id}
							type="button"
							aria-pressed={intent === id}
							onClick={() => setIntent(id)}
							className="group grid w-[200px] flex-none gap-3 rounded-[20px] border border-border p-5 text-left transition-colors hover:border-border-strong aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background md:w-auto"
						>
							<Icon className="size-5 text-brand group-aria-pressed:text-background" />
							<span>
								<b className="block text-[15px] font-semibold">{label}</b>
								<span className="text-[13px] text-muted-foreground group-aria-pressed:text-background/70">
									{sub}
								</span>
							</span>
						</button>
					))}
				</div>
			</section>

			<section className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-12 pb-24 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-14">
				<div className="rounded-[28px] border bg-card p-6 shadow-card sm:p-9 lg:p-11">
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={intent}
							initial={{ opacity: 0, y: 8 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, y: -8 }}
							transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
						>
							{intent === "car" && (
								<LeadForm type="contact" defaultSubject="A vehicle" />
							)}
							{intent === "drive" && (
								<>
									<p className="mb-6 rounded-2xl bg-surface-inset px-4 py-3 text-sm text-text-2">
										Know which car? Book from its page for the fastest
										confirmation.{" "}
										<Link
											to="/inventory"
											className="font-semibold text-foreground underline decoration-brand underline-offset-4"
										>
											Browse inventory
										</Link>
									</p>
									<LeadForm type="test_drive" />
								</>
							)}
							{intent === "finance" && (
								<>
									<Link
										to="/financing"
										className="group mb-6 flex items-center justify-between gap-4 rounded-2xl bg-brand-soft px-5 py-4"
									>
										<span>
											<b className="block">Not sure what you can afford?</b>
											<span className="text-sm text-text-2">
												Set a monthly budget and see the cars it buys.
											</span>
										</span>
										<ArrowRight className="size-5 flex-none text-brand transition-transform group-hover:translate-x-1" />
									</Link>
									<LeadForm type="finance" />
								</>
							)}
							{intent === "sell" && (
								<div className="grid gap-4">
									<h2 className="text-[22px] font-semibold tracking-[-0.025em]">
										Two ways to turn your car into money.
									</h2>
									<p className="text-text-2">
										Both take about two minutes and come back with a real
										number, usually within one business day.
									</p>
									{[
										{
											to: "/sell-your-car" as const,
											t: "Sell it to us",
											d: "Cash for your car, paid the same day.",
										},
										{
											to: "/trade-in" as const,
											t: "Trade it in",
											d: "Put its value toward your next car.",
										},
									].map((x) => (
										<Link
											key={x.to}
											to={x.to}
											className="group flex items-center justify-between gap-4 rounded-2xl border border-border-strong p-5 transition-colors hover:border-foreground"
										>
											<span>
												<b className="block text-lg tracking-[-0.015em]">
													{x.t}
												</b>
												<span className="text-sm text-muted-foreground">
													{x.d}
												</span>
											</span>
											<ArrowRight className="size-5 transition-transform group-hover:translate-x-1" />
										</Link>
									))}
								</div>
							)}
							{intent === "visit" && (
								<div className="grid gap-5">
									<h2 className="text-[22px] font-semibold tracking-[-0.025em]">
										Drop in any time we're open.
									</h2>
									<p className="text-text-2">
										No appointment needed. If you're coming for a specific car,{" "}
										{site.tel ? "call ahead" : "message us ahead"} and we'll
										have it out front and warmed up.
									</p>
									<HoursTable />
									<div className="flex flex-wrap gap-3">
										<Button asChild>
											<a
												href={site.mapsDirections}
												target="_blank"
												rel="noopener noreferrer"
											>
												<Navigation /> Directions
											</a>
										</Button>
										{site.tel && (
											<Button asChild variant="outline">
												<a href={`tel:${site.tel}`}>
													<Phone /> Call ahead
												</a>
											</Button>
										)}
									</div>
								</div>
							)}
						</motion.div>
					</AnimatePresence>
				</div>

				<aside className="grid gap-5 lg:sticky lg:top-[calc(var(--hdr-h)+24px)]">
					<MapPlaceholder className="aspect-[4/3]" />
					<div className="rounded-[28px] border bg-card p-7 shadow-card">
						<address className="text-[22px] font-semibold not-italic leading-snug tracking-[-0.02em]">
							{site.address.street}
							<br />
							{site.address.city}, {site.address.region}{" "}
							{site.address.postalCode}
						</address>
						{!site.tel && (
							<p className="mt-2.5 text-sm text-muted-foreground">
								Telephone: Pending
							</p>
						)}
						<div
							className={cn(
								"mt-6 grid gap-2",
								site.tel && site.sms ? "grid-cols-3" : "grid-cols-2",
							)}
						>
							{[
								...(site.tel
									? [{ href: `tel:${site.tel}`, Icon: Phone, l: "Call" }]
									: []),
								...(site.sms
									? [
											{
												href: `sms:${site.sms}`,
												Icon: MessageSquare,
												l: "Text",
											},
										]
									: []),
								{ href: `mailto:${site.email}`, Icon: Mail, l: "Email" },
								...(!site.tel
									? [
											{
												href: site.mapsDirections,
												Icon: Navigation,
												l: "Directions",
											},
										]
									: []),
							].map(({ href, Icon, l }) => (
								<a
									key={l}
									href={href}
									target={href.startsWith("http") ? "_blank" : undefined}
									rel={
										href.startsWith("http") ? "noopener noreferrer" : undefined
									}
									className={cn(
										"grid justify-items-center gap-1.5 rounded-2xl border px-2 py-3.5 text-sm font-semibold transition-colors hover:border-brand",
									)}
								>
									<Icon className="size-5 text-brand" /> {l}
								</a>
							))}
						</div>
						<p className="mt-5 text-[13px] text-muted-foreground">
							We aim to reply within the hour during opening hours.
						</p>
					</div>
				</aside>
			</section>
		</>
	);
}
