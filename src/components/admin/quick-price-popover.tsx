import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "#/components/ui/popover";
import { Switch } from "#/components/ui/switch";
import { money } from "#/lib/format";
import type { AdminVehicle } from "#/types/admin";

export function QuickPricePopover({
	vehicle,
	onSave,
}: {
	vehicle: AdminVehicle;
	onSave: (
		nextPrice: number,
		options: { keepPreviousAsWas: boolean; callForPrice: boolean },
	) => void | Promise<void>;
}) {
	const [open, setOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const [priceText, setPriceText] = useState(String(vehicle.price));
	const [callForPrice, setCallForPrice] = useState(vehicle.callForPrice);
	const [keepAsWas, setKeepAsWas] = useState(true);

	useEffect(() => {
		if (open) {
			setPriceText(String(vehicle.price));
			setCallForPrice(vehicle.callForPrice);
			setKeepAsWas(true);
		}
	}, [open, vehicle.price, vehicle.callForPrice]);

	const parsed = Number(priceText.replace(/[^0-9]/g, ""));
	const isReduction = !callForPrice && parsed > 0 && parsed < vehicle.price;

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const nextPrice = callForPrice ? vehicle.price : parsed;
		if (!callForPrice && (!Number.isFinite(nextPrice) || nextPrice <= 0)) {
			toast.error("Enter a valid selling price");
			return;
		}
		setSaving(true);
		try {
			await onSave(nextPrice, {
				keepPreviousAsWas: isReduction && keepAsWas,
				callForPrice,
			});
			setOpen(false);
			toast.success(
				callForPrice
					? `${vehicle.title} set to Call for Price`
					: `Updated price to ${money(nextPrice)}`,
			);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to update price",
			);
		} finally {
			setSaving(false);
		}
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<button
					type="button"
					className="group inline-flex cursor-pointer flex-col items-start rounded-md px-1.5 py-0.5 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
					title="Click to edit selling price"
				>
					<span className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums">
						{vehicle.callForPrice ? (
							<span className="text-muted-foreground">Call for price</span>
						) : (
							money(vehicle.price)
						)}
						<Pencil className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
					</span>
					{vehicle.previousPrice &&
						!vehicle.callForPrice &&
						vehicle.previousPrice > vehicle.price && (
							<span className="text-[11px] text-muted-foreground line-through tabular-nums">
								Was {money(vehicle.previousPrice)}
							</span>
						)}
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-64 p-3.5">
				<form onSubmit={handleSubmit} className="space-y-3">
					<div>
						<p className="text-xs font-semibold text-foreground">
							Update selling price
						</p>
						<p className="truncate text-[11px] text-muted-foreground">
							{vehicle.fullTitle}
						</p>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor={`qp-${vehicle.id}`} className="text-xs">
							Selling price (USD)
						</Label>
						<div className="relative">
							<span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
								$
							</span>
							<Input
								id={`qp-${vehicle.id}`}
								inputMode="numeric"
								value={priceText}
								disabled={callForPrice}
								onChange={(e) =>
									setPriceText(e.target.value.replace(/[^0-9]/g, ""))
								}
								className="pl-6 tabular-nums"
							/>
						</div>
					</div>

					{isReduction && (
						<div className="flex items-start gap-2 rounded-md border bg-muted/40 px-2.5 py-2">
							<Checkbox
								id={`was-${vehicle.id}`}
								checked={keepAsWas}
								onCheckedChange={(v) => setKeepAsWas(v === true)}
								className="mt-0.5"
							/>
							<Label
								htmlFor={`was-${vehicle.id}`}
								className="cursor-pointer text-[11px] leading-snug font-normal text-muted-foreground"
							>
								Show previous {money(vehicle.price)} as "Was" price
							</Label>
						</div>
					)}

					<div className="flex items-center justify-between">
						<Label
							htmlFor={`cfp-${vehicle.id}`}
							className="cursor-pointer text-xs font-normal text-muted-foreground"
						>
							Call for Price
						</Label>
						<Switch
							id={`cfp-${vehicle.id}`}
							size="sm"
							checked={callForPrice}
							onCheckedChange={setCallForPrice}
						/>
					</div>

					<div className="flex justify-end gap-2 pt-1">
						<Button
							type="button"
							variant="ghost"
							size="admin-sm"
							onClick={() => setOpen(false)}
						>
							Cancel
						</Button>
						<Button type="submit" size="admin-sm" disabled={saving}>
							{saving ? "Saving…" : "Save price"}
						</Button>
					</div>
				</form>
			</PopoverContent>
		</Popover>
	);
}
