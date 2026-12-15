import { cn } from "cn";
import {
	Calculator,
	Calendar,
	Camera,
	Check,
	ChevronLeft,
	ChevronRight,
	Cog,
	Copy,
	Expand,
	ExternalLink,
	FileText,
	Fuel,
	Gauge,
	Mail,
	MessageSquare,
	Palette,
	Phone,
	Play,
	Route as RouteIcon,
	Settings2,
	Share2,
	ShieldAlert,
	Tag,
	Video,
	X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Disclosure } from "#/components/legal/disclosure";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { smsHref, trackContact, vehicleSmsMessage } from "#/lib/contact-links";
import { useDealer } from "#/lib/dealer";
import { ESTIMATE_ASSUMPTIONS, estimateMonthly } from "#/lib/finance";
import { miles, money } from "#/lib/format";
import { resolveVehicleHistoryReport } from "#/lib/history-report";
import { photoUrl } from "#/lib/images";
import type { LeadType } from "#/lib/leads";
import { site } from "#/lib/site";
import {
	activePromo,
	CATEGORY_META,
	TITLE_STATUS_LABELS,
	type Vehicle,
	type VehicleGalleryPhoto,
	type VehicleVideoItem,
	WARRANTY_LABELS,
} from "#/types/vehicle";
import { StatusBadge } from "./status-badge";
import { VehiclePhoto } from "./vehicle-photo";

/**
 * Vehicle detail building blocks shared by the full vehicle page (/vehicle/$slug)
 * and the inventory side panel, so both always show the same information.
 */

export function vehicleUrl(v: Pick<Vehicle, "slug">): string {
	if (typeof window === "undefined") return `${site.url}/vehicle/${v.slug}`;
	return `${window.location.origin}/vehicle/${v.slug}`;
}

export function resolveGalleryPhotos(v: Vehicle): VehicleGalleryPhoto[] {
	if (v.gallery && v.gallery.length > 0) {
		return v.gallery;
	}
	const out: VehicleGalleryPhoto[] = [];
	if (v.coverImageUrl) {
		out.push({ id: "cover", url: v.coverImageUrl });
	}
	for (const key of v.photos) {
		out.push({ id: key, photoKey: key });
	}
	return out;
}

export function primaryVehicleImageUrl(v: Vehicle): string | undefined {
	if (v.coverImageUrl) return v.coverImageUrl;
	const first = v.gallery?.[0];
	if (first?.url) return first.url;
	if (first?.photoKey) return photoUrl(first.photoKey, 1200);
	if (v.photos[0]) return photoUrl(v.photos[0], 1200);
	return undefined;
}

export async function shareVehicle(v: Vehicle) {
	const url = vehicleUrl(v);
	const priceText = v.callForPrice ? "Call for Price" : money(v.price);
	const data = {
		title: `${v.fullTitle} · ${priceText}`,
		text: `Check out this ${v.fullTitle} (${miles(v.mileage)}) at ${site.name}`,
		url,
	};
	if (typeof navigator !== "undefined" && navigator.share) {
		await navigator.share(data).catch(() => {});
		return;
	}
	await navigator.clipboard?.writeText(url);
	toast.success("Listing link copied. Paste it anywhere to share this car.");
}

export function VehicleGallery({
	vehicle: v,
	sizes = "(min-width: 1024px) 60vw, 100vw",
	className,
}: {
	vehicle: Vehicle;
	sizes?: string;
	className?: string;
}) {
	const photos = useMemo(() => resolveGalleryPhotos(v), [v]);
	const [i, setI] = useState(0);
	const [lightboxOpen, setLightboxOpen] = useState(false);

	// Reset active slide when switching vehicles in the side panel
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when vehicle changes
	useEffect(() => {
		setI(0);
		setLightboxOpen(false);
	}, [v.id]);

	const safeIdx = photos.length > 0 ? Math.min(i, photos.length - 1) : 0;
	const current = photos[safeIdx];
	const step = (d: number) => {
		if (photos.length <= 1) return;
		setI((x) => (x + d + photos.length) % photos.length);
	};

	useEffect(() => {
		if (!lightboxOpen || photos.length <= 1) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "ArrowLeft")
				setI((x) => (x - 1 + photos.length) % photos.length);
			if (e.key === "ArrowRight") setI((x) => (x + 1) % photos.length);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [lightboxOpen, photos.length]);

	return (
		<div className={cn("grid gap-2.5", className)}>
			<div className="group relative overflow-hidden rounded-xl">
				<VehiclePhoto
					photo={current?.photoKey}
					src={current?.url}
					alt={`${v.fullTitle}, photo ${safeIdx + 1}`}
					priority
					sizes={sizes}
				>
					{safeIdx === 0 && (
						<StatusBadge
							vehicle={v}
							onPhoto
							className="absolute top-3.5 left-3.5 z-[2]"
						/>
					)}
				</VehiclePhoto>

				{photos.length > 0 && (
					<button
						type="button"
						onClick={() => setLightboxOpen(true)}
						aria-label="Open large photo viewer"
						className="absolute top-3.5 right-3.5 z-[3] inline-flex items-center gap-1.5 rounded-md bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-acc-d hover:text-acc-d-fg"
					>
						<Expand className="size-3.5" />
						<span className="hidden sm:inline">Enlarge</span>
					</button>
				)}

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
						<span className="absolute right-3.5 bottom-3.5 z-[3] inline-flex items-center gap-1.5 rounded-md bg-black/70 px-3 py-1.5 text-[13px] font-semibold text-white tabular-nums backdrop-blur-md">
							<Camera className="size-3.5" /> {safeIdx + 1} / {photos.length}
						</span>
					</>
				)}
			</div>

			{photos.length > 1 && (
				<div className="no-scrollbar grid auto-cols-[88px] grid-flow-col gap-2 overflow-x-auto pb-1 md:auto-cols-[112px]">
					{photos.map((p, idx) => (
						<button
							key={p.id}
							type="button"
							onClick={() => setI(idx)}
							aria-label={`Show photo ${idx + 1}`}
							aria-current={idx === safeIdx}
							className="overflow-hidden rounded-md opacity-55 transition-opacity hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:ring-2 aria-[current=true]:ring-brand"
						>
							<VehiclePhoto
								photo={p.photoKey}
								src={p.url}
								alt=""
								sizes="112px"
							/>
						</button>
					))}
				</div>
			)}

			{/* Fullscreen Large Photo Lightbox */}
			<Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
				<DialogContent
					showCloseButton={false}
					className="max-w-[95vw] gap-3 border-white/15 bg-black/95 p-3 text-white sm:max-w-[1100px] sm:p-5"
				>
					<div className="flex items-center justify-between gap-3">
						<div className="min-w-0">
							<DialogTitle className="truncate text-base font-semibold text-white">
								{v.fullTitle}
							</DialogTitle>
							<DialogDescription className="text-xs text-white/70 tabular-nums">
								Photo {safeIdx + 1} of {photos.length} · Stock {v.stock}
							</DialogDescription>
						</div>
						<button
							type="button"
							onClick={() => setLightboxOpen(false)}
							aria-label="Close photo gallery"
							className="grid size-9 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
						>
							<X className="size-5" />
						</button>
					</div>

					<div className="relative overflow-hidden rounded-xl bg-black">
						<VehiclePhoto
							photo={current?.photoKey}
							src={current?.url}
							alt={`${v.fullTitle}, photo ${safeIdx + 1}`}
							priority
							sizes="95vw"
							className="max-h-[72vh]"
						/>
						{photos.length > 1 && (
							<>
								<button
									type="button"
									onClick={() => step(-1)}
									aria-label="Previous photo"
									className="absolute top-1/2 left-3 z-[3] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white backdrop-blur-md transition-colors hover:bg-acc-d hover:text-acc-d-fg"
								>
									<ChevronLeft className="size-5" />
								</button>
								<button
									type="button"
									onClick={() => step(1)}
									aria-label="Next photo"
									className="absolute top-1/2 right-3 z-[3] grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/70 text-white backdrop-blur-md transition-colors hover:bg-acc-d hover:text-acc-d-fg"
								>
									<ChevronRight className="size-5" />
								</button>
							</>
						)}
					</div>

					{photos.length > 1 && (
						<div className="no-scrollbar grid auto-cols-[84px] grid-flow-col gap-2 overflow-x-auto pb-1">
							{photos.map((p, idx) => (
								<button
									key={p.id}
									type="button"
									onClick={() => setI(idx)}
									aria-label={`View photo ${idx + 1}`}
									aria-current={idx === safeIdx}
									className="overflow-hidden rounded-lg opacity-50 transition-opacity hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:ring-2 aria-[current=true]:ring-acc-d"
								>
									<VehiclePhoto
										photo={p.photoKey}
										src={p.url}
										alt=""
										sizes="96px"
									/>
								</button>
							))}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</div>
	);
}

function parseExternalVideoEmbed(rawUrl: string): string | null {
	try {
		const parsed = new URL(rawUrl);
		const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
		if (host === "youtu.be") {
			const id = parsed.pathname.slice(1).split("/")[0];
			return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
		}
		if (host === "youtube.com" || host === "m.youtube.com") {
			const vParam = parsed.searchParams.get("v");
			if (vParam) return `https://www.youtube-nocookie.com/embed/${vParam}`;
			const match = parsed.pathname.match(/^\/(embed|shorts)\/([^/?#]+)/);
			if (match?.[2]) {
				return `https://www.youtube-nocookie.com/embed/${match[2]}`;
			}
		}
		if (host === "vimeo.com" || host === "player.vimeo.com") {
			const match = parsed.pathname.match(/\/(\d+)/);
			if (match?.[1]) {
				return `https://player.vimeo.com/video/${match[1]}`;
			}
		}
	} catch {
		return null;
	}
	return null;
}

export function VehicleWalkaround({
	vehicle: v,
	onRequestVideo,
}: {
	vehicle: Vehicle;
	onRequestVideo?: () => void;
}) {
	const videos: VehicleVideoItem[] = v.videos ?? [];
	const [activeIdx, setActiveIdx] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when vehicle changes
	useEffect(() => {
		setActiveIdx(0);
	}, [v.id]);

	if (videos.length === 0) {
		return (
			<div className="flex flex-col items-start justify-between gap-4 rounded-2xl border bg-surface-inset p-5 sm:flex-row sm:items-center">
				<div className="flex items-start gap-3.5">
					<span className="grid size-11 flex-none place-items-center rounded-md bg-brand-soft text-brand">
						<Video className="size-5" aria-hidden />
					</span>
					<div>
						<p className="text-[15px] font-semibold text-foreground">
							Request a personalized walkaround video
						</p>
						<p className="mt-0.5 text-sm text-muted-foreground">
							Want a closer look at the exterior, cabin, or cold start? Our team
							will film and text you a custom walkaround of this {v.title}.
						</p>
					</div>
				</div>
				{onRequestVideo && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={onRequestVideo}
						className="shrink-0"
					>
						<Play className="size-3.5" /> Request video
					</Button>
				)}
			</div>
		);
	}

	const current = videos[Math.min(activeIdx, videos.length - 1)];
	const embedUrl = current.externalUrl
		? parseExternalVideoEmbed(current.externalUrl)
		: null;

	return (
		<div className="grid gap-3">
			<div className="overflow-hidden rounded-xl border bg-black">
				{current.url ? (
					// biome-ignore lint/a11y/useMediaCaption: Dealer-uploaded vehicle walkaround video without separate caption track
					<video
						key={current.id}
						src={current.url}
						controls
						playsInline
						preload="metadata"
						className="aspect-video w-full bg-black object-contain"
					/>
				) : embedUrl ? (
					<iframe
						key={current.id}
						src={embedUrl}
						title={current.name || `${v.fullTitle} walkaround video`}
						className="aspect-video w-full border-0"
						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
						allowFullScreen
					/>
				) : current.externalUrl ? (
					<div className="flex items-center justify-between gap-4 bg-surface-inset p-5">
						<div className="flex items-center gap-3">
							<span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
								<Play className="size-5" />
							</span>
							<div>
								<p className="text-sm font-semibold text-foreground">
									{current.name || "Vehicle walkaround video"}
								</p>
								<p className="text-xs text-muted-foreground">
									Opens external walkaround video in a new tab
								</p>
							</div>
						</div>
						<Button asChild variant="outline" size="sm">
							<a
								href={current.externalUrl}
								target="_blank"
								rel="noopener noreferrer"
							>
								Watch video <ExternalLink className="size-3.5" />
							</a>
						</Button>
					</div>
				) : null}
			</div>

			{videos.length > 1 && (
				<div className="flex flex-wrap gap-2">
					{videos.map((vid, idx) => (
						<button
							key={vid.id}
							type="button"
							onClick={() => setActiveIdx(idx)}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
								idx === activeIdx
									? "border-brand bg-brand-soft text-brand"
									: "border-border text-text-2 hover:border-border-strong",
							)}
						>
							<Play className="size-3" />
							{vid.name || `Walkaround ${idx + 1}`}
						</button>
					))}
				</div>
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
		{ Icon: Cog, k: "Engine", val: v.engine || "See specs" },
		{ Icon: Palette, k: "Exterior", val: v.exteriorColor },
	];
	return (
		<dl
			className={cn(
				"grid w-full min-w-0 grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border",
				className,
			)}
		>
			{facts.map(({ Icon, k, val }) => (
				<div
					key={k}
					className="flex min-w-0 items-center gap-2.5 bg-card px-3 py-3"
				>
					<Icon className="size-[18px] shrink-0 text-brand" aria-hidden />
					<div className="min-w-0">
						<dt className="text-xs text-muted-foreground">{k}</dt>
						<dd className="truncate text-[14px] font-semibold tabular-nums">
							{val}
						</dd>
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
	const hasDrop =
		!v.callForPrice &&
		typeof v.previousPrice === "number" &&
		v.previousPrice > v.price;
	const showEstimate =
		!v.callForPrice && v.showPaymentEstimate !== false && v.price > 0;
	const promo = activePromo(v);

	return (
		<div className="w-full min-w-0">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<span className="text-[36px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[40px]">
						{v.callForPrice ? "Call for Price" : money(v.price)}
					</span>
					{hasDrop && v.previousPrice && (
						<div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums">
							<span className="text-muted-foreground line-through">
								Was {money(v.previousPrice)}
							</span>
							<span className="rounded-sm bg-success/15 px-2 py-0.5 font-semibold text-success">
								Save {money(v.previousPrice - v.price)}
							</span>
						</div>
					)}
				</div>
				{showEstimate && (
					<button
						type="button"
						onClick={onEstimate}
						className="text-sm font-semibold text-brand underline decoration-brand/45 underline-offset-[3px] tabular-nums"
					>
						Est. {money(estimateMonthly(v.price))}/mo*
					</button>
				)}
			</div>
			{promo && (
				<div className="mt-3 rounded-md border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-sm">
					<p className="font-semibold text-foreground">
						{promo.label}
						<span className="ml-2 font-normal text-muted-foreground">
							Offer ends{" "}
							{promo.expiresAt.toLocaleDateString("en-US", {
								month: "short",
								day: "numeric",
								year: "numeric",
								timeZone: "America/Los_Angeles",
							})}
						</span>
					</p>
					{promo.conditions && (
						<p className="mt-1 text-xs leading-relaxed text-text-2">
							{promo.conditions}
						</p>
					)}
				</div>
			)}
			<p className="mt-2 text-xs leading-relaxed text-muted-foreground">
				{v.callForPrice
					? "Contact Auto Royal for current pricing, availability and financing options."
					: "Plus applicable sales tax, title, registration and licensing fees, and a negotiable documentary service fee of up to $200 (not required by the State of Washington)."}
			</p>
			{showEstimate && (
				<p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
					{ESTIMATE_ASSUMPTIONS}
				</p>
			)}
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
	const dealer = useDealer();
	const smsBody = vehicleSmsMessage(v, vehicleUrl(v));
	return (
		<div className="grid w-full min-w-0 gap-2.5">
			<Button onClick={() => onLead("availability")} className="w-full">
				<Check className="shrink-0" /> Check availability
			</Button>
			<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				<Button
					variant="outline"
					className="w-full min-w-0 whitespace-normal px-3 text-center text-sm leading-tight"
					onClick={() => onLead("test_drive")}
				>
					<Calendar className="size-4 shrink-0" />
					<span>Schedule test drive</span>
				</Button>
				<Button
					variant="outline"
					className="w-full min-w-0 whitespace-normal px-3 text-center text-sm leading-tight"
					onClick={() => onLead("offer")}
				>
					<Tag className="size-4 shrink-0" />
					<span>Make an offer</span>
				</Button>
			</div>
			{site.features.financingApplication && (
				<Button
					variant="secondary"
					className="w-full"
					onClick={() => onLead("finance")}
				>
					<Calculator className="shrink-0" /> Apply for financing
				</Button>
			)}
			{dealer.tel && dealer.sms && (
				<div className="grid grid-cols-2 gap-2.5">
					<Button
						asChild
						size="sm"
						variant="outline"
						className="w-full min-w-0"
					>
						<a
							href={`tel:${dealer.tel}`}
							onClick={() => trackContact("call", v.stock)}
						>
							<Phone className="size-4 shrink-0" /> Call
						</a>
					</Button>
					<Button
						asChild
						size="sm"
						variant="outline"
						className="w-full min-w-0"
					>
						<a
							href={smsHref(smsBody, dealer.sms)}
							onClick={() => trackContact("text", v.stock)}
						>
							<MessageSquare className="size-4 shrink-0" /> Text
						</a>
					</Button>
				</div>
			)}
		</div>
	);
}

export function HistoryReportButton({
	vehicle: v,
	onRequestFullReport,
}: {
	vehicle: Vehicle;
	onRequestFullReport?: () => void;
}) {
	const report =
		v.historyReport ??
		resolveVehicleHistoryReport({ vin: v.vin, stock: v.stock });

	return (
		<div className="flex w-full min-w-0 flex-col gap-1.5">
			<a
				href={report.url}
				target="_blank"
				rel="noopener noreferrer"
				className={cn(
					"flex w-full min-w-0 items-center gap-3 rounded-lg border bg-surface-inset px-3.5 py-3 text-left transition-colors hover:border-brand",
					report.isAuthorizedDealerReport && "border-brand/35",
				)}
			>
				<span className="grid size-10 flex-none place-items-center rounded-md bg-brand-soft text-brand">
					<FileText className="size-5" />
				</span>
				<span className="min-w-0 flex-1">
					<span className="flex flex-wrap items-center gap-1.5">
						<b className="text-[15px]">{report.title}</b>
						{report.isAuthorizedDealerReport && (
							<span className="rounded-sm bg-brand-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand">
								Authorized
							</span>
						)}
					</span>
					<span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
						{report.subtitle}
					</span>
				</span>
				<ExternalLink className="ml-auto size-4 flex-none text-muted-foreground" />
			</a>
			{!report.isAuthorizedDealerReport && onRequestFullReport && (
				<button
					type="button"
					onClick={onRequestFullReport}
					className="self-start px-1 text-left text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-brand"
				>
					Request complimentary CARFAX / AutoCheck report from Auto Royal
				</button>
			)}
		</div>
	);
}

export function ShareButton({
	vehicle: v,
	className,
	variant = "link",
}: {
	vehicle: Vehicle;
	className?: string;
	variant?: "link" | "icon" | "outline";
}) {
	const [copied, setCopied] = useState(false);
	const url = vehicleUrl(v);
	const priceText = v.callForPrice ? "Call for Price" : money(v.price);
	const shareTitle = `${v.fullTitle} · ${priceText} at ${site.name}`;
	const encodedUrl = encodeURIComponent(url);
	const encodedText = encodeURIComponent(shareTitle);

	const copyLink = async () => {
		try {
			await navigator.clipboard.writeText(url);
			setCopied(true);
			toast.success("Unique vehicle link copied to clipboard");
			setTimeout(() => setCopied(false), 2000);
		} catch {
			toast.info(url);
		}
	};

	const canNativeShare =
		typeof navigator !== "undefined" && typeof navigator.share === "function";

	return (
		<Popover>
			<PopoverTrigger asChild>
				{variant === "icon" ? (
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className={className}
						aria-label="Share this vehicle"
					>
						<Share2 className="size-5" />
					</Button>
				) : variant === "outline" ? (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className={className}
					>
						<Share2 className="size-4" /> Share listing
					</Button>
				) : (
					<button
						type="button"
						className={cn(
							"inline-flex cursor-pointer items-center gap-2 text-[15px] font-semibold transition-colors hover:text-brand",
							className,
						)}
					>
						<Share2 className="size-[18px]" /> Share vehicle listing
					</button>
				)}
			</PopoverTrigger>
			<PopoverContent align="end" className="w-80 p-4">
				<div className="space-y-3">
					<div>
						<p className="text-sm font-semibold text-foreground">
							Share this vehicle
						</p>
						<p className="mt-0.5 text-xs text-muted-foreground">
							Direct link to the {v.fullTitle} ({v.stock})
						</p>
					</div>

					<div className="flex items-center gap-1.5 rounded-lg border bg-surface-inset p-1.5">
						<input
							type="text"
							readOnly
							value={url}
							aria-label="Unique vehicle listing URL"
							onFocus={(e) => e.currentTarget.select()}
							className="min-w-0 flex-1 bg-transparent px-1.5 font-mono text-xs text-foreground outline-none"
						/>
						<Button
							type="button"
							size="sm"
							variant="secondary"
							onClick={copyLink}
							className="h-8 shrink-0 px-2.5 text-xs"
						>
							{copied ? (
								<>
									<Check className="size-3.5 text-success" /> Copied
								</>
							) : (
								<>
									<Copy className="size-3.5" /> Copy
								</>
							)}
						</Button>
					</div>

					<div className="grid grid-cols-2 gap-1.5">
						<Button
							asChild
							variant="outline"
							size="sm"
							className="h-9 justify-start text-xs"
						>
							<a
								href={`https://wa.me/?text=${encodeURIComponent(`${shareTitle} ${url}`)}`}
								target="_blank"
								rel="noopener noreferrer"
							>
								<MessageSquare className="size-3.5" /> WhatsApp
							</a>
						</Button>
						<Button
							asChild
							variant="outline"
							size="sm"
							className="h-9 justify-start text-xs"
						>
							<a
								href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
								target="_blank"
								rel="noopener noreferrer"
							>
								<ExternalLink className="size-3.5" /> Facebook
							</a>
						</Button>
						<Button
							asChild
							variant="outline"
							size="sm"
							className="h-9 justify-start text-xs"
						>
							<a
								href={`https://x.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`}
								target="_blank"
								rel="noopener noreferrer"
							>
								<ExternalLink className="size-3.5" /> Share on X
							</a>
						</Button>
						<Button
							asChild
							variant="outline"
							size="sm"
							className="h-9 justify-start text-xs"
						>
							<a
								href={`mailto:?subject=${encodedText}&body=${encodeURIComponent(`Take a look at this vehicle at ${site.name}:\n\n${v.fullTitle} (${priceText})\n${url}`)}`}
							>
								<Mail className="size-3.5" /> Email
							</a>
						</Button>
					</div>

					{canNativeShare && (
						<Button
							type="button"
							variant="secondary"
							size="sm"
							onClick={() => shareVehicle(v)}
							className="h-9 w-full text-xs"
						>
							<Share2 className="size-3.5" /> More sharing options…
						</Button>
					)}
				</div>
			</PopoverContent>
		</Popover>
	);
}

/** Title block: status + category chips, year/make/model, trim, stock & copyable VIN. */
export function VehicleHeading({
	vehicle: v,
	as: H = "h1",
}: {
	vehicle: Vehicle;
	as?: "h1" | "h2";
}) {
	return (
		<div className="w-full min-w-0">
			<div className="mb-3 flex flex-wrap gap-2">
				<StatusBadge vehicle={v} showAvailable />
				<span className="rounded-sm bg-chip px-2.5 py-1 text-xs font-semibold">
					{CATEGORY_META[v.category].label}
				</span>
			</div>
			<H className="text-[clamp(26px,2.8vw,38px)] font-semibold leading-[1.06] tracking-[-0.035em]">
				{v.year} {v.make} {v.model}
			</H>
			<div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
				<span>{v.trim || v.body}</span>
				<span>·</span>
				<span className="tabular-nums">Stock {v.stock}</span>
				{v.vin && (
					<>
						<span>·</span>
						<button
							type="button"
							onClick={() =>
								navigator.clipboard
									?.writeText(v.vin)
									.then(() => toast.success(`Copied VIN ${v.vin}`))
							}
							className="inline-flex cursor-pointer items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-brand"
							title="Click to copy VIN"
						>
							VIN {v.vin} <Copy className="size-3" />
						</button>
					</>
				)}
			</div>
		</div>
	);
}

export function VehicleOverview({ vehicle: v }: { vehicle: Vehicle }) {
	const paragraphs = useMemo(() => {
		const raw = v.description?.trim();
		if (raw) {
			return raw
				.split(/\n{2,}/)
				.map((p) => p.trim())
				.filter(Boolean);
		}
		const classic = v.category === "classic";
		return [
			`${v.fullTitle} in ${v.exteriorColor} over ${v.interiorColor}. Powered by a ${v.engine} paired with ${v.transmission} and ${v.drivetrain}. ${
				classic
					? "A properly sorted classic that's ready to be driven and enjoyed."
					: `Well maintained with ${miles(v.mileage)} and inspected by our team in Everett, WA.`
			}`,
			"Every vehicle we offer comes with transparent pricing, a vehicle history check, and available walkaround videos on request.",
		];
	}, [v]);

	return (
		<div className="grid max-w-[68ch] gap-4">
			{v.highlights.length > 0 && (
				<ul className="flex flex-wrap gap-2">
					{v.highlights.map((h) => (
						<li
							key={h}
							className="inline-flex items-center gap-1.5 rounded-md border bg-surface-inset px-3 py-1 text-xs font-medium text-foreground"
						>
							<Check className="size-3.5 text-brand" aria-hidden />
							{h}
						</li>
					))}
				</ul>
			)}
			<div className="grid gap-3.5 text-[16px] leading-relaxed text-text-2 sm:text-[17px]">
				{paragraphs.map((p) => (
					<p key={p}>{p}</p>
				))}
			</div>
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
		["Trim", v.trim || "Standard"],
		["Body style", v.body === "Pickup" ? "Pickup truck" : v.body],
		["Mileage", `${miles(v.mileage)} (actual)`],
		["Engine", v.engine || "—"],
		["Transmission", v.transmission || v.gearbox],
		["Drivetrain", v.drivetrain],
		["Fuel type", v.fuel],
		["Fuel economy", v.economy || "—"],
		["Exterior color", v.exteriorColor],
		["Interior color", v.interiorColor],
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
					className="flex min-w-0 items-baseline justify-between gap-4 border-b py-3.5 text-[15px]"
				>
					<dt className="shrink-0 text-muted-foreground">{k}</dt>
					<dd className="min-w-0 break-words text-right font-semibold">
						{val}
					</dd>
				</div>
			))}
			<div className="flex min-w-0 items-baseline justify-between gap-4 border-b py-3.5 text-[15px]">
				<dt className="shrink-0 text-muted-foreground">VIN</dt>
				<dd className="min-w-0 text-right">
					{v.vin ? (
						<button
							type="button"
							className="inline-flex max-w-full cursor-pointer items-center gap-1.5 break-all font-mono text-sm font-semibold hover:text-brand"
							onClick={() =>
								navigator.clipboard
									?.writeText(v.vin)
									.then(() => toast.success(`Copied ${v.vin}`))
							}
						>
							{v.vin} <Copy className="size-3.5" />
						</button>
					) : (
						<span className="font-semibold text-muted-foreground">
							Available on request
						</span>
					)}
				</dd>
			</div>
		</dl>
	);
}

export function VehicleFeatures({ vehicle: v }: { vehicle: Vehicle }) {
	const groups = Object.entries(v.features ?? {}).filter(
		([, items]) => Array.isArray(items) && items.length > 0,
	);
	if (groups.length === 0) {
		return (
			<p className="text-sm text-muted-foreground">
				Full equipment list is being finalized. Contact us for the complete
				window sticker and option sheet for Stock {v.stock}.
			</p>
		);
	}
	return (
		<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
			{groups.map(([group, items]) => (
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
	const dealer = useDealer();
	const isCleanTitle = v.titleStatus === "Clean";
	const extraDisclosures = (v.disclosures ?? []).filter(Boolean);
	const customNote = v.customDisclosure?.trim();
	const warranty = v.warrantyType ?? "as_is";
	const warrantyDetails = v.warrantyDetails?.trim();

	return (
		<div className="grid gap-3 rounded-2xl border bg-surface-inset p-5 text-sm leading-relaxed text-text-2 [&_b]:text-foreground">
			{(!isCleanTitle || extraDisclosures.length > 0 || customNote) && (
				<div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-foreground">
					<div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-warning">
						<ShieldAlert className="size-4 shrink-0" />
						Vehicle-Specific Disclosures
					</div>
					{extraDisclosures.length > 0 && (
						<div className="mt-2 flex flex-wrap gap-1.5">
							{extraDisclosures.map((tag) => (
								<span
									key={tag}
									className="rounded-md border border-warning/30 bg-background/70 px-2 py-0.5 text-xs font-medium text-foreground"
								>
									{tag}
								</span>
							))}
						</div>
					)}
					{customNote && (
						<p className="mt-2 text-sm leading-relaxed text-foreground/90">
							{customNote}
						</p>
					)}
				</div>
			)}

			<p>
				<b>Title status:</b>{" "}
				{isCleanTitle
					? "Clean (per title documents)."
					: `${TITLE_STATUS_LABELS[v.titleStatus] ?? v.titleStatus} title. Please review the title and inspection documents before purchase.`}
			</p>
			<p>
				<b>Warranty:</b> {WARRANTY_LABELS[warranty]}
				{warrantyDetails ? ` (${warrantyDetails})` : ""}. Coverage, if any, is
				identified in the FTC Buyers Guide posted on this vehicle and in the
				written purchase documents.{" "}
				{v.buyersGuideUrl ? (
					<a
						href={v.buyersGuideUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="font-semibold text-brand underline underline-offset-2"
					>
						View the Buyers Guide
					</a>
				) : (
					"Ask us for a copy of the Buyers Guide."
				)}
			</p>
			<Disclosure
				kind="pricing"
				label="Price:"
				className="text-sm text-text-2"
			/>
			<Disclosure
				kind="vehicleInfo"
				label="Vehicle information:"
				className="text-sm text-text-2"
			/>
			<p>
				<b>Dealer:</b> {dealer.name}, Washington Dealer License #
				{dealer.dealerLicence}.
			</p>
		</div>
	);
}
