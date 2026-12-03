import { createFileRoute, Link } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowUp,
	ExternalLink,
	GripVertical,
	Plus,
	Search,
	Star,
	X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FeaturedSkeleton } from "#/components/admin/admin-skeletons";
import { AdminStatusPill } from "#/components/admin/status-control";
import { VehicleThumb } from "#/components/admin/vehicle-thumb";
import { Button } from "#/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { useAdminInventory } from "#/lib/admin/store";
import { miles, money } from "#/lib/format";

export const Route = createFileRoute("/admin/featured")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Homepage Featured — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminFeaturedPage,
});

function AdminFeaturedPage() {
	const { hydrated, vehicles, toggleFeatured, reorderFeatured } =
		useAdminInventory();
	const [pickerOpen, setPickerOpen] = useState(false);
	const [pickerQuery, setPickerQuery] = useState("");
	const [dragIndex, setDragIndex] = useState<number | null>(null);

	const featured = useMemo(
		() =>
			vehicles
				.filter(
					(v) =>
						!v.archived &&
						v.published &&
						v.status !== "sold" &&
						v.featuredOrder !== null,
				)
				.sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999)),
		[vehicles],
	);

	const eligibleToAdd = useMemo(() => {
		const q = pickerQuery.trim().toLowerCase();
		return vehicles
			.filter(
				(v) =>
					!v.archived &&
					v.published &&
					v.status !== "sold" &&
					v.featuredOrder === null,
			)
			.filter((v) => {
				if (!q) return true;
				return [v.fullTitle, v.stock, v.vin, v.category]
					.join(" ")
					.toLowerCase()
					.includes(q);
			});
	}, [vehicles, pickerQuery]);

	const moveSlot = async (from: number, to: number) => {
		if (to < 0 || to >= featured.length || from === to) return;
		const ids = featured.map((v) => v.id);
		const [moved] = ids.splice(from, 1);
		ids.splice(to, 0, moved);
		try {
			await reorderFeatured(ids);
			toast.success("Updated homepage featured order");
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Failed to reorder featured vehicles",
			);
		}
	};

	if (!hydrated) {
		return <FeaturedSkeleton />;
	}

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<p className="text-sm text-text-2">
						Choose which vehicles are pinned to the homepage lineup and set
						their exact display order. Changes appear on the homepage
						immediately.
					</p>
				</div>
				<div className="flex items-center gap-2">
					<Button asChild variant="outline" size="admin">
						<Link to="/">
							View homepage
							<ExternalLink className="size-3.5" />
						</Link>
					</Button>
					<Button
						type="button"
						size="admin"
						onClick={() => setPickerOpen(true)}
					>
						<Plus className="size-4" />
						Feature a vehicle
					</Button>
				</div>
			</div>

			<Card className="gap-0 py-0 shadow-none">
				<CardHeader className="border-b px-5 py-4">
					<CardTitle className="text-base">
						Featured lineup ({featured.length})
					</CardTitle>
					<CardDescription>
						Drag rows or use arrows to reorder. Position #1 appears first in the
						homepage carousel.
					</CardDescription>
				</CardHeader>

				<CardContent className="p-0">
					{featured.length === 0 ? (
						<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
							<Star className="mb-2 size-6 text-muted-foreground/50" />
							<p className="text-sm font-medium">No featured vehicles yet</p>
							<p className="mt-1 max-w-sm text-xs text-muted-foreground">
								Select your best vehicles to highlight at the top of the
								homepage.
							</p>
							<Button
								type="button"
								size="admin"
								className="mt-4"
								onClick={() => setPickerOpen(true)}
							>
								<Plus className="size-4" />
								Feature a vehicle
							</Button>
						</div>
					) : (
						<ul className="divide-y">
							{featured.map((v, idx) => (
								<li
									key={v.id}
									draggable
									onDragStart={() => setDragIndex(idx)}
									onDragOver={(e) => e.preventDefault()}
									onDrop={() => {
										if (dragIndex !== null && dragIndex !== idx) {
											moveSlot(dragIndex, idx);
										}
										setDragIndex(null);
									}}
									className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/30 sm:px-5"
								>
									<div className="flex min-w-0 flex-1 items-center gap-3">
										<span className="hidden cursor-grab text-muted-foreground/60 sm:inline-flex">
											<GripVertical className="size-4" />
										</span>
										<span className="grid size-6 shrink-0 place-items-center rounded-md bg-brand-soft text-xs font-semibold tabular-nums text-brand">
											{idx + 1}
										</span>
										<VehicleThumb vehicle={v} className="w-16" />
										<div className="min-w-0">
											<Link
												to="/admin/inventory/$id"
												params={{ id: String(v.id) }}
												className="block truncate text-sm font-semibold hover:text-brand"
											>
												{v.fullTitle}
											</Link>
											<div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
												<span className="font-semibold tabular-nums text-foreground">
													{v.callForPrice ? "Call for price" : money(v.price)}
												</span>
												<span>·</span>
												<span className="tabular-nums">{miles(v.mileage)}</span>
												<span>·</span>
												<AdminStatusPill status={v.status} />
											</div>
										</div>
									</div>

									<div className="flex items-center gap-1">
										<Button
											type="button"
											variant="ghost"
											size="admin-icon"
											disabled={idx === 0}
											onClick={() => moveSlot(idx, idx - 1)}
											aria-label="Move up"
										>
											<ArrowUp className="size-4" />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="admin-icon"
											disabled={idx === featured.length - 1}
											onClick={() => moveSlot(idx, idx + 1)}
											aria-label="Move down"
										>
											<ArrowDown className="size-4" />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="admin-icon"
											className="text-muted-foreground hover:text-destructive"
											onClick={async () => {
												try {
													await toggleFeatured(v.id);
													toast.success(`Removed ${v.title} from Featured`);
												} catch (err) {
													toast.error(
														err instanceof Error
															? err.message
															: "Failed to update featured status",
													);
												}
											}}
											aria-label="Remove from featured"
										>
											<X className="size-4" />
										</Button>
									</div>
								</li>
							))}
						</ul>
					)}
				</CardContent>
			</Card>

			{/* Picker Dialog */}
			<Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Feature a vehicle on homepage</DialogTitle>
						<DialogDescription>
							Select an active published listing to add to the homepage lineup.
						</DialogDescription>
					</DialogHeader>

					<div className="relative">
						<Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
						<Input
							value={pickerQuery}
							onChange={(e) => setPickerQuery(e.target.value)}
							placeholder="Search make, model, stock, or VIN…"
							className="pl-9"
						/>
					</div>

					<div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
						{eligibleToAdd.length === 0 ? (
							<p className="py-8 text-center text-xs text-muted-foreground">
								No eligible vehicles found.
							</p>
						) : (
							eligibleToAdd.map((v) => (
								<div
									key={v.id}
									className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2"
								>
									<div className="flex min-w-0 items-center gap-2.5">
										<VehicleThumb vehicle={v} className="w-14" />
										<div className="min-w-0">
											<p className="truncate text-xs font-semibold">
												{v.fullTitle}
											</p>
											<p className="text-[11px] text-muted-foreground tabular-nums">
												{v.stock} ·{" "}
												{v.callForPrice ? "Call for price" : money(v.price)}
											</p>
										</div>
									</div>
									<Button
										type="button"
										size="admin-sm"
										onClick={async () => {
											try {
												await toggleFeatured(v.id);
												toast.success(`Added ${v.title} to homepage Featured`);
											} catch (err) {
												toast.error(
													err instanceof Error
														? err.message
														: "Failed to feature vehicle",
												);
											}
										}}
									>
										<Star className="size-3.5" />
										Feature
									</Button>
								</div>
							))
						)}
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
