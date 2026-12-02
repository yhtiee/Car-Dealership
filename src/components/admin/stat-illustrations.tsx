import { cn } from "cn";
import type * as React from "react";

/**
 * Minimalist admin stat illustrations sharing Auto Royal's line-art language:
 * crisp 1.5px neutral strokes (`var(--ill-line)`) with restrained Royal Gold or semantic accents.
 */
function StatSvg({
	children,
	className,
}: {
	children: React.ReactNode;
	className?: string;
}) {
	return (
		<svg
			viewBox="0 0 36 36"
			fill="none"
			strokeWidth={1.5}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className={cn("ill size-9 shrink-0", className)}
		>
			{children}
		</svg>
	);
}

/* ---------- Analytics KPI Illustrations ---------- */

/** Active inventory value: minimalist car profile + gold price tag */
export function InventoryValueIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<path
				d="M5 23.5h26v-3.5l-3.2-1.2-3.3-4.8H11.8l-3 4.8L5 20v3.5Z"
				className="stroke-[var(--ill-line)]"
			/>
			<circle cx="11" cy="24" r="2.2" className="stroke-[var(--ill-line)]" />
			<circle cx="25" cy="24" r="2.2" className="stroke-[var(--ill-line)]" />
			<path
				d="M22.5 7.5h5.8v5.8l-5.6 5.6-5.8-5.8 5.6-5.6Z"
				className="stroke-brand"
			/>
			<circle cx="25.5" cy="10.5" r="0.9" className="fill-brand stroke-none" />
		</StatSvg>
	);
}

/** Sold volume: dealership key + gold confirmation ring */
export function SoldVolumeIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<circle cx="13" cy="18" r="6" className="stroke-[var(--ill-line)]" />
			<circle cx="11.5" cy="18" r="1.4" className="stroke-[var(--ill-line)]" />
			<path
				d="M19 18h11.5M26.5 18v3.5M30 18v2.5"
				className="stroke-[var(--ill-line)]"
			/>
			<circle cx="26" cy="10" r="5" className="stroke-brand" />
			<path d="M23.8 10.1 25.3 11.6 28.4 8.5" className="stroke-brand" />
		</StatSvg>
	);
}

/** Average days on lot: clean precision dial */
export function DaysOnLotIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<circle cx="18" cy="19" r="10.5" className="stroke-[var(--ill-line)]" />
			<path d="M15 6h6M18 6v2.5" className="stroke-[var(--ill-line)]" />
			<path d="M18 19V13.5M18 19l4.5 2.6" className="stroke-brand" />
			<circle cx="18" cy="19" r="1.3" className="fill-brand stroke-none" />
		</StatSvg>
	);
}

/** Listing views & inquiries: smooth engagement curve + peak dot */
export function EngagementIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<path d="M5.5 27.5h25" className="stroke-[var(--ill-line)]" />
			<path
				d="M7 23.5c3.5-2 5.2-6.5 8.5-6.5 3 0 4.5 3.5 7 2 2.4-1.4 4.2-6.5 6.8-9"
				className="stroke-brand"
			/>
			<circle cx="29.3" cy="10" r="2" className="fill-brand stroke-none" />
			<path
				d="M7 27.5v-4M14 27.5v-8M21 27.5v-6.5M28 27.5v-11"
				className="stroke-[var(--ill-line)] opacity-60"
			/>
		</StatSvg>
	);
}

/* ---------- Inventory Status Strip Illustrations ---------- */

/** Active inventory: stacked lot cards */
export function ActiveLotIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<rect
				x="6.5"
				y="11"
				width="23"
				height="17"
				rx="3"
				className="stroke-[var(--ill-line)]"
			/>
			<path d="M10.5 7.5h15" className="stroke-brand" />
			<path d="M11 19.5h14M11 23.5h8.5" className="stroke-[var(--ill-line)]" />
		</StatSvg>
	);
}

/** Available: clean vehicle badge + green check */
export function AvailableCarIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<circle cx="18" cy="18" r="10.5" className="stroke-[var(--ill-line)]" />
			<path d="M13 18.4 16.5 22 23.5 14.5" className="stroke-success" />
		</StatSvg>
	);
}

/** Coming soon: horizon / incoming lane arc */
export function ComingSoonIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<path d="M6.5 24.5h23" className="stroke-[var(--ill-line)]" />
			<path d="M10.5 24.5a7.5 7.5 0 0 1 15 0" className="stroke-info" />
			<path
				d="M18 9.5v3M10.8 12.5l2 2M25.2 12.5l-2 2"
				className="stroke-info"
			/>
		</StatSvg>
	);
}

/** Reserved / Pending: hold lock/tag outline */
export function ReservedHoldIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<rect
				x="9"
				y="16"
				width="18"
				height="12"
				rx="2.5"
				className="stroke-[var(--ill-line)]"
			/>
			<path d="M13 16v-3.5a5 5 0 0 1 10 0V16" className="stroke-warning" />
			<circle cx="18" cy="22" r="1.5" className="fill-warning stroke-none" />
		</StatSvg>
	);
}

/** Sold: receipt/deal stamp */
export function SoldTagIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<path
				d="M19.5 7.5H10a2.5 2.5 0 0 0-2.5 2.5v9.5l9.5 9.5a2 2 0 0 0 2.8 0l8.7-8.7a2 2 0 0 0 0-2.8l-9-10Z"
				className="stroke-[var(--ill-line)]"
			/>
			<circle cx="13" cy="13" r="1.5" className="stroke-[var(--ill-line)]" />
		</StatSvg>
	);
}

/** Featured on homepage: crisp spotlight star */
export function FeaturedStarIll({ className }: { className?: string }) {
	return (
		<StatSvg className={className}>
			<path
				d="M18 7.5 21.1 14l7.1 1-5.2 5 1.3 7-6.3-3.4-6.3 3.4 1.3-7-5.2-5 7.1-1L18 7.5Z"
				className="stroke-brand"
			/>
		</StatSvg>
	);
}
