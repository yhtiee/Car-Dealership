import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import type { AdminVehicle } from "#/types/admin";

export function MarkSoldDialog({
	vehicle,
	onOpenChange,
	onConfirm,
}: {
	vehicle: AdminVehicle | null;
	onOpenChange: (open: boolean) => void;
	onConfirm: (data: {
		soldDate: string;
		soldPrice: number | null;
	}) => void | Promise<void>;
}) {
	const [soldPriceText, setSoldPriceText] = useState("");
	const [soldDate, setSoldDate] = useState("");
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		if (vehicle) {
			setSoldPriceText(vehicle.price > 0 ? String(vehicle.price) : "");
			setSoldDate(new Date().toISOString().slice(0, 10));
		}
	}, [vehicle]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		const cleaned = Number(soldPriceText.replace(/[^0-9]/g, ""));
		const iso = soldDate
			? new Date(`${soldDate}T12:00:00Z`).toISOString()
			: new Date().toISOString();
		setSaving(true);
		try {
			await onConfirm({
				soldDate: iso,
				soldPrice: cleaned > 0 ? cleaned : null,
			});
			onOpenChange(false);
		} finally {
			setSaving(false);
		}
	};

	return (
		<Dialog open={Boolean(vehicle)} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Mark vehicle as sold</DialogTitle>
					<DialogDescription>
						<strong>{vehicle?.fullTitle}</strong> will be immediately removed
						from active inventory and the homepage, and moved to the{" "}
						<strong>Sold</strong> tab.
					</DialogDescription>
				</DialogHeader>

				<form onSubmit={handleSubmit} className="space-y-4 py-1">
					<div className="grid gap-4 sm:grid-cols-2">
						<div className="space-y-1.5">
							<Label htmlFor="sold-date">Sold date</Label>
							<Input
								id="sold-date"
								type="date"
								value={soldDate}
								onChange={(e) => setSoldDate(e.target.value)}
							/>
						</div>
						<div className="space-y-1.5">
							<Label htmlFor="sold-price">Final sold price (optional)</Label>
							<div className="relative">
								<span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">
									$
								</span>
								<Input
									id="sold-price"
									inputMode="numeric"
									value={soldPriceText}
									onChange={(e) =>
										setSoldPriceText(e.target.value.replace(/[^0-9]/g, ""))
									}
									placeholder="Optional"
									className="pl-6 tabular-nums"
								/>
							</div>
						</div>
					</div>

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							size="admin"
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
						<Button type="submit" size="admin" disabled={saving}>
							{saving ? "Saving…" : "Mark as sold"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
