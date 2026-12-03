import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";

function buildPageList(current: number, total: number): (number | "dots")[] {
	if (total <= 7) {
		return Array.from({ length: total }, (_, i) => i + 1);
	}
	const pages: (number | "dots")[] = [1];
	const left = Math.max(2, current - 1);
	const right = Math.min(total - 1, current + 1);

	if (left > 2) pages.push("dots");
	for (let p = left; p <= right; p++) pages.push(p);
	if (right < total - 1) pages.push("dots");
	pages.push(total);
	return pages;
}

export function AdminPagination({
	page,
	pageSize,
	totalItems,
	onPageChange,
	onPageSizeChange,
	pageSizeOptions = [10, 25, 50],
	itemLabel = "items",
}: {
	page: number;
	pageSize: number;
	totalItems: number;
	onPageChange: (nextPage: number) => void;
	onPageSizeChange?: (nextSize: number) => void;
	pageSizeOptions?: number[];
	itemLabel?: string;
}) {
	const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
	const safePage = Math.min(Math.max(1, page), totalPages);
	const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
	const end = Math.min(totalItems, safePage * pageSize);
	const pages = buildPageList(safePage, totalPages);

	if (totalItems === 0) return null;

	return (
		<div className="flex flex-col gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
			<div className="flex flex-wrap items-center justify-between gap-3 text-sm text-text-2 sm:justify-start">
				<span className="tabular-nums">
					Showing{" "}
					<strong className="font-semibold text-foreground">
						{start}–{end}
					</strong>{" "}
					of{" "}
					<strong className="font-semibold text-foreground">
						{totalItems}
					</strong>{" "}
					{itemLabel}
				</span>

				{onPageSizeChange && (
					<div className="flex items-center gap-2">
						<span className="text-xs text-muted-foreground">Per page</span>
						<Select
							value={String(pageSize)}
							onValueChange={(v) => {
								onPageSizeChange(Number(v));
								onPageChange(1);
							}}
						>
							<SelectTrigger className="h-8 w-[72px] text-sm">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{pageSizeOptions.map((opt) => (
									<SelectItem key={opt} value={String(opt)}>
										{opt}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				)}
			</div>

			{totalPages > 1 && (
				<nav
					aria-label="Pagination"
					className="flex items-center justify-between gap-1.5 sm:justify-end"
				>
					<Button
						type="button"
						variant="outline"
						size="admin-sm"
						disabled={safePage <= 1}
						onClick={() => onPageChange(safePage - 1)}
						className="gap-1 px-2.5 text-sm"
					>
						<ChevronLeft className="size-4" />
						<span>Previous</span>
					</Button>

					{/* Mobile compact indicator */}
					<span className="px-2 text-sm font-medium tabular-nums text-text-2 sm:hidden">
						{safePage} / {totalPages}
					</span>

					{/* Desktop page numbers */}
					<div className="hidden items-center gap-1 sm:flex">
						{pages.map((entry, idx) =>
							entry === "dots" ? (
								<span
									key={`dots-${idx === 1 ? "l" : "r"}`}
									className="px-1.5 text-sm text-muted-foreground"
								>
									…
								</span>
							) : (
								<Button
									key={entry}
									type="button"
									variant={entry === safePage ? "default" : "ghost"}
									size="admin-sm"
									onClick={() => onPageChange(entry)}
									className="min-w-8 px-2.5 text-sm tabular-nums"
									aria-current={entry === safePage ? "page" : undefined}
								>
									{entry}
								</Button>
							),
						)}
					</div>

					<Button
						type="button"
						variant="outline"
						size="admin-sm"
						disabled={safePage >= totalPages}
						onClick={() => onPageChange(safePage + 1)}
						className="gap-1 px-2.5 text-sm"
					>
						<span>Next</span>
						<ChevronRight className="size-4" />
					</Button>
				</nav>
			)}
		</div>
	);
}
