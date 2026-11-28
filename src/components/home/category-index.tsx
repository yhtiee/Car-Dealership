import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "#/components/common/reveal";
import { estimateMonthly } from "#/lib/finance";
import type { CategoryStat } from "#/server/inventory-repository";
import { CATEGORY_META } from "#/types/vehicle";

const k = (n: number) =>
	`$${n >= 100_000 ? Math.round(n / 1000) : (n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
const median = (xs: number[]) =>
	xs.length ? xs[Math.floor((xs.length - 1) / 2)] : 0;

/**
 * "The Index": categories as an editorial typographic index. No photos, no drawings:
 * big type plus three live figures per lane. On hover (desktop) the makes line becomes
 * a ticker of the actual models in stock.
 */
export function CategoryIndex({
	stats,
	total,
}: {
	stats: CategoryStat[];
	total: number;
}) {
	return (
		<section className="pb-20 lg:pb-30" aria-labelledby="cat-h">
			<div className="container-page">
				<Reveal className="mb-8 flex flex-col gap-5 lg:mb-12 lg:flex-row lg:items-end lg:justify-between">
					<div>
						<p className="kicker">Vehicle Categories</p>
						<h2 id="cat-h" className="h-section mt-3.5">
							Pick your lane.
						</h2>
					</div>
					<p className="text-sm text-muted-foreground tabular-nums">
						{total} cars · {stats.length} lanes · updated daily
					</p>
				</Reveal>

				<ol className="border-t">
					{stats.map((s, i) => {
						const meta = CATEGORY_META[s.category];
						const figures = [
							{ label: "From", value: k(s.minPrice) },
							{ label: "Typical", value: k(median(s.prices)) },
							{
								label: "Est. /mo",
								value: `$${Math.round(estimateMonthly(s.minPrice))}`,
							},
						];
						const ticker = s.models.join("   ·   ");
						return (
							<Reveal as="li" key={s.category} delay={i * 50}>
								<Link
									to="/inventory"
									search={{ category: s.category }}
									className="group relative isolate grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-5 border-b py-6 lg:grid-cols-[64px_minmax(0,1.15fr)_minmax(0,1fr)_56px] lg:gap-8 lg:py-7"
								>
									<span
										aria-hidden
										className="absolute inset-0 -z-10 origin-left scale-x-0 bg-[linear-gradient(90deg,var(--brand-soft),transparent_85%)] transition-transform duration-500 ease-out-expo group-hover:scale-x-100 group-focus-visible:scale-x-100"
									/>

									<span className="hidden font-mono text-sm text-muted-foreground tabular-nums lg:block">
										0{i + 1}
									</span>

									<div className="min-w-0">
										<p className="flex items-start gap-2 font-semibold leading-[0.9] tracking-[-0.05em] text-[clamp(42px,5.4vw,84px)] transition-transform duration-500 ease-out-expo group-hover:translate-x-2">
											{meta.label}
											<sup className="mt-[0.18em] font-mono text-[0.22em] font-semibold tracking-normal text-brand tabular-nums">
												{s.count}
											</sup>
										</p>
										{/* Makes line; on hover it becomes a ticker of the real models in stock */}
										<div className="relative mt-3 h-5 overflow-hidden text-sm text-muted-foreground">
											<p className="truncate transition-[opacity,transform] duration-300 lg:group-hover:-translate-y-full lg:group-hover:opacity-0">
												{s.makes.slice(0, 4).join(" · ")} ·{" "}
												{s.yearMin === s.yearMax
													? s.yearMin
													: `${s.yearMin}–${s.yearMax}`}
											</p>
											<div
												aria-hidden
												className="absolute inset-0 hidden translate-y-full opacity-0 transition-[opacity,transform] duration-300 [mask-image:linear-gradient(90deg,#000_80%,transparent)] lg:block lg:group-hover:translate-y-0 lg:group-hover:opacity-100"
											>
												<p className="ticker flex w-max whitespace-pre font-medium text-foreground">
													<span>{ticker} · </span>
													<span>{ticker} · </span>
												</p>
											</div>
										</div>
									</div>

									{/* Three live figures */}
									<dl className="col-span-2 row-start-2 grid grid-cols-3 divide-x divide-border lg:col-span-1 lg:row-start-auto">
										{figures.map((f, n) => (
											<div key={f.label} className={n === 0 ? "pr-4" : "px-4"}>
												<dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
													{f.label}
												</dt>
												<dd
													className={`mt-1.5 font-semibold tracking-[-0.03em] tabular-nums text-[clamp(20px,2vw,30px)] ${n === 0 ? "text-brand" : ""}`}
												>
													{f.value}
												</dd>
											</div>
										))}
									</dl>

									<span className="col-start-2 row-start-1 grid size-12 place-items-center justify-self-end rounded-full border border-border-strong transition-[background-color,border-color,color,rotate] duration-300 group-hover:rotate-45 group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground lg:col-start-auto lg:row-start-auto">
										<ArrowUpRight className="size-5" />
										<span className="sr-only">
											Shop {s.count} {meta.label}, from {k(s.minPrice)}
										</span>
									</span>
								</Link>
							</Reveal>
						);
					})}
				</ol>
				<p className="mt-4 text-[13px] text-muted-foreground">
					Est. /mo uses the lowest price with 10% down, 72 months at 7.49% APR.
					Illustration only, not an offer of credit.
				</p>
			</div>
		</section>
	);
}
