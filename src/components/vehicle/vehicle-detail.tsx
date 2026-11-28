import { cn } from "cn";
import {
	Calculator,
	Calendar,
	Camera,
	Check,
	ChevronLeft,
	ChevronRight,
	Copy,
	FileText,
	Fuel,
	Gauge,
	MessageSquare,
	Phone,
	Route as RouteIcon,
	Settings2,
	Share2,
	Tag,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { estimateMonthly } from "#/lib/finance";
import { miles, money } from "#/lib/format";
import type { LeadType } from "#/lib/leads";
import { site } from "#/lib/site";
import { CATEGORY_META, type Vehicle } from "#/types/vehicle";
import { StatusBadge } from "./status-badge";
import { VehiclePhoto } from "./vehicle-photo";

/**
 * Vehicle detail building blocks shared by the full vehicle page (/vehicle/$slug)
 * and the inventory side panel, so both always show the same information.
 */

export function vehicleUrl(v: Pick<Vehicle, "slug">): string {
	if (typeof window === "undefined") return `/vehicle/${v.slug}`;
	return `${window.location.origin}/vehicle/${v.slug}`;
}

export async function shareVehicle(v: Vehicle) {
	const url = vehicleUrl(v);
	const data = {
		title: `${v.fullTitle} · ${money(v.price)}`,
		text: `Take a look at this ${v.fullTitle}`,
		url,
	};
	if (navigator.share) {
		await navigator.share(data).catch(() => {});
		return;
	}
	await navigator.clipboard?.writeText(url);
	toast.success("Link copied. Paste it anywhere to share this car.");
}

const PHOTO_NOTES = ["", "Detail shot (placeholder)", "Interior (placeholder)"];

export function VehicleGallery({
	vehicle: v,
	sizes = "(min-width: 1024px) 60vw, 100vw",
	className,
}: {
	vehicle: Vehicle;
	sizes?: string;
	className?: string;
}) {
	const photos = v.photos;
	const [i, setI] = useState(0);
	const step = (d: number) =>
		setI((x) => (x + d + photos.length) % photos.length);
	return (
		<div className={cn("grid gap-2.5", className)}>
			<div className="relative overflow-hidden rounded-[20px]">
				<VehiclePhoto
					photo={photos[i]}
					alt={`${v.fullTitle}, photo ${i + 1}`}
					priority
					sizes={sizes}
				>
					{i === 0 && (
						<StatusBadge
							vehicle={v}
							onPhoto
							className="absolute top-3.5 left-3.5 z-[2]"
						/>
					)}
				</VehiclePhoto>
				{photos.length > 1 && (
					<>
						<button
							type="button"
							onClick={() => step(-1)}
							aria-label="Previous photo"
							className="absolute top-1/2 left-3.5 z-[3] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-acc-d hover:text-acc-d-fg"
						>
							<ChevronLeft className="size-5" />
						</button>
						<button
							type="button"
							onClick={() => step(1)}
							aria-label="Next photo"
							className="absolute top-1/2 right-3.5 z-[3] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-acc-d hover:text-acc-d-fg"
						>
							<ChevronRight className="size-5" />
						</button>
						<span className="absolute right-3.5 bottom-3.5 z-[3] inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-[13px] font-semibold text-white tabular-nums backdrop-blur-md">
							<Camera className="size-3.5" /> {i + 1} / {photos.length}
						</span>
					</>
				)}
			</div>
			{photos.length > 1 && (
				<div className="no-scrollbar grid auto-cols-[88px] grid-flow-col gap-2 overflow-x-auto md:auto-cols-[112px]">
					{photos.map((p, idx) => (
						<button
							key={p}
							type="button"
							onClick={() => setI(idx)}
							aria-label={`Show photo ${idx + 1}`}
							aria-current={idx === i}
							className="overflow-hidden rounded-[10px] opacity-55 transition-opacity hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:ring-2 aria-[current=true]:ring-brand"
						>
							<VehiclePhoto photo={p} alt="" sizes="112px" />
						</button>
					))}
				</div>
			)}
			{PHOTO_NOTES[i] && (
				<p className="text-xs text-muted-foreground">
					{PHOTO_NOTES[i]}. Real listings show 25–40 photos of this vehicle.
				</p>
			)}
		</div>
	);
}

export function KeyFacts({
	vehicle: v,
	className,
}: {
	vehicle: Vehicle;
	className?: string;
}) {
	const facts = [
		{ Icon: Gauge, k: "Mileage", val: miles(v.mileage) },
		{ Icon: RouteIcon, k: "Drivetrain", val: v.drivetrain },
		{ Icon: Settings2, k: "Transmission", val: v.gearbox },
		{ Icon: Fuel, k: "Fuel", val: v.fuel },
	];
	return (
		<dl
			className={cn(
				"grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border bg-border",
				className,
			)}
		>
			{facts.map(({ Icon, k, val }) => (
				<div key={k} className="flex items-center gap-2.5 bg-card px-3.5 py-3">
					<Icon className="size-[18px] text-brand" aria-hidden />
					<div>
						<dt className="text-xs text-muted-foreground">{k}</dt>
						<dd className="text-[15px] font-semibold tabular-nums">{val}</dd>
					</div>
				</div>
			))}
		</dl>
	);
}

export function PriceBlock({
	vehicle: v,
	onEstimate,
}: {
	vehicle: Vehicle;
	onEstimate?: () => void;
}) {
	return (
		<div>
			<div className="flex flex-wrap items-end justify-between gap-3">
				<span className="text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
					{money(v.price)}
				</span>
				<button
					type="button"
					onClick={onEstimate}
					className="text-sm font-semibold text-brand underline decoration-brand/45 underline-offset-[3px] tabular-nums"
				>
					Est. {money(estimateMonthly(v.price))}/mo*
				</button>
			</div>
			<p className="mt-1.5 text-xs text-muted-foreground">
				Plus tax, title, licence and doc fee. *10% down, 72 mo at 7.49% APR, for
				illustration only.
			</p>
		</div>
	);
}

/** Primary actions (PRD VDP-20..26). */
export function LeadActions({
	vehicle: v,
	onLead,
}: {
	vehicle: Vehicle;
	onLead: (t: LeadType) => void;
}) {
	const smsBody = encodeURIComponent(
		`Hi, I'm interested in the ${v.fullTitle} (${v.stock}).`,
	);
	return (
		<div className="grid gap-2.5">
			<Button onClick={() => onLead("availability")}>
				<Check /> Check availability
			</Button>
			<div className="grid grid-cols-2 gap-2.5">
				<Button
					variant="outline"
					className="px-3"
					onClick={() => onLead("test_drive")}
				>
					<Calendar /> Test drive
				</Button>
				<Button
					variant="outline"
					className="px-3"
					onClick={() => onLead("offer")}
				>
					<Tag /> Make an offer
				</Button>
			</div>
			{/* PRD FIN-06: the secure application replaces this once the provider is live. */}
			<Button variant="secondary" onClick={() => onLead("finance")}>
				<Calculator />{" "}
				{site.features.financingApplication
					? "Apply for financing"
					: "Financing enquiry"}
			</Button>
			{site.tel && site.sms && (
				<div className="grid grid-cols-2 gap-2.5">
					<Button asChild size="sm" variant="outline">
						<a href={`tel:${site.tel}`}>
							<Phone className="size-4" /> Call
						</a>
					</Button>
					<Button asChild size="sm" variant="outline">
						<a href={`sms:${site.sms}?&body=${smsBody}`}>
							<MessageSquare className="size-4" /> Text
						</a>
					</Button>
				</div>
			)}
		</div>
	);
}

export function HistoryReportButton({ vehicle: v }: { vehicle: Vehicle }) {
	return (
		<button
			type="button"
			onClick={() =>
				toast.info(
					`Opens the vehicle history report for ${v.vin} once the CARFAX (or other provider) account is connected.`,
				)
			}
			className="flex w-full items-center gap-3.5 rounded-[14px] border bg-surface-inset px-4 py-3.5 text-left transition-colors hover:border-brand"
		>
			<span className="grid size-11 flex-none place-items-center rounded-[10px] bg-brand-soft text-brand">
				<FileText className="size-[22px]" />
			</span>
			<span>
				<b className="block text-[15px]">Vehicle history report</b>
				<span className="text-[13px] text-muted-foreground">
					Free report · provider connects in Phase 1b
				</span>
			</span>
			<ChevronRight className="ml-auto size-[18px] text-muted-foreground" />
		</button>
	);
}

export function ShareButton({
	vehicle: v,
	className,
}: {
	vehicle: Vehicle;
	className?: string;
}) {
	return (
		<button
			type="button"
			onClick={() => shareVehicle(v)}
			className={cn(
				"inline-flex items-center gap-2 text-[15px] font-semibold hover:text-brand",
				className,
			)}
		>
			<Share2 className="size-[18px]" /> Share this vehicle
		</button>
	);
}

/** Title block: status + category chips, title, trim and stock. */
export function VehicleHeading({
	vehicle: v,
	as: H = "h1",
}: {
	vehicle: Vehicle;
	as?: "h1" | "h2";
}) {
	return (
		<div>
			<div className="mb-3 flex flex-wrap gap-2">
				<StatusBadge vehicle={v} showAvailable />
				<span className="rounded-full bg-chip px-2.5 py-1 text-xs font-semibold">
					{CATEGORY_META[v.category].label}
				</span>
			</div>
			<H className="text-[clamp(28px,3vw,40px)] font-semibold leading-[1.05] tracking-[-0.035em]">
				{v.title}
			</H>
			<p className="mt-1.5 text-muted-foreground">
				{v.trim || v.body} · Stock {v.stock}
			</p>
		</div>
	);
}

export function VehicleOverview({ vehicle: v }: { vehicle: Vehicle }) {
	const classic = v.category === "classic";
	return (
		<div className="grid max-w-[68ch] gap-3.5 text-[17px] leading-relaxed text-text-2">
			<p>
				{v.fullTitle} in {v.exteriorColor.toLowerCase()} over{" "}
				{v.interiorColor.toLowerCase()}. {v.engine} with a{" "}
				{v.transmission.replace(/Automatic/, "automatic")} and {v.drivetrain}.{" "}
				{classic
					? "A properly sorted classic that's ready to be driven and enjoyed, not just looked at."
					: `Well kept, with ${miles(v.mileage)} on the clock and the options that matter.`}
			</p>
			<p>
				Every car we sell is inspected by our team, comes with a vehicle history
				report and a posted price. Come and see it in Everett, or ask us for a
				walkaround video.
			</p>
			<p className="text-xs text-muted-foreground">
				Placeholder description generated from the listing data. The owner edits
				this in the dashboard.
			</p>
		</div>
	);
}

export function VehicleSpecs({
	vehicle: v,
	columns = 2,
}: {
	vehicle: Vehicle;
	columns?: 1 | 2;
}) {
	const specs: [string, string][] = [
		["Year", String(v.year)],
		["Make", v.make],
		["Model", v.model],
		["Trim", v.trim || "n/a"],
		["Body style", v.body === "Pickup" ? "Pickup truck" : v.body],
		["Mileage", `${miles(v.mileage)} (actual)`],
		["Engine", v.engine],
		["Transmission", v.transmission],
		["Drivetrain", v.drivetrain],
		["Fuel type", v.fuel],
		["Economy", v.economy],
		["Exterior colour", v.exteriorColor],
		["Interior", v.interiorColor],
		["Title status", v.titleStatus],
		["Stock number", v.stock],
	];
	return (
		<dl
			className={cn(
				"grid border-t",
				columns === 2 && "md:grid-cols-2 md:gap-x-10",
			)}
		>
			{specs.map(([k, val]) => (
				<div
					key={k}
					className="flex justify-between gap-4 border-b py-3.5 text-[15px]"
				>
					<dt className="text-muted-foreground">{k}</dt>
					<dd className="text-right font-semibold">{val}</dd>
				</div>
			))}
			<div className="flex justify-between gap-4 border-b py-3.5 text-[15px]">
				<dt className="text-muted-foreground">VIN</dt>
				<dd>
					<button
						type="button"
						className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold hover:text-brand"
						onClick={() =>
							navigator.clipboard
								?.writeText(v.vin)
								.then(() => toast.success(`Copied ${v.vin}`))
						}
					>
						{v.vin} <Copy className="size-3.5" />
					</button>
				</dd>
			</div>
		</dl>
	);
}

export function VehicleFeatures({ vehicle: v }: { vehicle: Vehicle }) {
	return (
		<div className="grid gap-6 sm:grid-cols-3">
			{Object.entries(v.features).map(([group, items]) => (
				<div key={group}>
					<h3 className="mb-2.5 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
						{group}
					</h3>
					<ul>
						{items.map((f) => (
							<li
								key={f}
								className="flex items-center gap-2.5 py-1.5 text-[15px]"
							>
								<Check className="size-4 flex-none text-brand" /> {f}
							</li>
						))}
					</ul>
				</div>
			))}
		</div>
	);
}

export function VehicleDisclosures({ vehicle: v }: { vehicle: Vehicle }) {
	return (
		<div className="grid gap-2.5 rounded-2xl border bg-surface-inset p-5 text-sm leading-relaxed text-text-2 [&_b]:text-foreground">
			<p>
				<b>Title:</b> {v.titleStatus} Washington title. No branded-title history
				reported.
			</p>
			<p>
				<b>Warranty:</b> Sold as-is unless a written warranty is provided. The
				FTC Buyers Guide is available for this vehicle and forms part of the
				sales contract.
			</p>
			<p>
				<b>Price:</b> Excludes sales tax, title, licence and a documentary
				service fee of up to ${site.docFeeMax}. Payment estimates are not an
				offer of credit.
			</p>
			<p>
				<b>Data:</b> Specifications are partly from VIN decoding and are
				believed accurate; please verify before purchase.
			</p>
		</div>
	);
}
