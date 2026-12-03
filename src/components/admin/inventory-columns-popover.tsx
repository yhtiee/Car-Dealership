import { cn } from "cn";
import {
	ArrowDown,
	ArrowUp,
	Columns3,
	GripVertical,
	RotateCcw,
} from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";

export type InventoryColumnId =
	| "vehicle"
	| "price"
	| "listing"
	| "status"
	| "dateAdded"
	| "mileage"
	| "days"
	| "featured";

export const DEFAULT_INVENTORY_COLUMNS: InventoryColumnId[] = [
	"vehicle",
	"price",
	"listing",
	"status",
	"dateAdded",
	"mileage",
	"days",
	"featured",
];

export const INVENTORY_COLUMN_META: Record<
	InventoryColumnId,
	{ label: string; align?: "left" | "right" | "center" }
> = {
	vehicle: { label: "Vehicle", align: "left" },
	price: { label: "Price", align: "left" },
	listing: { label: "Listing", align: "left" },
	status: { label: "Status", align: "left" },
	dateAdded: { label: "Date added", align: "left" },
	mileage: { label: "Mileage", align: "right" },
	days: { label: "Days", align: "right" },
	featured: { label: "Featured", align: "center" },
};

export function normaliseColumnOrder(saved: unknown): InventoryColumnId[] {
	if (!Array.isArray(saved)) return [...DEFAULT_INVENTORY_COLUMNS];
	const valid = saved.filter(
		(id): id is InventoryColumnId =>
			typeof id === "string" && id in INVENTORY_COLUMN_META,
	);
	const unique = [...new Set(valid)];
	for (const col of DEFAULT_INVENTORY_COLUMNS) {
		if (!unique.includes(col)) unique.push(col);
	}
	return unique;
}

export function reorderColumnIds(
	columns: InventoryColumnId[],
	fromId: InventoryColumnId,
	toId: InventoryColumnId,
): InventoryColumnId[] {
	if (fromId === toId) return columns;
	const fromIdx = columns.indexOf(fromId);
	const toIdx = columns.indexOf(toId);
	if (fromIdx === -1 || toIdx === -1) return columns;
	const next = [...columns];
	const [moved] = next.splice(fromIdx, 1);
	next.splice(toIdx, 0, moved);
	return next;
}

export function InventoryColumnsPopover({
	columns,
	onChange,
	onReset,
}: {
	columns: InventoryColumnId[];
	onChange: (next: InventoryColumnId[]) => void;
	onReset: () => void;
}) {
	const [dragId, setDragId] = useState<InventoryColumnId | null>(null);
	const [overId, setOverId] = useState<InventoryColumnId | null>(null);

	const isDefault = columns.every(
		(col, idx) => col === DEFAULT_INVENTORY_COLUMNS[idx],
	);

	const moveBy = (idx: number, delta: -1 | 1) => {
		const target = idx + delta;
		if (target < 0 || target >= columns.length) return;
		const next = [...columns];
		const [moved] = next.splice(idx, 1);
		next.splice(target, 0, moved);
		onChange(next);
	};

	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size="admin"
					className="hidden md:inline-flex"
				>
					<Columns3 className="size-3.5" />
					Columns
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-64 p-3">
				<div className="mb-2.5 flex items-center justify-between gap-2">
					<div>
						<p className="text-xs font-semibold text-foreground">
							Column order
						</p>
						<p className="text-[11px] text-muted-foreground">
							Drag headers or reorder below
						</p>
					</div>
					{!isDefault && (
						<Button
							type="button"
							variant="ghost"
							size="admin-sm"
							onClick={onReset}
							className="h-7 px-2 text-xs text-muted-foreground"
						>
							<RotateCcw className="size-3" />
							Reset
						</Button>
					)}
				</div>

				<ul className="space-y-1">
					{columns.map((colId, idx) => (
						<li
							key={colId}
							draggable
							onDragStart={() => setDragId(colId)}
							onDragOver={(e) => {
								e.preventDefault();
								if (dragId && dragId !== colId) setOverId(colId);
							}}
							onDragLeave={() => {
								if (overId === colId) setOverId(null);
							}}
							onDrop={(e) => {
								e.preventDefault();
								if (dragId && dragId !== colId) {
									onChange(reorderColumnIds(columns, dragId, colId));
								}
								setDragId(null);
								setOverId(null);
							}}
							onDragEnd={() => {
								setDragId(null);
								setOverId(null);
							}}
							className={cn(
								"flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1.5 text-xs transition-colors",
								dragId === colId && "opacity-50",
								overId === colId && "border-primary bg-muted/50",
							)}
						>
							<span className="flex min-w-0 cursor-grab items-center gap-2 font-medium text-foreground">
								<GripVertical className="size-3.5 shrink-0 text-muted-foreground/70" />
								<span className="truncate">
									{INVENTORY_COLUMN_META[colId].label}
								</span>
							</span>
							<span className="flex shrink-0 items-center gap-0.5">
								<button
									type="button"
									disabled={idx === 0}
									onClick={() => moveBy(idx, -1)}
									aria-label={`Move ${INVENTORY_COLUMN_META[colId].label} left`}
									className="grid size-6 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
								>
									<ArrowUp className="size-3" />
								</button>
								<button
									type="button"
									disabled={idx === columns.length - 1}
									onClick={() => moveBy(idx, 1)}
									aria-label={`Move ${INVENTORY_COLUMN_META[colId].label} right`}
									className="grid size-6 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
								>
									<ArrowDown className="size-3" />
								</button>
							</span>
						</li>
					))}
				</ul>
			</PopoverContent>
		</Popover>
	);
}
