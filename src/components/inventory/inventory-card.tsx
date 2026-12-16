import { ArrowUpRight, Phone } from "lucide-react";
import type * as React from "react";
import { isFresh, StatusBadge } from "#/components/vehicle/status-badge";
import { VehiclePhoto } from "#/components/vehicle/vehicle-photo";
import { trackContact } from "#/lib/contact-links";
import { useDealer } from "#/lib/dealer";
import { estimateMonthly } from "#/lib/finance";
import { miles, money } from "#/lib/format";
import { activePromo, promoEnds, type Vehicle } from "#/types/vehicle";

/**
 * Quiet inventory card: photo first, two lines of text, one small Call button (PRD CM-01).
 * It is a real link to the canonical vehicle page (crawlable, Ctrl/⌘-click opens a tab),
 * but a normal click opens the side panel so the shopper keeps their place.
 */
export function InventoryCard({
	vehicle: v,
	onOpen,
	priority = false,
}: {
	vehicle: Vehicle;
	onOpen: (v: Vehicle) => void;
	priority?: boolean;
}) {
	const dealer = useDealer();
	const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
			return;
		e.preventDefault();
		onOpen(v);
	};
	const priceLabel = v.callForPrice ? "Call for Price" : money(v.price);
	const hasDrop =
		!v.callForPrice &&
		typeof v.previousPrice === "number" &&
		v.previousPrice > v.price;
	const promo = activePromo(v);
	return (
		<div className="relative min-w-0">
			<a
				href={`/vehicle/${v.slug}`}
				onClick={onClick}
				className="group block min-w-0 rounded-lg outline-offset-4"
				aria-label={`${v.fullTitle}, ${priceLabel}`}
			>
				<div className="relative overflow-hidden rounded-lg ring-1 ring-border transition-[box-shadow] duration-300 group-hover:ring-border-strong">
					<VehiclePhoto
						photo={v.photos[0]}
						src={v.coverImageUrl}
						alt=""
						priority={priority}
						sizes="(min-width: 1024px) 31vw, (min-width: 640px) 46vw, 92vw"
					/>
					{/* Top-left stack: the Call button owns the top-right corner. */}
					<div className="absolute top-3 left-3 z-[2] flex max-w-[calc(100%-4.5rem)] flex-col items-start gap-1.5">
						<StatusBadge vehicle={v} onPhoto hideFresh />
						{promo && (
							<span className="max-w-full truncate rounded-sm bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
								{promo.label}
								<span className="font-medium opacity-85">
									{" "}
									· ends {promoEnds(promo.expiresAt)}
								</span>
							</span>
						)}
					</div>
					<span
						aria-hidden
						className="absolute right-3 bottom-3 z-[2] grid size-9 translate-y-1 place-items-center rounded-full bg-white text-[#0a0a0a] opacity-0 shadow-float transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100"
					>
						<ArrowUpRight className="size-4" />
					</span>
				</div>
				<div className="mt-3.5 flex items-start justify-between gap-4 px-0.5">
					<div className="min-w-0">
						<h3 className="truncate text-[17px] font-semibold tracking-[-0.015em] transition-colors group-hover:text-brand">
							{v.title}
						</h3>
						<p className="truncate text-sm text-muted-foreground">
							{v.trim || v.body}
						</p>
					</div>
					<div className="flex-none text-right tabular-nums">
						<p className="text-[17px] font-semibold tracking-[-0.015em]">
							{priceLabel}
						</p>
						{hasDrop ? (
							<p className="text-[12px] text-muted-foreground line-through">
								Was {money(v.previousPrice ?? 0)}
							</p>
						) : (
							!v.callForPrice &&
							v.showPaymentEstimate !== false &&
							v.price > 0 && (
								<p className="text-[13px] text-muted-foreground">
									{money(estimateMonthly(v.price))}/mo*
								</p>
							)
						)}
					</div>
				</div>
				<p className="mt-2 truncate px-0.5 text-[13px] text-text-2 tabular-nums">
					{isFresh(v) && v.status === "available" && (
						<>
							<span className="font-semibold text-brand">New this week</span>
							<Dot />
						</>
					)}
					{miles(v.mileage)}
					<Dot />
					{v.drivetrain}
					<Dot />
					{v.gearbox}
					{v.fuel !== "Gasoline" && (
						<>
							<Dot />
							{v.fuel}
						</>
					)}
				</p>
			</a>
			{/* Sibling of the card link (a link can't sit inside a link); sits on the photo. */}
			{dealer.tel && v.status !== "sold" && (
				<a
					href={`tel:${dealer.tel}`}
					onClick={() => trackContact("call", v.stock)}
					aria-label={`Call about the ${v.fullTitle}`}
					title={dealer.phone ? `Call ${dealer.phone}` : "Call"}
					className="absolute top-3 right-3 z-[3] grid size-9 place-items-center rounded-full bg-white/90 text-[#0a0a0a] shadow-float backdrop-blur transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2"
				>
					<Phone className="size-4" />
				</a>
			)}
		</div>
	);
}

function Dot() {
	return (
		<span
			aria-hidden
			className="mx-2 inline-block size-[3px] -translate-y-[3px] rounded-full bg-border-strong"
		>
			{" "}
		</span>
	);
}
