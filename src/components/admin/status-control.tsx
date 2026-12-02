import { cn } from "cn";
import { Check, ChevronDown } from "lucide-react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { STATUS_OPTIONS } from "#/types/admin";
import type { VehicleStatus } from "#/types/vehicle";

const STATUS_STYLE: Record<
	VehicleStatus,
	{ dot: string; badge: string; label: string }
> = {
	available: {
		dot: "bg-success",
		badge: "border-success/25 bg-success/10 text-success",
		label: "Available",
	},
	coming_soon: {
		dot: "bg-info",
		badge: "border-info/25 bg-info/10 text-info",
		label: "Coming Soon",
	},
	reserved: {
		dot: "bg-warning",
		badge: "border-warning/25 bg-warning/10 text-warning",
		label: "Reserved",
	},
	pending: {
		dot: "bg-warning",
		badge: "border-warning/25 bg-warning/10 text-warning",
		label: "Pending",
	},
	sold: {
		dot: "bg-muted-foreground",
		badge: "border-border bg-muted text-muted-foreground",
		label: "Sold",
	},
};

export function AdminStatusPill({
	status,
	published = true,
	className,
}: {
	status: VehicleStatus;
	published?: boolean;
	className?: string;
}) {
	if (!published) {
		return (
			<span
				className={cn(
					"inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-dashed border-border-strong bg-muted/40 px-2 py-0.5 text-xs font-medium text-muted-foreground",
					className,
				)}
			>
				<span className="size-1.5 rounded-full bg-muted-foreground/60" />
				Draft
			</span>
		);
	}
	const s = STATUS_STYLE[status];
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium",
				s.badge,
				className,
			)}
		>
			<span className={cn("size-1.5 rounded-full", s.dot)} />
			{s.label}
		</span>
	);
}

export function StatusDropdown({
	status,
	published = true,
	disabled = false,
	onSelect,
}: {
	status: VehicleStatus;
	published?: boolean;
	disabled?: boolean;
	onSelect: (next: VehicleStatus) => void;
}) {
	if (!published || disabled) {
		return <AdminStatusPill status={status} published={published} />;
	}
	const s = STATUS_STYLE[status];

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<button
					type="button"
					className={cn(
						"inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-ring",
						s.badge,
					)}
					aria-label={`Change status (currently ${s.label})`}
				>
					<span className={cn("size-1.5 rounded-full", s.dot)} />
					<span>{s.label}</span>
					<ChevronDown className="size-3 opacity-70" />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-44">
				{STATUS_OPTIONS.map((opt) => {
					const st = STATUS_STYLE[opt.value];
					const active = opt.value === status;
					return (
						<DropdownMenuItem
							key={opt.value}
							onClick={() => {
								if (!active) onSelect(opt.value);
							}}
							className="flex items-center justify-between gap-2 text-xs"
						>
							<span className="flex items-center gap-2">
								<span className={cn("size-1.5 rounded-full", st.dot)} />
								<span>{opt.label}</span>
							</span>
							{active && <Check className="size-3.5 text-brand" />}
						</DropdownMenuItem>
					);
				})}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
