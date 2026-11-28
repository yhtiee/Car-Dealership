import { cn } from "cn";
import { MapPin } from "lucide-react";
import { useState } from "react";
import { site } from "#/lib/site";

/**
 * Static map until the visitor asks for the interactive one (keeps Google Maps
 * off the critical path, PRD PF-05). Swap for a Maps embed with the client's place ID.
 */
export function MapPlaceholder({ className }: { className?: string }) {
	const [live, setLive] = useState(false);
	const q = encodeURIComponent(
		`${site.address.city}, ${site.address.region} ${site.address.postalCode}`,
	);
	return (
		<div
			className={cn(
				"relative overflow-hidden rounded-2xl border bg-[#121212] light:bg-[#ececec]",
				className,
			)}
		>
			{live ? (
				<iframe
					title={`Map of ${site.address.city}, ${site.address.region}`}
					loading="lazy"
					referrerPolicy="no-referrer-when-downgrade"
					src={`https://maps.google.com/maps?q=${q}&z=13&output=embed`}
					className="absolute inset-0 size-full border-0 grayscale"
				/>
			) : (
				<>
					<svg
						viewBox="0 0 800 800"
						preserveAspectRatio="xMidYMid slice"
						className="absolute inset-0 size-full"
						role="img"
						aria-label={`Map placeholder: ${site.address.street}, ${site.address.city}`}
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
					<button
						type="button"
						onClick={() => setLive(true)}
						className="absolute bottom-4 left-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-invert px-4 text-sm font-semibold text-invert-foreground"
					>
						<MapPin className="size-4" /> Load interactive map
					</button>
				</>
			)}
		</div>
	);
}
