import { cn } from "cn";
import type { Vehicle } from "#/types/vehicle";

const FRESH_DAYS = 3;

export function isFresh(v: Vehicle, now = Date.UTC(2026, 10, 28)): boolean {
	return now - Date.parse(v.listedAt) <= FRESH_DAYS * 86_400_000;
}

const tone = {
	soon: "bg-[color-mix(in_oklab,var(--info)_18%,transparent)] text-info",
	warn: "bg-[color-mix(in_oklab,var(--warning)_18%,transparent)] text-warning",
	ok: "bg-[color-mix(in_oklab,var(--success)_18%,transparent)] text-success",
	brand: "bg-primary text-primary-foreground",
	onPhoto: "bg-[rgb(10_10_10/0.72)] text-white backdrop-blur-md",
};

/** PRD §8.5 status rules: what the shopper sees for each status. */
export function StatusBadge({
	vehicle,
	onPhoto = false,
	showAvailable = false,
	hideFresh = false,
	className,
}: {
	vehicle: Vehicle;
	onPhoto?: boolean;
	showAvailable?: boolean;
	/** Inventory cards show freshness as text instead of a badge. */
	hideFresh?: boolean;
	className?: string;
}) {
	const map = {
		coming_soon: { label: "Coming soon", cls: tone.soon },
		reserved: { label: "Reserved", cls: tone.warn },
		pending: { label: "Sale pending", cls: tone.warn },
		sold: { label: "Sold", cls: tone.warn },
		available:
			isFresh(vehicle) && !hideFresh
				? { label: "Just arrived", cls: tone.brand }
				: showAvailable
					? { label: "Available", cls: tone.ok }
					: null,
	} as const;
	const b = map[vehicle.status];
	if (!b) return null;
	const isBrand = b.cls === tone.brand;
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
				onPhoto && !isBrand ? tone.onPhoto : b.cls,
				className,
			)}
		>
			{!isBrand && (
				<span aria-hidden className="size-1.5 rounded-full bg-current" />
			)}
			{b.label}
		</span>
	);
}
