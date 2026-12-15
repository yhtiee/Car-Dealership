import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type * as React from "react";
import { useMemo, useState } from "react";
import { Carousel } from "#/components/carousel/carousel";
import { VehiclePanel } from "#/components/inventory/vehicle-panel";
import { Slider } from "#/components/ui/slider";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import {
	CREDIT_BANDS,
	type CreditBand,
	monthlyPayment,
	principalForPayment,
} from "#/lib/finance";
import { money } from "#/lib/format";
import { disclosures } from "#/lib/site";
import type { Vehicle } from "#/types/vehicle";

const TERMS = [48, 60, 72, 84] as const;

/**
 * "Start with the payment": shoppers set a monthly budget and see the real cars it buys.
 * Turns the calculator from a widget into a way to shop (and a lead path into inventory).
 */
export function BudgetFinder({ vehicles }: { vehicles: Vehicle[] }) {
	const [monthly, setMonthly] = useState(650);
	const [down, setDown] = useState(3000);
	const [term, setTerm] = useState<(typeof TERMS)[number]>(72);
	const [band, setBand] = useState<CreditBand>("good");
	const apr = CREDIT_BANDS.find((b) => b.id === band)?.apr ?? 8.49;

	const maxPrice =
		Math.floor((principalForPayment(monthly, apr, term) + down) / 100) * 100;
	const matches = useMemo(
		() =>
			vehicles
				.filter((v) => v.price <= maxPrice)
				.sort((a, b) => b.price - a.price),
		[vehicles, maxPrice],
	);
	const hero = matches[0];
	// Side panel on this page (no jump to inventory). Browses the cars that fit the budget.
	const [open, setOpen] = useState<number | null>(null);
	const openFrom = (e: React.MouseEvent<HTMLAnchorElement>, n: number) => {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
			return;
		e.preventDefault();
		setOpen(n);
	};
	const shown = matches.slice(0, 13);
	const panelVehicle = open !== null ? (shown[open] ?? null) : null;
	const perMonth = (v: Vehicle) =>
		monthlyPayment(Math.max(0, v.price - down), apr, term);

	return (
		<div className="grid grid-cols-[minmax(0,1fr)] gap-12">
			<div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16">
				{/* Controls */}
				<div className="grid gap-8">
					<div>
						<div className="flex items-baseline justify-between gap-4">
							<label htmlFor="bf-monthly" className="text-[15px] font-semibold">
								Monthly payment
							</label>
							<output
								htmlFor="bf-monthly"
								className="font-semibold leading-none tracking-[-0.045em] text-brand tabular-nums text-[clamp(44px,5vw,64px)]"
							>
								{money(monthly)}
								<span className="ml-1 text-lg font-medium tracking-normal text-muted-foreground">
									/mo
								</span>
							</output>
						</div>
						<Slider
							id="bf-monthly"
							className="mt-4"
							min={150}
							max={2500}
							step={25}
							value={[monthly]}
							onValueChange={([v]) => setMonthly(v)}
							aria-label="Monthly payment"
						/>
						<div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
							<span>$150</span>
							<span>$2,500</span>
						</div>
					</div>

					<div>
						<div className="flex items-baseline justify-between gap-4">
							<span className="text-[15px] font-semibold">Down payment</span>
							<span className="text-lg font-semibold tabular-nums">
								{money(down)}
							</span>
						</div>
						<Slider
							className="mt-3"
							min={0}
							max={40000}
							step={500}
							value={[down]}
							onValueChange={([v]) => setDown(v)}
							aria-label="Down payment"
						/>
					</div>

					<div className="grid gap-6 sm:grid-cols-2">
						<fieldset>
							<legend className="mb-3 text-[15px] font-semibold">Term</legend>
							<div className="grid grid-cols-4 gap-1 rounded-lg border bg-surface-inset p-1">
								{TERMS.map((t) => (
									<button
										key={t}
										type="button"
										aria-pressed={term === t}
										onClick={() => setTerm(t)}
										className="min-h-10 rounded-md text-sm font-semibold text-muted-foreground tabular-nums transition-colors aria-pressed:bg-foreground aria-pressed:text-background"
									>
										{t}
									</button>
								))}
							</div>
						</fieldset>
						<fieldset>
							<legend className="mb-3 text-[15px] font-semibold">
								Credit (rough idea)
							</legend>
							<div className="grid grid-cols-2 gap-1.5">
								{CREDIT_BANDS.map((b) => (
									<button
										key={b.id}
										type="button"
										aria-pressed={band === b.id}
										onClick={() => setBand(b.id)}
										className="min-h-10 rounded-md border border-border px-3 text-[13px] font-semibold text-text-2 transition-colors hover:border-border-strong aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
									>
										{b.label}
									</button>
								))}
							</div>
						</fieldset>
					</div>

					<p className="border-t pt-5 text-[15px] text-text-2">
						That's roughly a{" "}
						<b className="text-foreground tabular-nums">{money(maxPrice)}</b>{" "}
						car at an example {apr.toFixed(2)}% APR over {term} months.
					</p>
				</div>

				{/* The car your budget gets you */}
				<div className="relative">
					<AnimatePresence mode="wait" initial={false}>
						{hero ? (
							<motion.div
								key={hero.id}
								initial={{ opacity: 0, y: 8 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -8 }}
								transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
							>
								<a
									href={`/vehicle/${hero.slug}`}
									onClick={(e) => openFrom(e, 0)}
									className="group block"
								>
									<p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
										Your budget could drive home
									</p>
									<div className="relative overflow-hidden rounded-lg ring-1 ring-border transition-[box-shadow] group-hover:ring-border-strong">
										<VehiclePhoto
											photo={hero.photos[0]}
											alt={`${hero.fullTitle}, ${hero.exteriorColor}`}
											sizes="(min-width: 1024px) 640px, 92vw"
											priority
										/>
										<span className="absolute right-4 bottom-4 grid size-10 place-items-center rounded-full bg-white text-[#0a0a0a] shadow-float transition-transform group-hover:-translate-y-0.5">
											<ArrowUpRight className="size-[18px]" />
										</span>
									</div>
									<div className="mt-4 flex items-start justify-between gap-4">
										<div className="min-w-0">
											<p className="truncate text-xl font-semibold tracking-[-0.02em] group-hover:text-brand">
												{hero.title}
											</p>
											<p className="text-sm text-muted-foreground">
												{hero.trim || hero.body} · {money(hero.price)}
											</p>
										</div>
										<p className="flex-none text-right text-xl font-semibold text-brand tabular-nums">
											≈ {money(perMonth(hero))}
											<span className="text-sm font-medium text-muted-foreground">
												/mo
											</span>
										</p>
									</div>
								</a>
							</motion.div>
						) : (
							<motion.div
								key="none"
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								className="grid aspect-[3/2] place-content-center justify-items-center gap-2 rounded-lg border border-dashed border-border-strong p-8 text-center"
							>
								<p className="text-xl font-semibold tracking-[-0.02em]">
									Nudge the budget up a little.
								</p>
								<p className="max-w-[34ch] text-muted-foreground">
									Or add more down. Our most affordable cars start around{" "}
									{money(vehicles[0]?.price ?? 12000)}.
								</p>
							</motion.div>
						)}
					</AnimatePresence>
				</div>
			</div>

			{matches.length > 1 && (
				<div className="min-w-0">
					<div className="mb-5 flex items-end justify-between gap-4">
						<p className="text-[15px] text-text-2">
							<b className="text-foreground tabular-nums">{matches.length}</b>{" "}
							cars fit this budget
						</p>
						<Link
							to="/inventory"
							search={{ price_max: maxPrice, sort: "price_desc" }}
							className="inline-flex items-center gap-2 text-[15px] font-semibold hover:text-brand"
						>
							See them all <ArrowRight className="size-4" />
						</Link>
					</div>
					<div className="-mx-4 md:-mx-8 xl:-mx-[max(40px,calc((100vw_-_1360px)/2_+_40px))]">
						<Carousel
							label="Cars that fit your budget"
							variant="cards"
							key={`${maxPrice}-${term}-${band}`}
						>
							{matches.slice(1, 13).map((v, n) => (
								<a
									key={v.id}
									href={`/vehicle/${v.slug}`}
									onClick={(e) => openFrom(e, n + 1)}
									className="group block"
								>
									<div
										className={cn(
											"overflow-hidden rounded-lg ring-1 ring-border transition-[box-shadow] group-hover:ring-border-strong",
										)}
									>
										<VehiclePhoto
											photo={v.photos[0]}
											alt={`${v.fullTitle}, ${v.exteriorColor}`}
											sizes="(min-width: 1024px) 400px, 76vw"
										/>
									</div>
									<div className="mt-3 flex items-start justify-between gap-3">
										<div className="min-w-0">
											<p className="truncate font-semibold tracking-[-0.015em] group-hover:text-brand">
												{v.title}
											</p>
											<p className="text-sm text-muted-foreground tabular-nums">
												{money(v.price)}
											</p>
										</div>
										<p className="flex-none font-semibold text-brand tabular-nums">
											≈ {money(perMonth(v))}/mo
										</p>
									</div>
								</a>
							))}
						</Carousel>
					</div>
				</div>
			)}

			<VehiclePanel
				vehicle={panelVehicle}
				position={open !== null ? open + 1 : null}
				total={shown.length}
				onClose={() => setOpen(null)}
				onPrev={open !== null && open > 0 ? () => setOpen(open - 1) : undefined}
				onNext={
					open !== null && open < shown.length - 1
						? () => setOpen(open + 1)
						: undefined
				}
			/>

			<div className="grid gap-2 text-[13px] leading-relaxed text-muted-foreground">
				<p>
					Payments on this page assume {money(down)} down and {term} monthly
					payments at an example {apr.toFixed(2)}% APR for the selected credit
					band. Example APRs by credit band are illustrations, not rate quotes
					or offers of credit; your actual APR depends on credit approval and
					lender requirements. Excludes sales tax, title, registration,
					licensing and documentary service fees.
				</p>
				<p>{disclosures.paymentEstimate}</p>
			</div>
		</div>
	);
}
