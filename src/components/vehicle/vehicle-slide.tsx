import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Button } from "#/components/ui/button";
import { estimateMonthly } from "#/lib/finance";
import { miles, money } from "#/lib/format";
import { photoSrcSet, photoUrl } from "#/lib/images";
import {
	activePromo,
	bodyLabel,
	CATEGORY_META,
	promoEnds,
	type Vehicle,
} from "#/types/vehicle";
import { StatusBadge } from "./status-badge";

/**
 * Tesla-structure slide (approved): full 3:2 photo edge to edge (never cropped),
 * label top-left, title + price line over a dark fade, two buttons.
 * Hero size: buttons sit on the photo from md up; cards: buttons sit below the photo.
 */
export function VehicleSlide({
	vehicle: v,
	size = "card",
}: {
	vehicle: Vehicle & {
		coverImageUrl?: string;
		callForPrice?: boolean;
		previousPrice?: number | null;
	};
	size?: "hero" | "card";
}) {
	const hero = size === "hero";
	const label =
		v.category === "suv" || v.category === "truck"
			? bodyLabel(v.body)
			: `${CATEGORY_META[v.category].label} · ${bodyLabel(v.body)}`;
	const photo = v.photos[0];
	const customCover = v.coverImageUrl;
	const promo = activePromo(v);

	const actions = (className: string) => (
		<div className={cn("relative z-[3] gap-2.5", className)}>
			<Button
				asChild
				size="sm"
				className={cn(
					"flex-1",
					hero && "md:min-h-12 md:min-w-[190px] md:flex-none md:text-[15px]",
				)}
			>
				<Link to="/vehicle/$slug" params={{ slug: v.slug }}>
					View details
				</Link>
			</Button>
			<Button
				asChild
				size="sm"
				variant="white"
				className={cn(
					"flex-1",
					hero && "md:min-h-12 md:min-w-[190px] md:flex-none md:text-[15px]",
				)}
			>
				<Link to="/vehicle/$slug" params={{ slug: v.slug }} hash="availability">
					Check availability
				</Link>
			</Button>
		</div>
	);

	return (
		<article
			className={cn(
				"flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-card",
				hero && "md:border-0",
				"[--primary:var(--acc-d)] [--primary-foreground:var(--acc-d-fg)] [--primary-hover:color-mix(in_oklab,var(--acc-d)_85%,#fff)]",
			)}
		>
			<div className="tslide-media relative isolate aspect-[3/2] bg-[#111] text-white">
				{customCover ? (
					<img
						src={customCover}
						alt={`${v.fullTitle}, ${v.exteriorColor}`}
						loading="lazy"
						decoding="async"
						className="absolute inset-0 size-full object-cover"
					/>
				) : (
					photo && (
						<img
							src={photoUrl(photo, 1400)}
							srcSet={photoSrcSet(photo, [640, 1000, 1400, 2000])}
							sizes={
								hero
									? "(min-width: 768px) 70vw, 86vw"
									: "(min-width: 1024px) 29vw, (min-width: 640px) 44vw, 76vw"
							}
							alt={`${v.fullTitle}, ${v.exteriorColor}`}
							loading="lazy"
							decoding="async"
							className="absolute inset-0 size-full object-cover"
						/>
					)
				)}
				<p
					className={cn(
						"absolute top-3.5 left-4 z-[2] flex items-center gap-2 text-sm font-semibold [text-shadow:0_1px_8px_rgb(0_0_0/0.4)]",
						hero && "md:top-6 md:left-8 md:text-[15px]",
					)}
				>
					{label}
					<StatusBadge vehicle={v} onPhoto className="[text-shadow:none]" />
				</p>
				{promo && (
					<span
						className={cn(
							"absolute top-3 right-4 z-[2] max-w-[55%] truncate rounded-sm bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground",
							hero && "md:top-5.5 md:right-8 md:text-[13px]",
						)}
					>
						{promo.label}
						<span className="font-medium opacity-85">
							{" "}
							· ends {promoEnds(promo.expiresAt)}
						</span>
					</span>
				)}
				<div
					className={cn(
						"absolute inset-x-4 bottom-3.5 z-[2]",
						hero && "md:inset-x-8 md:bottom-7",
					)}
				>
					<h3
						className={cn(
							"font-semibold leading-[1.02] tracking-[-0.035em] [text-shadow:0_2px_16px_rgb(0_0_0/0.35)]",
							hero
								? "text-[clamp(22px,2.9vw,44px)]"
								: "text-[22px] tracking-[-0.025em]",
						)}
					>
						<Link
							to="/vehicle/$slug"
							params={{ slug: v.slug }}
							className="after:absolute after:inset-0"
						>
							{hero ? v.fullTitle : v.title}
						</Link>
					</h3>
					<p
						className={cn(
							"mt-1.5 flex flex-wrap gap-x-3 gap-y-1 tabular-nums text-white/90",
							hero ? "text-[15px] md:mt-2 md:text-[17px]" : "text-sm",
						)}
					>
						<span>
							{v.callForPrice ? "Call for Price" : money(v.price)}
							{promo && promo.discount > 0 && v.regularPrice && (
								<span className="ml-1.5 text-white/65 line-through">
									{money(v.regularPrice)}
								</span>
							)}{" "}
							· {miles(v.mileage)}
						</span>
						{!v.callForPrice && v.price > 0 && (
							<Link
								to="/vehicle/$slug"
								params={{ slug: v.slug }}
								hash="payment"
								className="relative z-[3] underline decoration-white/50 underline-offset-4 hover:decoration-acc-d-text"
							>
								Est. {money(estimateMonthly(v.price))}/mo*
							</Link>
						)}
					</p>
					{hero && actions("mt-4.5 hidden md:flex")}
				</div>
			</div>
			{actions(cn("flex p-3", hero && "md:hidden"))}
		</article>
	);
}
