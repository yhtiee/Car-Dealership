import { cn } from "cn";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as React from "react";

/**
 * Tesla-style carousel (approved). Native scroll-snap for buttery touch swiping;
 * slides start at the page margin with the next one peeking in; square white arrows
 * on hover (desktop); pill dots. No autoplay (client brief: no unnecessary motion).
 */
const VARIANTS = {
	hero: "[--slide-w:86vw] md:[--slide-w:min(70vw,1000px)]",
	cards: "[--slide-w:76vw] sm:[--slide-w:44vw] lg:[--slide-w:min(29vw,410px)]",
} as const;

export function Carousel({
	label,
	variant = "cards",
	children,
	className,
}: {
	label: string;
	variant?: keyof typeof VARIANTS;
	children: React.ReactNode;
	className?: string;
}) {
	const slides = React.Children.toArray(children);
	const trackRef = React.useRef<HTMLDivElement>(null);
	const [active, setActive] = React.useState(0);
	const [edges, setEdges] = React.useState({
		start: true,
		end: slides.length <= 1,
	});
	const reduced = useReducedMotion();

	const targetFor = React.useCallback((i: number) => {
		const track = trackRef.current;
		const el = track?.children[i] as HTMLElement | undefined;
		if (!track || !el) return 0;
		return (
			el.offsetLeft -
			Number.parseFloat(getComputedStyle(track).paddingLeft || "0")
		);
	}, []);

	const update = React.useCallback(() => {
		const track = trackRef.current;
		if (!track) return;
		const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
		let best = 0;
		let bestDist = Number.POSITIVE_INFINITY;
		for (let i = 0; i < track.children.length; i++) {
			const d = Math.abs(targetFor(i) - track.scrollLeft);
			if (d < bestDist) {
				bestDist = d;
				best = i;
			}
		}
		setActive(atEnd ? track.children.length - 1 : best);
		setEdges({ start: track.scrollLeft < 4, end: atEnd });
	}, [targetFor]);

	React.useEffect(() => {
		update();
		const track = trackRef.current;
		if (!track) return;
		let raf = 0;
		const onScroll = () => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(update);
		};
		track.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			track.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
			cancelAnimationFrame(raf);
		};
	}, [update]);

	const go = (i: number) => {
		const clamped = Math.max(0, Math.min(slides.length - 1, i));
		trackRef.current?.scrollTo({
			left: targetFor(clamped),
			behavior: reduced ? "auto" : "smooth",
		});
	};

	const arrow =
		"absolute top-[calc(50%-26px)] z-[5] grid size-12 -translate-y-1/2 place-items-center rounded-lg bg-white text-[#0a0a0a] opacity-0 shadow-[0_6px_20px_rgb(0_0_0/0.28)] transition-[opacity,background-color,color] duration-200 hover:bg-acc-d hover:text-acc-d-fg focus-visible:opacity-100 group-hover:opacity-100 disabled:!opacity-0 disabled:pointer-events-none [@media(hover:none)]:hidden";

	return (
		<section
			aria-roledescription="carousel"
			aria-label={label}
			className={cn(
				"group relative",
				"[--pad:16px] [--gap:12px] md:[--pad:32px] md:[--gap:20px] xl:[--gap:24px] xl:[--pad:max(40px,calc((100vw_-_1360px)/2_+_40px))]",
				VARIANTS[variant],
				className,
			)}
		>
			<button
				type="button"
				aria-label="Previous slide"
				disabled={edges.start}
				onClick={() => go(active - 1)}
				className={cn(arrow, "left-[max(12px,calc(var(--pad)-20px))]")}
			>
				<ChevronLeft className="size-5" />
			</button>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: scrollable region must be keyboard-focusable (WCAG 2.1.1); arrow keys move between slides */}
			<div
				ref={trackRef}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: see above
				tabIndex={0}
				onKeyDown={(e) => {
					if (e.key === "ArrowRight") {
						e.preventDefault();
						go(active + 1);
					}
					if (e.key === "ArrowLeft") {
						e.preventDefault();
						go(active - 1);
					}
				}}
				className="no-scrollbar relative grid snap-x snap-mandatory auto-cols-[var(--slide-w)] grid-flow-col gap-[var(--gap)] overflow-x-auto overscroll-x-contain px-[var(--pad)] pt-0.5 pb-1.5 [scroll-padding-inline:var(--pad)] focus-visible:outline-offset-[-2px]"
			>
				{slides.map((s, i) => (
					// biome-ignore lint/a11y/useSemanticElements: WAI-ARIA APG carousel pattern uses role=group + aria-roledescription=slide
					<div
						key={(s as React.ReactElement).key ?? i}
						role="group"
						aria-roledescription="slide"
						aria-label={`${i + 1} of ${slides.length}`}
						className="snap-start"
					>
						{s}
					</div>
				))}
			</div>
			<button
				type="button"
				aria-label="Next slide"
				disabled={edges.end}
				onClick={() => go(active + 1)}
				className={cn(arrow, "right-6")}
			>
				<ChevronRight className="size-5" />
			</button>
			<div className="mt-5.5 flex items-center justify-center gap-4">
				<div className="flex items-center gap-2">
					{slides.map((_, i) => (
						<button
							// biome-ignore lint/suspicious/noArrayIndexKey: dots are positional
							key={i}
							type="button"
							aria-label={`Go to slide ${i + 1} of ${slides.length}`}
							aria-current={i === active}
							onClick={() => go(i)}
							className="h-2 w-2 rounded-full bg-border-strong transition-[width,background-color] duration-300 hover:bg-muted-foreground aria-[current=true]:w-7 aria-[current=true]:bg-foreground"
						/>
					))}
				</div>
				<span
					aria-hidden
					className="min-w-11 text-center text-[13px] tabular-nums text-muted-foreground"
				>
					{active + 1} / {slides.length}
				</span>
			</div>
		</section>
	);
}
