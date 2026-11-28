import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search, SlidersHorizontal } from "lucide-react";
import {
	motion,
	useMotionTemplate,
	useMotionValue,
	useReducedMotion,
	useSpring,
	useTransform,
} from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "#/components/ui/sheet";
import { money } from "#/lib/format";
import { HERO, photoUrl } from "#/lib/images";
import { site } from "#/lib/site";
import { useTheme } from "#/lib/theme";
import { BODY_STYLES, bodyLabel } from "#/types/vehicle";
import { inputCls, selectCls } from "../leads/lead-form";

export interface SearchOptions {
	makes: string[];
	modelsByMake: Record<string, string[]>;
	total: number;
}

const PRICE_STEPS = [
	15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000,
];

function useFinePointer() {
	const [fine, setFine] = useState(false);
	useEffect(() => {
		const mq = window.matchMedia(
			"(hover: hover) and (pointer: fine) and (min-aspect-ratio: 1/1)",
		);
		const on = () => setFine(mq.matches);
		on();
		mq.addEventListener("change", on);
		return () => mq.removeEventListener("change", on);
	}, []);
	return fine;
}

/**
 * Home hero (approved): the photo IS the background in both themes; centred copy;
 * the search bar is always on the first screen. Cursor: soft studio light (dark mode)
 * and a gentle depth shift between photo and copy (desktop only, reduced-motion safe).
 */
export function Hero({
	options,
	heroPrice,
}: {
	options: SearchOptions;
	heroPrice: { dark: number; light: number };
}) {
	const { theme } = useTheme();
	const art = HERO[theme];
	const reduced = useReducedMotion();
	const fine = useFinePointer();
	const interactive = fine && !reduced;

	const px = useMotionValue(0);
	const py = useMotionValue(0);
	const sx = useSpring(px, { stiffness: 60, damping: 18, mass: 0.6 });
	const sy = useSpring(py, { stiffness: 60, damping: 18, mass: 0.6 });
	const imgX = useTransform(sx, (v) => v * -10);
	const imgY = useTransform(sy, (v) => v * -6);
	const copyX = useTransform(sx, (v) => v * 6);
	const copyY = useTransform(sy, (v) => v * 4);
	const mx = useMotionValue(50);
	const my = useMotionValue(50);
	const glow = useMotionTemplate`radial-gradient(520px 380px at ${mx}% ${my}%, rgb(255 255 255 / 0.09), transparent 70%)`;
	const [hover, setHover] = useState(false);

	return (
		<section
			className="hero"
			aria-labelledby="hero-title"
			onPointerMove={(e) => {
				if (!interactive) return;
				const r = e.currentTarget.getBoundingClientRect();
				const x = (e.clientX - r.left) / r.width;
				const y = (e.clientY - r.top) / r.height;
				mx.set(x * 100);
				my.set(y * 100);
				px.set((x - 0.5) * 2);
				py.set((y - 0.5) * 2);
			}}
			onPointerEnter={() => interactive && setHover(true)}
			onPointerLeave={() => {
				setHover(false);
				px.set(0);
				py.set(0);
			}}
		>
			<div className="hero-bg">
				<div className="hero-shift">
					<motion.img
						key={art.photo}
						src={photoUrl(art.photo, 2400)}
						srcSet={[1200, 1800, 2400]
							.map((w) => `${photoUrl(art.photo, w)} ${w}w`)
							.join(", ")}
						sizes="100vw"
						alt={art.alt}
						fetchPriority="high"
						style={interactive ? { x: imgX, y: imgY, scale: 1.02 } : undefined}
					/>
				</div>
			</div>
			{theme === "dark" && interactive && (
				<motion.div
					aria-hidden
					className="pointer-events-none absolute inset-0 z-[1]"
					style={{ background: glow }}
					animate={{ opacity: hover ? 1 : 0 }}
					transition={{ duration: 0.5 }}
				/>
			)}

			<motion.div
				className="container-page relative z-[2]"
				style={interactive ? { x: copyX, y: copyY } : undefined}
			>
				<div className="flex flex-col items-center pt-[calc(var(--hdr-h)+28px)] text-center lg:pt-[calc(var(--hdr-h)+36px)] [@media(min-width:1024px)_and_(max-height:800px)]:pt-[calc(var(--hdr-h)+20px)]">
					<p className="kicker">Everett, WA · {options.total} cars in stock</p>
					<h1
						id="hero-title"
						className="mt-4 font-semibold leading-[0.98] tracking-[-0.045em] text-[38px] sm:text-[clamp(42px,5.2vw,76px)] [@media(min-width:1024px)_and_(max-height:800px)]:text-[56px]"
					>
						Drive Royal.
						<br />
						<span className="text-brand">Drive with Confidence.</span>
					</h1>
					<p className="mt-3.5 mb-5.5 max-w-[34ch] text-base leading-relaxed text-text-2 sm:max-w-[54ch] sm:text-lg dark:text-[#e5e5e5] light:text-[#262626]">
						Quality pre-owned classic, high-end luxury, premium and everyday
						cars, SUVs and trucks—inspected and honestly priced, with a history
						report on every vehicle.
					</p>
					<div className="flex w-full max-w-[420px] flex-wrap justify-center gap-3 lg:w-auto lg:max-w-none">
						<Button asChild className="flex-[1_1_150px] lg:flex-none">
							<Link to="/inventory">
								View inventory <ArrowRight />
							</Link>
						</Button>
						<Button
							asChild
							variant="outline"
							className="flex-[1_1_150px] lg:flex-none"
						>
							<Link to="/sell-your-car">Sell or trade</Link>
						</Button>
					</div>
				</div>
			</motion.div>

			<div className="container-page relative z-[3] mt-auto">
				<p className="mb-3.5 hidden justify-center text-[13px] text-text-2 lg:flex">
					<span className="rounded-full border border-glass-border bg-glass px-3.5 py-1.5 backdrop-blur-md">
						<span
							aria-hidden
							className="mr-2.5 inline-block h-px w-6 bg-brand align-middle"
						/>
						{art.caption}:{" "}
						<b className="font-semibold text-foreground">
							{theme === "dark"
								? "2009 Mercedes-Benz CLS 550"
								: "2018 Porsche 911 GT3"}
						</b>{" "}
						· <span className="tabular-nums">{money(heroPrice[theme])}</span>
					</span>
				</p>
				<HeroSearch options={options} />
			</div>
		</section>
	);
}

function HeroSearch({ options }: { options: SearchOptions }) {
	const navigate = useNavigate();
	const [make, setMake] = useState("");
	const [model, setModel] = useState("");
	const [priceMax, setPriceMax] = useState("");
	const [body, setBody] = useState("");
	const [q, setQ] = useState("");
	const [open, setOpen] = useState(false);
	const models = make
		? (options.modelsByMake[make] ?? [])
		: [...new Set(Object.values(options.modelsByMake).flat())].sort();

	const submit = (e?: React.FormEvent) => {
		e?.preventDefault();
		setOpen(false);
		if (site.features.homeDemoOnly) return;
		void navigate({
			to: "/inventory",
			search: {
				make: make || undefined,
				model: model || undefined,
				price_max: priceMax ? Number(priceMax) : undefined,
				body: body ? [body] : undefined,
				q: q || undefined,
			},
		});
	};

	const field =
		"min-w-0 border-r border-glass-line px-4.5 py-2 text-left last-of-type:border-r-0";
	const fieldLabel = "mb-0.5 block text-xs font-medium text-muted-foreground";
	const control =
		"select-chevron w-full bg-transparent bg-[position:right_0_center] py-0.5 pr-6.5 text-base font-medium text-foreground outline-none";

	const makeSelect = (cls: string, id: string) => (
		<select
			id={id}
			className={cls}
			value={make}
			onChange={(e) => {
				setMake(e.target.value);
				setModel("");
			}}
		>
			<option value="">Any make</option>
			{options.makes.map((m) => (
				<option key={m}>{m}</option>
			))}
		</select>
	);
	const modelSelect = (cls: string, id: string) => (
		<select
			id={id}
			className={cls}
			value={model}
			onChange={(e) => setModel(e.target.value)}
		>
			<option value="">Any model</option>
			{models.map((m) => (
				<option key={m}>{m}</option>
			))}
		</select>
	);
	const priceSelect = (cls: string, id: string) => (
		<select
			id={id}
			className={cls}
			value={priceMax}
			onChange={(e) => setPriceMax(e.target.value)}
		>
			<option value="">Any price</option>
			{PRICE_STEPS.map((p) => (
				<option key={p} value={p}>
					Under {money(p)}
				</option>
			))}
		</select>
	);

	return (
		<div className="mx-auto max-w-[1180px]">
			{/* biome-ignore lint/a11y/useSemanticElements: role=search on a form is the widely supported search landmark */}
			<form
				role="search"
				aria-label="Search inventory"
				onSubmit={submit}
				className="hidden grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.2fr)_auto] items-center rounded-[22px] border border-glass-border bg-glass p-2 shadow-float backdrop-blur-xl lg:grid"
			>
				<div className={field}>
					<label htmlFor="hs-make" className={fieldLabel}>
						Make
					</label>
					{makeSelect(control, "hs-make")}
				</div>
				<div className={field}>
					<label htmlFor="hs-model" className={fieldLabel}>
						Model
					</label>
					{modelSelect(control, "hs-model")}
				</div>
				<div className={field}>
					<label htmlFor="hs-price" className={fieldLabel}>
						Max price
					</label>
					{priceSelect(control, "hs-price")}
				</div>
				<div className={field}>
					<label htmlFor="hs-body" className={fieldLabel}>
						Body style
					</label>
					<select
						id="hs-body"
						className={control}
						value={body}
						onChange={(e) => setBody(e.target.value)}
					>
						<option value="">Any body style</option>
						{BODY_STYLES.map((b) => (
							<option key={b} value={b}>
								{bodyLabel(b)}
							</option>
						))}
					</select>
				</div>
				<div className={field}>
					<label htmlFor="hs-q" className={fieldLabel}>
						Keyword
					</label>
					<input
						id="hs-q"
						type="search"
						placeholder="AWD, manual, Tacoma…"
						autoComplete="off"
						value={q}
						onChange={(e) => setQ(e.target.value)}
						className="w-full bg-transparent py-0.5 text-base font-medium outline-none placeholder:text-placeholder"
					/>
				</div>
				<Button type="submit" className="ml-2 min-h-14 rounded-2xl">
					<Search /> Search
				</Button>
			</form>

			<div className="flex gap-2 lg:hidden">
				<button
					type="button"
					onClick={() => setOpen(true)}
					className="flex min-h-[54px] flex-1 items-center gap-2.5 rounded-full border border-border-strong bg-glass px-4.5 text-base text-text-2 backdrop-blur-md"
				>
					<Search className="size-[18px]" /> Search {options.total} vehicles
				</button>
				<button
					type="button"
					onClick={() => setOpen(true)}
					aria-label="Open filters"
					className="grid size-[54px] place-items-center rounded-full bg-primary text-primary-foreground"
				>
					<SlidersHorizontal className="size-5" />
				</button>
			</div>

			<Sheet open={open} onOpenChange={setOpen}>
				<SheetContent
					side="bottom"
					className="max-h-[90svh] gap-0 overflow-y-auto rounded-t-3xl bg-[#111] p-0 light:bg-white md:inset-y-0 md:right-0 md:left-auto md:h-full md:max-h-none md:w-[min(480px,90vw)] md:rounded-none"
				>
					<div className="px-6 pt-5">
						<SheetTitle className="text-lg">Find your car</SheetTitle>
						<SheetDescription className="sr-only">
							Search the inventory
						</SheetDescription>
					</div>
					{/* biome-ignore lint/a11y/useSemanticElements: role=search landmark */}
					<form
						onSubmit={submit}
						className="grid gap-4 px-6 pt-4 pb-7"
						role="search"
					>
						<div className="grid gap-1.5">
							<label htmlFor="ms-q" className="text-sm font-medium text-text-2">
								Keyword
							</label>
							<input
								id="ms-q"
								type="search"
								className={inputCls}
								placeholder="AWD, manual, Tacoma…"
								value={q}
								onChange={(e) => setQ(e.target.value)}
							/>
						</div>
						<div className="grid grid-cols-2 gap-3">
							<div className="grid gap-1.5">
								<label
									htmlFor="ms-make"
									className="text-sm font-medium text-text-2"
								>
									Make
								</label>
								{makeSelect(selectCls, "ms-make")}
							</div>
							<div className="grid gap-1.5">
								<label
									htmlFor="ms-model"
									className="text-sm font-medium text-text-2"
								>
									Model
								</label>
								{modelSelect(selectCls, "ms-model")}
							</div>
						</div>
						<div className="grid gap-1.5">
							<label
								htmlFor="ms-price"
								className="text-sm font-medium text-text-2"
							>
								Max price
							</label>
							{priceSelect(selectCls, "ms-price")}
						</div>
						<fieldset>
							<legend className="mb-2 text-sm font-medium text-text-2">
								Body style
							</legend>
							<div className="flex flex-wrap gap-2">
								{["", ...BODY_STYLES].map((b) => (
									<label
										key={b || "any"}
										className="relative inline-flex min-h-10 cursor-pointer items-center rounded-full border border-input px-3.5 text-sm font-medium text-text-2 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground"
									>
										<input
											type="radio"
											name="ms-body"
											className="absolute inset-0 cursor-pointer opacity-0"
											checked={body === b}
											onChange={() => setBody(b)}
										/>
										{b ? bodyLabel(b as (typeof BODY_STYLES)[number]) : "Any"}
									</label>
								))}
							</div>
						</fieldset>
						<Button type="submit" className="mt-1.5">
							Show results
						</Button>
					</form>
				</SheetContent>
			</Sheet>
		</div>
	);
}
