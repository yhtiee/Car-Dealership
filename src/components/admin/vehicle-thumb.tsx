import { cn } from "cn";
import { Camera } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "#/components/ui/skeleton";
import { getMediaBlobUrl } from "#/lib/admin/media-db";
import { photoUrl } from "#/lib/images";
import type { AdminMediaItem, AdminVehicle } from "#/types/admin";

export function useResolvedMediaUrl(item?: AdminMediaItem): string | null {
	const [resolved, setResolved] = useState<string | null>(() => {
		if (!item) return null;
		if (item.photoKey) return photoUrl(item.photoKey, 480);
		if (item.url && !item.url.startsWith("blob:")) return item.url;
		return item.url ?? null;
	});

	useEffect(() => {
		let cancelled = false;
		if (!item) {
			setResolved(null);
			return;
		}
		if (item.photoKey) {
			setResolved(photoUrl(item.photoKey, 480));
			return;
		}
		if (item.blobId) {
			getMediaBlobUrl(item.blobId).then((blobUrl) => {
				if (cancelled) return;
				if (blobUrl) setResolved(blobUrl);
				else if (item.url) setResolved(item.url);
			});
			return () => {
				cancelled = true;
			};
		}
		setResolved(item.url ?? null);
		return () => {
			cancelled = true;
		};
	}, [item]);

	return resolved;
}

export function VehicleThumb({
	vehicle,
	className,
}: {
	vehicle: AdminVehicle;
	className?: string;
}) {
	const firstPhoto = vehicle.media.find((m) => m.kind === "photo");
	const mediaUrl = useResolvedMediaUrl(firstPhoto);
	const isResolvingBlob = Boolean(firstPhoto?.blobId && !mediaUrl);
	const fallbackUrl =
		mediaUrl ||
		vehicle.coverImageUrl ||
		(vehicle.photos[0] ? photoUrl(vehicle.photos[0], 480) : null);

	return (
		<div
			className={cn(
				"relative aspect-[3/2] w-16 shrink-0 overflow-hidden rounded-md border bg-muted",
				className,
			)}
		>
			{fallbackUrl ? (
				<img
					src={fallbackUrl}
					alt={vehicle.fullTitle}
					loading="lazy"
					className="size-full object-cover"
				/>
			) : isResolvingBlob ? (
				<Skeleton className="size-full rounded-none" />
			) : (
				<div className="grid size-full place-items-center text-muted-foreground/60">
					<Camera className="size-4" aria-hidden />
				</div>
			)}
		</div>
	);
}
