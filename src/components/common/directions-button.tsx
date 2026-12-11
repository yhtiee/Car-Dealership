import { ChevronDown, Navigation } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { trackEvent } from "#/lib/analytics";
import {
	DIRECTIONS_LABELS,
	type DirectionsProvider,
	directionsOrder,
	directionsUrl,
	type MapTarget,
} from "#/lib/maps";

/** "Directions" with a choice of Google Maps, Apple Maps or Waze (Apple first on Apple devices). */
export function DirectionsButton({
	page,
	location,
	variant,
	className,
}: {
	/** Where the click came from, for the get_directions event. */
	page: string;
	location?: MapTarget;
	variant?: "default" | "outline";
	className?: string;
}) {
	// Server render uses the default order; the device check runs after hydration.
	const [order, setOrder] = useState<DirectionsProvider[]>(() =>
		directionsOrder(""),
	);
	useEffect(() => setOrder(directionsOrder(navigator.userAgent)), []);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button variant={variant} className={className}>
					<Navigation /> Directions <ChevronDown className="opacity-70" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="min-w-48">
				{order.map((p) => (
					<DropdownMenuItem key={p} asChild>
						<a
							href={directionsUrl(p, location)}
							target="_blank"
							rel="noopener noreferrer"
							onClick={() =>
								trackEvent("get_directions", { provider: p, page })
							}
						>
							{DIRECTIONS_LABELS[p]}
						</a>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
