import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { Reveal } from "#/components/common/reveal";
import { estimateMonthly } from "#/lib/finance";
import { photoSrcSet, photoUrl } from "#/lib/images";
import type { CategoryStat } from "#/server/inventory-repository";
import { CATEGORY_META } from "#/types/vehicle";

const k = (n: number) =>
	`$${n >= 100_000 ? Math.round(n / 1000) : (n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
const median = (xs: number[]) =>
	xs.length ? xs[Math.floor((xs.length - 1) / 2)] : 0;

/**
 * Vehicle categories explorer: underlined tabs, then one photo with the live
 * From / Typical / Est. /mo figures and the CTA laid over it, so the whole thing
 * fits on one screen.
 */
export function CategoryIndex({ stats }: { stats: CategoryStat[] }) {
	const [active, setActive] = useState(0);
	const reduced = useReducedMotion();
	const uid = useId();
	const s = stats[active];
	if (!s) return null;
	const meta = CATEGORY_META[s.category];
	const figures = [
		{ label: "From", value: k(s.minPrice) },
		{ label: "Typical", value: k(median(s.prices)) },
		{ label: "Est. /mo", value: `$${Math.round(estimateMonthly(s.minPrice))}` },
	];
	const years =
		s.yearMin === s.yearMax ? `${s.yearMin}` : `${s.yearMin}–${s.yearMax}`;

	const onKey = (e: React.KeyboardEvent) => {
		const n = stats.length;
		const next =
			e.key === "ArrowDown" || e.key === "ArrowRight"
				? (active + 1) % n
				: e.key === "ArrowUp" || e.key === "ArrowLeft"
					? (active - 1 + n) % n
					: e.key === "Home"
						? 0
						: e.key === "End"
							? n - 1
							: null;
		if (next === null) return;
		e.preventDefault();
		setActive(next);
		document.getElementById(`${uid}-tab-${next}`)?.focus();
	};

	return (
		<section className="section" aria-labelledby="cat-h">
			<div className="container-page">
				<Reveal className="section-head">
					<h2 id="cat-h" className="h-section">
						Vehicle <span className="text-brand">Categories</span>
					</h2>
					<p className="lead mx-auto mt-5 max-w-[62ch]">
						We have a range of pre-owned vehicles, including the best used
						luxury cars, best used classics, best used premium cars, best cheap
						used cars, best used SUVs and best used trucks for you to choose
						from.
					</p>
				</Reveal>

				{/* Tabs: underline marks the selected category */}
				<div
					role="tablist"
					aria-label="Vehicle categories"
					onKeyDown={onKey}
					className="no-scrollbar -mx-4 mb-5 flex overflow-x-auto border-b px-4 sm:mx-0 sm:justify-center sm:px-0"
				>
					{stats.map((c, i) => {
						const on = i === active;
						return (
							<button
								key={c.category}
								id={`${uid}-tab-${i}`}
								type="button"
								role="tab"
								aria-selected={on}
								aria-controls={`${uid}-panel`}
								tabIndex={on ? 0 : -1}
								onClick={() => setActive(i)}
								className={cn(
									"relative flex flex-none cursor-pointer items-center gap-2 px-4 pt-2 pb-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors sm:px-6 sm:text-base",
									on
										? "text-foreground"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{CATEGORY_META[c.category].label}
								<span className="text-[12px] font-medium text-muted-foreground tabular-nums">
									{c.count}
								</span>
								{on && (
									<motion.span
										layoutId={`${uid}-underline`}
										aria-hidden
										className="absolute inset-x-3 -bottom-px h-[3px] rounded-full bg-brand sm:inset-x-5"
										transition={
											reduced
												? { duration: 0 }
												: { type: "spring", stiffness: 420, damping: 36 }
										}
									/>
								)}
							</button>
						);
					})}
				</div>

				{/* Panel: the whole photo (never cropped) on a blurred copy of itself;
				    details sit on the photo, left on desktop, under the car on phones. */}
				<div
					id={`${uid}-panel`}
					role="tabpanel"
					aria-labelledby={`${uid}-tab-${active}`}
					className="relative isolate overflow-hidden rounded-[var(--radius)] bg-[#0a0a0a] lg:h-[min(560px,64svh)] lg:min-h-[440px]"
				>
					<AnimatePresence initial={false}>
						<motion.div
							key={s.category}
							aria-hidden
							className="absolute inset-0 -z-20"
							initial={reduced ? false : { opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={reduced ? undefined : { opacity: 0 }}
							transition={{ duration: 0.6 }}
						>
							<img
								src={photoUrl(meta.photo, 400)}
								alt=""
								className="h-full w-full scale-125 object-cover blur-3xl brightness-[0.45] saturate-150"
							/>
						</motion.div>
					</AnimatePresence>
					<div
						aria-hidden
						className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgb(0_0_0/0.6),transparent_55%)] lg:bg-[linear-gradient(90deg,rgb(0_0_0/0.7)_0%,rgb(0_0_0/0.35)_38%,transparent_60%)]"
					/>

					<div className="relative aspect-[3/2] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[64%]">
						<AnimatePresence initial={false}>
							<motion.img
								key={s.category}
								src={photoUrl(meta.photo, 1600)}
								srcSet={photoSrcSet(meta.photo, [800, 1200, 1600, 2400])}
								sizes="(min-width: 1024px) 64vw, 100vw"
								alt={`${meta.label} vehicles`}
								className="absolute inset-0 h-full w-full object-contain lg:object-right"
								initial={reduced ? false : { opacity: 0, scale: 1.03 }}
								animate={{ opacity: 1, scale: 1 }}
								exit={reduced ? undefined : { opacity: 0 }}
								transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
							/>
						</AnimatePresence>
					</div>

					<span className="absolute top-4 left-4 rounded-full bg-black/55 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur-md sm:top-6 sm:left-6">
						{s.count} in stock · {years}
					</span>

					<motion.div
						key={s.category}
						initial={reduced ? false : { opacity: 0, y: 12 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{
							duration: 0.45,
							delay: 0.08,
							ease: [0.16, 1, 0.3, 1],
						}}
						className="relative grid gap-5 p-5 text-white sm:p-8 lg:absolute lg:inset-y-0 lg:left-0 lg:w-[40%] lg:content-end lg:gap-7 lg:p-10"
					>
						<div className="min-w-0">
							<h3 className="text-[32px] font-semibold leading-none tracking-[-0.035em] sm:text-[44px] lg:text-[52px]">
								{meta.label}
							</h3>
							<p className="mt-2 truncate text-sm text-white/75">
								{s.makes.slice(0, 5).join(" · ")}
							</p>
							<dl className="mt-5 grid max-w-[440px] grid-cols-3 divide-x divide-white/20">
								{figures.map((f, n) => (
									<div key={f.label} className={n === 0 ? "pr-4" : "px-4"}>
										<dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65">
											{f.label}
										</dt>
										<dd
											className={cn(
												"mt-1.5 font-semibold tracking-[-0.03em] tabular-nums text-[clamp(22px,2.2vw,32px)]",
												n === 0 && "text-acc-d-text",
											)}
										>
											{f.value}
										</dd>
									</div>
								))}
							</dl>
						</div>

						<Link
							to="/inventory"
							search={{ category: s.category }}
							className="group inline-flex items-center justify-between gap-4 justify-self-start rounded-full bg-white py-2 pr-2 pl-6 font-semibold text-[#0a0a0a] transition-colors hover:bg-acc-d hover:text-acc-d-fg"
						>
							Shop {s.count} {meta.label}
							<span className="grid size-11 place-items-center rounded-full bg-[#0a0a0a] text-white transition-[rotate] duration-300 group-hover:rotate-45">
								<ArrowUpRight className="size-5" />
							</span>
						</Link>
					</motion.div>
				</div>

				{/* <p className="mt-4 text-[13px] text-muted-foreground">
					Est. /mo uses the lowest price with 10% down, 72 months at 7.49% APR.
					Illustration only, not an offer of credit.
				</p> */}
			</div>
		</section>
	);
}
