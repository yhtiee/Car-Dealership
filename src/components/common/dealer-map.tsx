import { cn } from "cn";
import { ExternalLink, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
	FALLBACK_LOCATION,
	locationFullAddress,
	locationStreetLine,
} from "#/lib/locations";
import {
	googleMapsPlaceUrl,
	type MapTarget,
	mapEmbedUrl,
	mapsEmbedKey,
} from "#/lib/maps";
import { site } from "#/lib/site";

/**
 * Dealership map (PRD HM-10, CT-02). First paint is a light SVG preview; the Google
 * iframe loads only once the map is about to scroll into view (PF-05), or on click
 * where IntersectionObserver isn't available. Uses the official Embed API when
 * VITE_GOOGLE_MAPS_EMBED_KEY is set, otherwise Google's keyless embed.
 */
export function DealerMap({
	className,
	location = FALLBACK_LOCATION,
}: {
	className?: string;
	location?: MapTarget & { name?: string };
}) {
	const address = locationFullAddress(location);
	const titleName = location.name || site.name;
	const ref = useRef<HTMLDivElement>(null);
	const [live, setLive] = useState(false);
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		const el = ref.current;
		if (!el || live || typeof IntersectionObserver === "undefined") return;
		const io = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					setLive(true);
					io.disconnect();
				}
			},
			{ rootMargin: "200px" },
		);
		io.observe(el);
		return () => io.disconnect();
	}, [live]);

	return (
		<div
			ref={ref}
			className={cn(
				"relative overflow-hidden rounded-2xl border bg-[#121212] light:bg-[#ececec]",
				className,
			)}
		>
			<MapPreview
				label={`Map preview: ${locationStreetLine(location)}, ${location.city}`}
			/>
			{!loaded && (
				<div className="absolute bottom-4 left-4 flex flex-wrap gap-2">
					{!live && (
						<button
							type="button"
							onClick={() => setLive(true)}
							className="inline-flex min-h-11 items-center gap-2 rounded-full bg-invert px-4 text-sm font-semibold text-invert-foreground"
						>
							<MapPin className="size-4" /> Load interactive map
						</button>
					)}
					<a
						href={googleMapsPlaceUrl(location)}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background/90 px-4 text-sm font-semibold backdrop-blur"
					>
						<ExternalLink className="size-4" /> Open in Google Maps
					</a>
				</div>
			)}
			{live && (
				<iframe
					title={`Map of ${titleName}, ${address}`}
					loading="lazy"
					referrerPolicy="no-referrer-when-downgrade"
					allowFullScreen
					src={mapEmbedUrl(mapsEmbedKey(), 15, location)}
					onLoad={() => setLoaded(true)}
					className={cn(
						"absolute inset-0 size-full border-0 transition-opacity duration-500 motion-reduce:transition-none",
						loaded ? "opacity-100" : "opacity-0",
					)}
				/>
			)}
		</div>
	);
}

/** Branded stand-in drawn before the real map loads (no network, no layout shift). */
function MapPreview({ label }: { label: string }) {
	return (
		<svg
			viewBox="0 0 800 800"
			preserveAspectRatio="xMidYMid slice"
			className="absolute inset-0 size-full"
			role="img"
			aria-label={label}
		>
			<g
				transform="rotate(-9 400 400)"
				className="stroke-[#1d1d1d] light:stroke-[#e2e2e2]"
				strokeWidth={1.2}
				fill="none"
			>
				{Array.from({ length: 35 }, (_, i) => -400 + i * 46).map((p) => (
					<g key={p}>
						<path d={`M${p} -200V1000`} />
						<path d={`M-200 ${p}H1000`} />
					</g>
				))}
			</g>
			<path
				className="fill-[#050505] light:fill-[#d6d6d6]"
				d="M0 0h150c-30 70 20 140-20 220s30 150-10 230 20 170-30 350H0Z"
			/>
			<path
				className="fill-[#050505] light:fill-[#d6d6d6]"
				d="M800 0h-70c-40 90 30 160-10 260s40 200 0 300 40 150 80 240Z"
			/>
			<g
				className="stroke-[#2e2e2e] light:stroke-white"
				strokeWidth={7}
				fill="none"
				strokeLinecap="round"
			>
				<path d="M330 -20C350 200 380 420 420 820" />
				<path d="M120 470C320 430 520 400 780 360" />
				<path d="M640 -20C600 200 690 480 600 820" />
			</g>
			<g transform="translate(392 440)">
				<circle r="40" className="fill-brand opacity-25" />
				<circle
					r="11"
					className="fill-brand stroke-[#121212] light:stroke-[#ececec]"
					strokeWidth={3}
				/>
			</g>
		</svg>
	);
}
