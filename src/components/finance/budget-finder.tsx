import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type * as React from "react";
import { useId, useMemo, useRef, useState } from "react";
import { Carousel } from "#/components/carousel/carousel";
import { VehiclePanel } from "#/components/inventory/vehicle-panel";
import {
	Popover,
	PopoverAnchor,
	PopoverContent,
} from "#/components/ui/popover";
import { Slider } from "#/components/ui/slider";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import {
	APR_RANGE,
	CREDIT_BANDS,
	monthlyPayment,
	paymentBreakdown,
	principalForPayment,
	TERM_RANGE,
} from "#/lib/finance";
import { money } from "#/lib/format";
import { disclosures } from "#/lib/site";
import type { Vehicle } from "#/types/vehicle";

type Mode = "budget" | "car";

const MODES: { id: Mode; label: string }[] = [
	{ id: "budget", label: "By budget" },
	{ id: "car", label: "By car" },
];

const PRICE_MIN = 5000;
const CAROUSEL_SIZE = 12;

const fade = {
	initial: { opacity: 0, y: 8 },
	animate: { opacity: 1, y: 0 },
	exit: { opacity: 0, y: -8 },
	transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const },
};

/** Plain left-click (not a new-tab click) on a car link. */
const isPlainClick = (e: React.MouseEvent) =>
	!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

/**
 * Two ways in.
 * "By budget": set a monthly payment and see the real cars it buys.
 * "By car": pick one of our cars (or enter a price) and work out the payment around it.
 * Turns the calculator from a widget into a way to shop (and a lead path into inventory).
 */
export function BudgetFinder({
	vehicles,
	pickable = vehicles,
	initialStock,
}: {
	/** Cars with showcase-quality photos: budget mode results. */
	vehicles: Vehicle[];
	/** Every priced, listed car a shopper can pick in "By car" mode. */
	pickable?: Vehicle[];
	/** Stock number to preselect (from /financing?vehicle=…). */
	initialStock?: string;
}) {
	const initialPick = initialStock
		? (pickable.find(
				(v) => v.stock.toUpperCase() === initialStock.toUpperCase(),
			) ?? null)
		: null;
	const [mode, setMode] = useState<Mode>(initialPick ? "car" : "budget");
	const [picked, setPicked] = useState<Vehicle | null>(initialPick);
	const [manualPrice, setManualPrice] = useState(false);
	const [focusSearch, setFocusSearch] = useState(false);
	const [monthly, setMonthly] = useState(650);
	const [sliderPrice, setSliderPrice] = useState(25000);
	const [down, setDown] = useState(3000);
	const [term, setTerm] = useState<number>(72);
	const [apr, setApr] = useState<number>(
		CREDIT_BANDS.find((b) => b.id === "good")?.apr ?? 8.49,
	);
	const calcRef = useRef<HTMLDivElement>(null);

	const priceMax = Math.max(
		60000,
		Math.ceil(Math.max(0, ...pickable.map((v) => v.price)) / 5000) * 5000,
	);
	// "By car" with one of our cars, as opposed to a typed-in price.
	const picking = mode === "car" && !manualPrice;
	const carPrice = picked && picking ? picked.price : sliderPrice;
	const carDown = Math.min(down, carPrice);
	const b = paymentBreakdown(carPrice, down, apr, term);
	const hasCarResult = mode === "car" && (manualPrice || picked !== null);

	// Budget mode and typed-price mode: best car at or under a price ceiling.
	const maxPrice =
		mode === "car"
			? sliderPrice
			: Math.floor((principalForPayment(monthly, apr, term) + down) / 100) *
				100;
	const matches = useMemo(
		() =>
			vehicles
				.filter((v) => v.price <= maxPrice)
				.sort((a, z) => z.price - a.price),
		[vehicles, maxPrice],
	);
	// Picking mode: other cars priced closest to the chosen one.
	const nearby = useMemo(() => {
		const target = picked?.price ?? sliderPrice;
		return pickable
			.filter((v) => v.id !== picked?.id)
			.sort((a, z) => Math.abs(a.price - target) - Math.abs(z.price - target))
			.slice(0, CAROUSEL_SIZE);
	}, [pickable, picked, sliderPrice]);

	const hero = picking ? picked : (matches[0] ?? null);
	const carousel = picking ? nearby : matches.slice(1, CAROUSEL_SIZE + 1);

	// Side panel on this page (no jump to inventory).
	const panelList = picking
		? picked
			? [picked]
			: []
		: matches.slice(0, CAROUSEL_SIZE + 1);
	const [open, setOpen] = useState<number | null>(null);
	const openFrom = (e: React.MouseEvent<HTMLAnchorElement>, n: number) => {
		if (!isPlainClick(e)) return;
		e.preventDefault();
		setOpen(n);
	};
	const panelVehicle = open !== null ? (panelList[open] ?? null) : null;
	const perMonth = (v: Vehicle) =>
		monthlyPayment(Math.max(0, v.price - down), apr, term);

	const pick = (v: Vehicle) => {
		setPicked(v);
		setFocusSearch(false);
	};
	const pickFromCarousel = (v: Vehicle) => {
		pick(v);
		calcRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
	};
	const changeCar = () => {
		setPicked(null);
		setFocusSearch(true);
	};

	return (
		<div className="grid grid-cols-[minmax(0,1fr)] gap-12">
			<div
				ref={calcRef}
				className="grid scroll-mt-[calc(var(--hdr-h)+16px)] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16"
			>
				{/* Controls */}
				<div className="grid gap-8">
					<fieldset className="grid grid-cols-2 gap-1 rounded-lg border bg-surface-inset p-1">
						<legend className="sr-only">Calculate by</legend>
						{MODES.map((m) => (
							<button
								key={m.id}
								type="button"
								aria-pressed={mode === m.id}
								onClick={() => setMode(m.id)}
								className="min-h-10 rounded-md text-sm font-semibold text-muted-foreground transition-colors aria-pressed:bg-foreground aria-pressed:text-background"
							>
								{m.label}
							</button>
						))}
					</fieldset>

					{mode === "budget" ? (
						<div>
							<div className="flex items-baseline justify-between gap-4">
								<label
									htmlFor="bf-monthly"
									className="text-[15px] font-semibold"
								>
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
					) : (
						<div className="grid gap-3">
							{manualPrice ? (
								<div>
									<div className="flex items-baseline justify-between gap-4">
										<label
											htmlFor="bf-price"
											className="text-[15px] font-semibold"
										>
											Vehicle price
										</label>
										<output
											htmlFor="bf-price"
											className="font-semibold leading-none tracking-[-0.045em] text-brand tabular-nums text-[clamp(44px,5vw,64px)]"
										>
											{money(sliderPrice)}
										</output>
									</div>
									<Slider
										id="bf-price"
										className="mt-4"
										min={PRICE_MIN}
										max={priceMax}
										step={500}
										value={[sliderPrice]}
										onValueChange={([v]) => setSliderPrice(v)}
										aria-label="Vehicle price"
									/>
									<div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
										<span>{money(PRICE_MIN)}</span>
										<span>{money(priceMax)}</span>
									</div>
								</div>
							) : picked ? (
								<PickedCar vehicle={picked} onChange={changeCar} />
							) : (
								<CarSearch
									vehicles={pickable}
									onPick={pick}
									autoFocus={focusSearch}
								/>
							)}
							<button
								type="button"
								onClick={() => {
									setManualPrice(!manualPrice);
									setFocusSearch(manualPrice);
								}}
								className="justify-self-start text-sm font-semibold text-text-2 underline decoration-border-strong underline-offset-[3px] hover:text-brand"
							>
								{manualPrice
									? "Pick one of our cars instead"
									: "Or enter a price instead"}
							</button>
						</div>
					)}

					<SliderRow
						label="Down payment"
						value={money(mode === "car" ? carDown : down)}
						min={0}
						max={40000}
						step={500}
						current={down}
						onChange={setDown}
					/>

					<div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
						<SliderRow
							label="Term"
							value={`${term} mo`}
							min={TERM_RANGE.min}
							max={TERM_RANGE.max}
							step={TERM_RANGE.step}
							current={term}
							onChange={setTerm}
							ends={[`${TERM_RANGE.min} mo`, `${TERM_RANGE.max} mo`]}
						/>
						<SliderRow
							label="APR"
							value={`${apr.toFixed(2)}%`}
							min={APR_RANGE.min}
							max={APR_RANGE.max}
							step={APR_RANGE.step}
							current={apr}
							onChange={setApr}
							ends={[`${APR_RANGE.min}%`, `${APR_RANGE.max}%`]}
						/>
					</div>

					<fieldset>
						<legend className="mb-3 text-[15px] font-semibold">
							Not sure of your APR? Pick a rough credit range
						</legend>
						<div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
							{CREDIT_BANDS.map((band) => (
								<button
									key={band.id}
									type="button"
									aria-pressed={apr === band.apr}
									onClick={() => setApr(band.apr)}
									className="min-h-10 rounded-md border border-border px-3 text-[13px] font-semibold text-text-2 transition-colors hover:border-border-strong aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
								>
									{band.label}
								</button>
							))}
						</div>
					</fieldset>

					{mode === "budget" ? (
						<p className="border-t pt-5 text-[15px] text-text-2">
							That's roughly a{" "}
							<b className="text-foreground tabular-nums">{money(maxPrice)}</b>{" "}
							car at an example {apr.toFixed(2)}% APR over {term} months.
						</p>
					) : hasCarResult ? (
						<div className="border-t pt-5" aria-live="polite">
							<p className="text-[15px] text-text-2">
								About{" "}
								<b className="text-foreground tabular-nums">
									{money(b.monthly)}/mo
								</b>{" "}
								for{" "}
								{picked && picking
									? `the ${picked.fullTitle} (${money(carPrice)})`
									: `a ${money(carPrice)} car`}
								, {money(carDown)} down, {term} months at an example{" "}
								{apr.toFixed(2)}% APR.
							</p>
							<div className="mt-4 grid grid-cols-2 gap-3 text-sm text-muted-foreground tabular-nums">
								<div>
									Amount financed
									<b className="block text-[17px] font-semibold text-foreground">
										{money(b.principal)}
									</b>
								</div>
								<div>
									Total interest
									<b className="block text-[17px] font-semibold text-foreground">
										{money(b.interest)}
									</b>
								</div>
							</div>
						</div>
					) : (
						<p className="border-t pt-5 text-[15px] text-text-2">
							Pick a car above to see its monthly payment.
						</p>
					)}
				</div>

				{/* The car: what the budget buys, or the one they picked */}
				<div className="relative">
					<AnimatePresence mode="wait" initial={false}>
						{hero ? (
							<motion.div key={hero.id} {...fade}>
								<HeroCar
									vehicle={hero}
									label={
										mode === "budget"
											? "Your budget could drive home"
											: picking
												? "Your car"
												: "At or under this price"
									}
									monthly={picking ? b.monthly : perMonth(hero)}
									onClick={(e) => openFrom(e, 0)}
								/>
								{picking && (
									<a
										href="#enquiry"
										className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
									>
										Ask about financing this car
										<ArrowRight className="size-4" />
									</a>
								)}
							</motion.div>
						) : (
							<motion.div
								key={picking ? "pick" : "none"}
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								className="grid aspect-[3/2] place-content-center justify-items-center gap-2 rounded-lg border border-dashed border-border-strong p-8 text-center"
							>
								{picking ? (
									<>
										<p className="text-xl font-semibold tracking-[-0.02em]">
											Pick one of our cars.
										</p>
										<p className="max-w-[34ch] text-muted-foreground">
											Search by make, model or body style and we'll work out its
											monthly payment.
										</p>
									</>
								) : (
									<>
										<p className="text-xl font-semibold tracking-[-0.02em]">
											{mode === "budget"
												? "Nudge the budget up a little."
												: "Nudge the price up a little."}
										</p>
										<p className="max-w-[34ch] text-muted-foreground">
											{mode === "budget" ? "Or add more down. " : ""}Our most
											affordable cars start around{" "}
											{money(vehicles[0]?.price ?? 12000)}.
										</p>
									</>
								)}
							</motion.div>
						)}
					</AnimatePresence>
				</div>
			</div>

			{carousel.length > 0 && (picking || matches.length > 1) && (
				<div className="min-w-0">
					<div className="mb-5 flex items-end justify-between gap-4">
						<p className="text-[15px] text-text-2">
							{picking ? (
								picked ? (
									"Or try a different car"
								) : (
									"Or pick one of these"
								)
							) : (
								<>
									<b className="text-foreground tabular-nums">
										{matches.length}
									</b>{" "}
									{mode === "budget"
										? "cars fit this budget"
										: "cars at or under this price"}
								</>
							)}
						</p>
						{!picking && (
							<Link
								to="/inventory"
								search={{ price_max: maxPrice, sort: "price_desc" }}
								className="inline-flex items-center gap-2 text-[15px] font-semibold hover:text-brand"
							>
								See them all <ArrowRight className="size-4" />
							</Link>
						)}
					</div>
					<div className="-mx-4 md:-mx-8 xl:-mx-[max(40px,calc((100vw_-_1360px)/2_+_40px))]">
						<Carousel
							label={
								picking
									? "Other cars to compare"
									: mode === "budget"
										? "Cars that fit your budget"
										: "Cars at or under this price"
							}
							variant="cards"
							key={picking ? `pick-${picked?.id}` : `${mode}-${maxPrice}`}
						>
							{carousel.map((v, n) =>
								picking ? (
									<button
										key={v.id}
										type="button"
										onClick={() => pickFromCarousel(v)}
										className="group block w-full text-left"
										aria-label={`Calculate the payment for the ${v.fullTitle}, ${money(v.price)}`}
									>
										<CarCard vehicle={v} monthly={perMonth(v)} />
									</button>
								) : (
									<a
										key={v.id}
										href={`/vehicle/${v.slug}`}
										onClick={(e) => openFrom(e, n + 1)}
										className="group block"
									>
										<CarCard vehicle={v} monthly={perMonth(v)} />
									</a>
								),
							)}
						</Carousel>
					</div>
				</div>
			)}

			<VehiclePanel
				vehicle={panelVehicle}
				position={open !== null ? open + 1 : null}
				total={panelList.length}
				onClose={() => setOpen(null)}
				onPrev={open !== null && open > 0 ? () => setOpen(open - 1) : undefined}
				onNext={
					open !== null && open < panelList.length - 1
						? () => setOpen(open + 1)
						: undefined
				}
			/>

			<div className="grid gap-2 text-[13px] leading-relaxed text-muted-foreground">
				<p>{disclosures.paymentEstimate}</p>
			</div>
		</div>
	);
}

/** Large photo card for the car the budget buys or the car they picked. */
function HeroCar({
	vehicle: v,
	label,
	monthly,
	onClick,
}: {
	vehicle: Vehicle;
	label: string;
	monthly: number;
	onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
	return (
		<a href={`/vehicle/${v.slug}`} onClick={onClick} className="group block">
			<p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
				{label}
			</p>
			<div className="relative overflow-hidden rounded-lg ring-1 ring-border transition-[box-shadow] group-hover:ring-border-strong">
				<VehiclePhoto
					photo={v.photos[0]}
					src={v.coverImageUrl}
					alt={`${v.fullTitle}, ${v.exteriorColor}`}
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
						{v.title}
					</p>
					<p className="text-sm text-muted-foreground">
						{v.trim || v.body} · {money(v.price)}
					</p>
				</div>
				<p className="flex-none text-right text-xl font-semibold text-brand tabular-nums">
					≈ {money(monthly)}
					<span className="text-sm font-medium text-muted-foreground">/mo</span>
				</p>
			</div>
		</a>
	);
}

/** Photo, title, price and payment for a carousel card (the link/button wraps it). */
function CarCard({
	vehicle: v,
	monthly,
}: {
	vehicle: Vehicle;
	monthly: number;
}) {
	return (
		<>
			<div className="overflow-hidden rounded-lg ring-1 ring-border transition-[box-shadow] group-hover:ring-border-strong">
				<VehiclePhoto
					photo={v.photos[0]}
					src={v.coverImageUrl}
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
					≈ {money(monthly)}/mo
				</p>
			</div>
		</>
	);
}

/** The chosen car as a compact row, with a way to change it. */
function PickedCar({
	vehicle: v,
	onChange,
}: {
	vehicle: Vehicle;
	onChange: () => void;
}) {
	return (
		<div>
			<p className="text-[15px] font-semibold">Your car</p>
			<div className="mt-3 flex items-center gap-3 rounded-lg border bg-surface-inset p-2 pr-3">
				<VehiclePhoto
					photo={v.photos[0]}
					src={v.coverImageUrl}
					alt=""
					sizes="96px"
					className="w-20 flex-none overflow-hidden rounded-md"
				/>
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold">{v.fullTitle}</p>
					<p className="text-sm text-muted-foreground tabular-nums">
						{money(v.price)}
					</p>
				</div>
				<button
					type="button"
					onClick={onChange}
					className="flex-none rounded-md px-2 py-1.5 text-sm font-semibold text-brand hover:bg-background"
				>
					Change
				</button>
			</div>
		</div>
	);
}

/** Search box with a dropdown of matching cars (combobox pattern). */
function CarSearch({
	vehicles,
	onPick,
	autoFocus,
}: {
	vehicles: Vehicle[];
	onPick: (v: Vehicle) => void;
	autoFocus?: boolean;
}) {
	const id = useId();
	const anchorRef = useRef<HTMLDivElement>(null);
	const [q, setQ] = useState("");
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);
	const list = useMemo(() => {
		const t = q.trim().toLowerCase();
		const out = t
			? vehicles.filter((v) =>
					`${v.fullTitle} ${v.body} ${v.category}`.toLowerCase().includes(t),
				)
			: vehicles;
		return out.slice(0, 8);
	}, [q, vehicles]);
	const choose = (v: Vehicle) => {
		setOpen(false);
		setQ("");
		onPick(v);
	};
	const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown") {
			e.preventDefault();
			setOpen(true);
			setActive((a) => Math.min(a + 1, list.length - 1));
		} else if (e.key === "ArrowUp") {
			e.preventDefault();
			setActive((a) => Math.max(a - 1, 0));
		} else if (e.key === "Enter" && open && list[active]) {
			e.preventDefault();
			choose(list[active]);
		} else if (e.key === "Escape") {
			setOpen(false);
		}
	};
	const optionId = (i: number) => `${id}-opt-${i}`;

	return (
		<div>
			<label htmlFor={`${id}-q`} className="text-[15px] font-semibold">
				Which of our cars?
			</label>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverAnchor asChild>
					<div ref={anchorRef} className="relative mt-3">
						<Search className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" />
						<input
							id={`${id}-q`}
							type="search"
							role="combobox"
							aria-expanded={open}
							aria-controls={`${id}-list`}
							aria-autocomplete="list"
							aria-activedescendant={
								open && list[active] ? optionId(active) : undefined
							}
							autoComplete="off"
							// biome-ignore lint/a11y/noAutofocus: only after the shopper clicks "Change"
							autoFocus={autoFocus}
							value={q}
							onChange={(e) => {
								setQ(e.target.value);
								setActive(0);
								setOpen(true);
							}}
							onFocus={() => setOpen(true)}
							onClick={() => setOpen(true)}
							onKeyDown={onKeyDown}
							placeholder="Search, e.g. Tacoma or SUV"
							className="h-12 w-full rounded-md border border-input bg-surface-inset pr-4 pl-11 text-base outline-none transition-colors placeholder:text-muted-foreground focus:border-ring"
						/>
					</div>
				</PopoverAnchor>
				<PopoverContent
					align="start"
					sideOffset={6}
					onOpenAutoFocus={(e) => e.preventDefault()}
					onCloseAutoFocus={(e) => e.preventDefault()}
					onInteractOutside={(e) => {
						if (anchorRef.current?.contains(e.target as Node))
							e.preventDefault();
					}}
					className="max-h-[min(420px,60vh)] w-(--radix-popover-trigger-width) overflow-y-auto p-1.5"
				>
					{list.length === 0 ? (
						<p className="px-3 py-4 text-sm text-muted-foreground">
							No cars match that. Try another word, or enter a price instead.
						</p>
					) : (
						<div id={`${id}-list`} role="listbox" aria-label="Our cars">
							{list.map((v, i) => (
								<div
									key={v.id}
									id={optionId(i)}
									role="option"
									tabIndex={-1}
									aria-selected={i === active}
									onMouseDown={(e) => e.preventDefault()}
									onMouseEnter={() => setActive(i)}
									onClick={() => choose(v)}
									onKeyDown={(e) => {
										if (e.key === "Enter") choose(v);
									}}
									className="flex cursor-pointer items-center gap-3 rounded-md p-1.5 aria-selected:bg-accent"
								>
									<VehiclePhoto
										photo={v.photos[0]}
										src={v.coverImageUrl}
										alt=""
										sizes="80px"
										className="w-16 flex-none overflow-hidden rounded"
									/>
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-semibold">
											{v.fullTitle}
										</p>
										<p className="text-xs text-muted-foreground tabular-nums">
											{money(v.price)}
										</p>
									</div>
								</div>
							))}
						</div>
					)}
				</PopoverContent>
			</Popover>
		</div>
	);
}

/** Labelled slider with its current value on the right and optional end labels below. */
function SliderRow({
	label,
	value,
	min,
	max,
	step,
	current,
	onChange,
	ends,
}: {
	label: string;
	value: string;
	min: number;
	max: number;
	step: number;
	current: number;
	onChange: (v: number) => void;
	ends?: [string, string];
}) {
	return (
		<div>
			<div className="flex items-baseline justify-between gap-4">
				<span className="text-[15px] font-semibold">{label}</span>
				<span className="text-lg font-semibold tabular-nums">{value}</span>
			</div>
			<Slider
				className="mt-3"
				min={min}
				max={max}
				step={step}
				value={[current]}
				onValueChange={([v]) => onChange(v)}
				aria-label={label}
			/>
			{ends && (
				<div className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
					<span>{ends[0]}</span>
					<span>{ends[1]}</span>
				</div>
			)}
		</div>
	);
}
