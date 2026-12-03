import { cn } from "cn";
import { LayoutGrid, List } from "lucide-react";

export type InventoryViewMode = "rows" | "grid";

export function ViewModeSwitcher({
	value,
	onChange,
	className,
}: {
	value: InventoryViewMode;
	onChange: (next: InventoryViewMode) => void;
	className?: string;
}) {
	return (
		<fieldset
			aria-label="Listing view mode"
			className={cn(
				"inline-flex h-9 items-center rounded-md border bg-muted/40 p-0.5",
				className,
			)}
		>
			<button
				type="button"
				aria-pressed={value === "rows"}
				onClick={() => onChange("rows")}
				className={cn(
					"inline-flex h-full cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors",
					value === "rows"
						? "bg-background text-foreground shadow-xs"
						: "text-muted-foreground hover:text-foreground",
				)}
			>
				<List className="size-3.5" aria-hidden />
				<span>Rows</span>
			</button>
			<button
				type="button"
				aria-pressed={value === "grid"}
				onClick={() => onChange("grid")}
				className={cn(
					"inline-flex h-full cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors",
					value === "grid"
						? "bg-background text-foreground shadow-xs"
						: "text-muted-foreground hover:text-foreground",
				)}
			>
				<LayoutGrid className="size-3.5" aria-hidden />
				<span>Grid</span>
			</button>
		</fieldset>
	);
}
