import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Search } from "lucide-react";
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
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { money } from "#/lib/format";
import { HERO, photoUrl } from "#/lib/images";
import { site } from "#/lib/site";
import { useTheme } from "#/lib/theme";
import { BODY_STYLES, bodyLabel } from "#/types/vehicle";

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
export function Hero({ options }: { options: SearchOptions }) {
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
		<>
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
							style={
								interactive ? { x: imgX, y: imgY, scale: 1.02 } : undefined
							}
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
						<p className="flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.22em] text-brand sm:gap-4 sm:text-[13px]">
							<span
								aria-hidden
								className="h-px w-8 bg-current opacity-60 sm:w-12"
							/>
							Quality pre-owned vehicles
							<span
								aria-hidden
								className="h-px w-8 bg-current opacity-60 sm:w-12"
							/>
						</p>
						<h1
							id="hero-title"
							className="mt-5 font-semibold leading-[0.98] tracking-[-0.045em] text-[38px] sm:text-[clamp(42px,5.2vw,76px)] [@media(min-width:1024px)_and_(max-height:800px)]:text-[56px]"
						>
							Drive Royal.
							<br />
							<span className="text-brand">Drive with Confidence.</span>
						</h1>
						<p className="mt-4 mb-7 max-w-[30ch] text-base leading-snug text-text-2 sm:max-w-none sm:text-lg light:font-medium dark:text-[#e5e5e5] light:text-[#262626]">
							From everyday essentials to extraordinary automobiles.
						</p>
						<div className="flex w-full max-w-[420px] flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center lg:w-auto lg:max-w-none">
							<Button
								asChild
								className="w-full sm:w-auto sm:flex-[1_1_150px] lg:flex-none"
							>
								<Link to="/inventory">
									View inventory <ArrowRight />
								</Link>
							</Button>
							<Button
								asChild
								variant="outline"
								className="w-full border-[var(--acc-d)] backdrop-blur-md hover:border-[var(--acc-d)] hover:bg-[color-mix(in_oklab,var(--acc-d)_14%,transparent)] sm:w-auto sm:flex-[1_1_150px] lg:flex-none light:bg-white/80 dark:bg-black/30"
							>
								<Link to="/contact">Get in touch</Link>
							</Button>
						</div>
					</div>
				</motion.div>

				<div className="container-page relative z-[3] mt-auto hidden lg:block">
					<HeroSearch options={options} layout="bar" />
				</div>
			</section>
			<section
				className="container-page pt-10 pb-4 lg:hidden"
				aria-label="Find your next vehicle"
			>
				<HeroSearch options={options} layout="stack" />
			</section>
		</>
	);
}

const ANY = "any";

/** shadcn/ui Select with an "Any ..." option (Radix needs a non-empty value). */
function FieldSelect({
	id,
	label,
	value,
	onChange,
	placeholder,
	items,
	layout,
}: {
	id: string;
	label: string;
	value: string;
	onChange: (v: string) => void;
	placeholder: string;
	items: { value: string; label: string }[];
	layout: "bar" | "stack";
}) {
	const bar = layout === "bar";
	return (
		<div
			className={
				bar
					? "min-w-0 border-r border-glass-line px-4.5 py-2 text-left"
					: "grid min-w-0 gap-1.5"
			}
		>
			<label
				htmlFor={id}
				className={
					bar
						? "mb-0.5 block text-xs font-medium text-muted-foreground"
						: "text-sm font-medium text-text-2"
				}
			>
				{label}
			</label>
			<Select
				value={value || ANY}
				onValueChange={(v) => onChange(v === ANY ? "" : v)}
			>
				<SelectTrigger
					id={id}
					className={
						bar
							? "h-auto! w-full cursor-pointer border-0 bg-transparent! p-0 py-0.5 text-base font-medium text-foreground shadow-none hover:bg-transparent! focus-visible:ring-0 [&_svg]:opacity-70"
							: "h-[52px]! w-full cursor-pointer rounded-[14px] border-input bg-surface-inset! px-4 text-base text-foreground shadow-none hover:bg-surface-inset! focus-visible:border-brand focus-visible:ring-[3px] focus-visible:ring-brand-soft"
					}
				>
					<SelectValue placeholder={placeholder} />
				</SelectTrigger>
				<SelectContent
					position="popper"
					sideOffset={bar ? 14 : 6}
					className="max-h-72 min-w-[var(--radix-select-trigger-width)] rounded-2xl border-border bg-card p-1 shadow-float"
				>
					<SelectItem
						value={ANY}
						className="cursor-pointer rounded-lg py-2.5 pl-3 text-[15px] focus:bg-chip"
					>
						{placeholder}
					</SelectItem>
					{items.map((it) => (
						<SelectItem
							key={it.value}
							value={it.value}
							className="cursor-pointer rounded-lg py-2.5 pl-3 text-[15px] focus:bg-chip"
						>
							{it.label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

/**
 * "Find your next vehicle": laptop and up keep the glass bar in the hero;
 * phones/tablets get a 2x2 grid with the button underneath.
 */
function HeroSearch({
	options,
	layout,
}: {
	options: SearchOptions;
	layout: "bar" | "stack";
}) {
	const navigate = useNavigate();
	const [make, setMake] = useState("");
	const [model, setModel] = useState("");
	const [priceMax, setPriceMax] = useState("");
	const [body, setBody] = useState("");
	const models = make
		? (options.modelsByMake[make] ?? [])
		: [...new Set(Object.values(options.modelsByMake).flat())].sort();
	const id = (k: string) => `${layout}-${k}`;

	const submit = (e?: React.FormEvent) => {
		e?.preventDefault();
		if (site.features.homeDemoOnly) return;
		void navigate({
			to: "/inventory",
			search: {
				make: make || undefined,
				model: model || undefined,
				price_max: priceMax ? Number(priceMax) : undefined,
				body: body ? [body] : undefined,
			},
		});
	};

	const fields = (
		<>
			<FieldSelect
				id={id("make")}
				label="Make"
				placeholder="Any make"
				value={make}
				onChange={(v) => {
					setMake(v);
					setModel("");
				}}
				items={options.makes.map((m) => ({ value: m, label: m }))}
				layout={layout}
			/>
			<FieldSelect
				id={id("model")}
				label="Model"
				placeholder="Any model"
				value={model}
				onChange={setModel}
				items={models.map((m) => ({ value: m, label: m }))}
				layout={layout}
			/>
			<FieldSelect
				id={id("price")}
				label="Max price"
				placeholder="Any price"
				value={priceMax}
				onChange={setPriceMax}
				items={PRICE_STEPS.map((p) => ({
					value: String(p),
					label: `Under ${money(p)}`,
				}))}
				layout={layout}
			/>
			<FieldSelect
				id={id("body")}
				label="Body style"
				placeholder="Any body style"
				value={body}
				onChange={setBody}
				items={BODY_STYLES.map((b) => ({ value: b, label: bodyLabel(b) }))}
				layout={layout}
			/>
		</>
	);

	const heading = (
		<h2
			className={
				layout === "bar"
					? "mb-3 text-[15px] font-semibold tracking-[-0.01em]"
					: "mb-5 text-[26px] font-semibold leading-tight tracking-[-0.025em]"
			}
		>
			Find your next vehicle
		</h2>
	);

	if (layout === "bar") {
		return (
			<div className="mx-auto max-w-[1180px]">
				{heading}
				{/* biome-ignore lint/a11y/useSemanticElements: role=search on a form is the widely supported search landmark */}
				<form
					role="search"
					aria-label="Find your next vehicle"
					onSubmit={submit}
					className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] items-center rounded-[22px] border border-glass-border bg-glass p-2 shadow-float backdrop-blur-xl [&>div:nth-child(4)]:border-r-0"
				>
					{fields}
					<Button type="submit" className="ml-2 min-h-14 rounded-2xl px-7">
						<Search /> Search inventory
					</Button>
				</form>
			</div>
		);
	}

	return (
		<div>
			{heading}
			{/* biome-ignore lint/a11y/useSemanticElements: role=search on a form is the widely supported search landmark */}
			<form
				role="search"
				aria-label="Find your next vehicle"
				onSubmit={submit}
				className="grid gap-4"
			>
				<div className="grid grid-cols-2 gap-3">{fields}</div>
				<Button type="submit" className="w-full">
					<Search /> Search inventory
				</Button>
			</form>
		</div>
	);
}
