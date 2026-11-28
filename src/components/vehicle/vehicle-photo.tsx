import { cn } from "cn";
import { Camera } from "lucide-react";
import type * as React from "react";
import { type PhotoKey, photoSrcSet, photoUrl } from "#/lib/images";

/**
 * Vehicle photo frame. RULE (client): never crop the car. Contain inside the frame;
 * an empty list shows "Photos coming soon".
 */
export function VehiclePhoto({
	photo,
	alt,
	ratio = "3 / 2",
	sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw",
	priority = false,
	className,
	children,
}: {
	photo: PhotoKey | null | undefined;
	alt: string;
	ratio?: string;
	sizes?: string;
	priority?: boolean;
	className?: string;
	children?: React.ReactNode;
}) {
	return (
		<div
			className={cn("shot", !photo && "grid place-items-center", className)}
			style={{ "--ar": ratio } as React.CSSProperties}
		>
			{photo ? (
				<img
					src={photoUrl(photo, 1200)}
					srcSet={photoSrcSet(photo)}
					sizes={sizes}
					alt={alt}
					loading={priority ? "eager" : "lazy"}
					fetchPriority={priority ? "high" : undefined}
					decoding="async"
				/>
			) : (
				<div className="grid justify-items-center gap-2 text-sm font-medium text-muted-foreground">
					<Camera className="size-7 opacity-70" aria-hidden />
					Photos coming soon
				</div>
			)}
			{children}
		</div>
	);
}
