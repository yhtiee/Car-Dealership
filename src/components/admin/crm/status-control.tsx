import { cn } from "cn";
import { Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "#/components/ui/button";
import { Checkbox } from "#/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { useAdminInventory } from "#/lib/admin/store";
import { updateAdminLeadFn } from "#/server/admin-leads.functions";
import {
	type AdminLead,
	LEAD_STATUS_LABELS,
	LEAD_STATUSES,
	type LeadStatus,
	LOST_REASONS,
} from "#/types/lead";
import { useCrm } from "./crm-context";

type LostReason = (typeof LOST_REASONS)[number];

/**
 * Status menu used in the list, board and lead panel. New / Contacted / Appointment
 * save at once; Sold and Lost open a short dialog for the outcome.
 */
export function StatusControl({
	lead,
	className,
	triggerClassName,
}: {
	lead: AdminLead;
	className?: string;
	triggerClassName?: string;
}) {
	const { apply } = useCrm();
	const [outcome, setOutcome] = useState<"sold" | "lost" | null>(null);
	const [saving, setSaving] = useState(false);

	const change = async (status: LeadStatus) => {
		if (status === lead.status) return;
		if (status === "sold" || status === "lost") {
			setOutcome(status);
			return;
		}
		setSaving(true);
		try {
			apply(await updateAdminLeadFn({ data: { id: lead.id, status } }));
			toast.success(`${lead.name}: ${LEAD_STATUS_LABELS[status]}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className={className}>
			<Select
				value={lead.status}
				onValueChange={(v) => change(v as LeadStatus)}
				disabled={saving}
			>
				<SelectTrigger
					className={cn("h-9 w-full", triggerClassName)}
					aria-label={`Status for ${lead.name}`}
				>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{LEAD_STATUSES.map((s) => (
						<SelectItem key={s} value={s}>
							{LEAD_STATUS_LABELS[s]}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			{outcome && (
				<OutcomeDialog
					lead={lead}
					kind={outcome}
					onClose={() => setOutcome(null)}
				/>
			)}
		</div>
	);
}

function OutcomeDialog({
	lead,
	kind,
	onClose,
}: {
	lead: AdminLead;
	kind: "sold" | "lost";
	onClose: () => void;
}) {
	const { apply } = useCrm();
	const { vehicles, updateStatus } = useAdminInventory();
	const [reason, setReason] = useState<LostReason | null>(null);
	const [vehicleId, setVehicleId] = useState<number | null>(lead.vehicleId);
	const [query, setQuery] = useState("");
	const [markVehicle, setMarkVehicle] = useState(true);
	const [saving, setSaving] = useState(false);

	const options = useMemo(() => {
		const q = query.trim().toLowerCase();
		return vehicles
			.filter(
				(v) =>
					!v.archived &&
					(v.status !== "sold" || v.id === lead.vehicleId) &&
					(!q ||
						`${v.fullTitle} ${v.stock} ${v.vin}`.toLowerCase().includes(q)),
			)
			.sort((a, b) =>
				a.id === lead.vehicleId ? -1 : b.id === lead.vehicleId ? 1 : 0,
			)
			.slice(0, 50);
	}, [vehicles, query, lead.vehicleId]);
	const chosen = vehicles.find((v) => v.id === vehicleId) ?? null;

	const save = async () => {
		if (kind === "lost" && !reason) {
			toast.error("Pick a reason.");
			return;
		}
		setSaving(true);
		try {
			apply(
				await updateAdminLeadFn({
					data: {
						id: lead.id,
						status: kind,
						lostReason: kind === "lost" ? (reason ?? undefined) : undefined,
						soldVehicleId: kind === "sold" ? vehicleId : undefined,
					},
				}),
			);
			if (
				kind === "sold" &&
				markVehicle &&
				chosen &&
				chosen.status !== "sold"
			) {
				try {
					await updateStatus(chosen.id, "sold");
					toast.success(
						`Sold! ${chosen.fullTitle} is marked Sold in inventory.`,
					);
				} catch (err) {
					toast.warning(
						`Lead saved, but the vehicle wasn't updated: ${err instanceof Error ? err.message : "error"}`,
					);
				}
			} else {
				toast.success(
					kind === "sold" ? "Marked Sold" : `Marked Lost (${reason})`,
				);
			}
			onClose();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not save");
		} finally {
			setSaving(false);
		}
	};

	const pill =
		"rounded-full border px-3 py-1.5 text-sm transition-colors aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";

	return (
		<Dialog open onOpenChange={(o) => !o && onClose()}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>
						{kind === "sold" ? "Mark as sold" : "Mark as lost"}
					</DialogTitle>
					<DialogDescription>{lead.name}</DialogDescription>
				</DialogHeader>

				{kind === "lost" ? (
					<fieldset className="space-y-2">
						<legend className="mb-2 text-sm font-medium">
							Why was it lost?
						</legend>
						<div className="flex flex-wrap gap-1.5">
							{LOST_REASONS.map((r) => (
								<button
									key={r}
									type="button"
									aria-pressed={reason === r}
									onClick={() => setReason(r)}
									className={pill}
								>
									{r}
								</button>
							))}
						</div>
						<p className="text-xs text-muted-foreground">
							Reasons show up in the CRM report, so you can see what to fix.
						</p>
					</fieldset>
				) : (
					<div className="space-y-3">
						<div className="space-y-1.5">
							<label
								htmlFor={`sold-q-${lead.id}`}
								className="text-sm font-medium"
							>
								Which car did they buy?
							</label>
							<Input
								id={`sold-q-${lead.id}`}
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder="Search title, stock or VIN"
								className="h-9"
							/>
							<div className="max-h-48 overflow-y-auto rounded-md border">
								{options.length === 0 ? (
									<p className="p-3 text-sm text-muted-foreground">
										No matching vehicles.
									</p>
								) : (
									options.map((v) => (
										<button
											key={v.id}
											type="button"
											aria-pressed={vehicleId === v.id}
											onClick={() => setVehicleId(v.id)}
											className="flex w-full items-center justify-between gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/60 aria-pressed:bg-brand/10"
										>
											<span className="min-w-0 truncate">{v.fullTitle}</span>
											<span className="shrink-0 text-xs text-muted-foreground tabular-nums">
												{v.stock}
												{v.id === lead.vehicleId && " · enquired"}
											</span>
										</button>
									))
								)}
							</div>
							<button
								type="button"
								onClick={() => setVehicleId(null)}
								className="text-xs text-muted-foreground underline-offset-4 hover:underline"
							>
								A car not in inventory / skip
							</button>
						</div>
						{chosen && chosen.status !== "sold" && (
							<label
								htmlFor={`sold-mark-${lead.id}`}
								className="flex items-start gap-2.5 text-sm"
							>
								<Checkbox
									id={`sold-mark-${lead.id}`}
									checked={markVehicle}
									onCheckedChange={(v) => setMarkVehicle(v === true)}
									className="mt-0.5"
								/>
								<span>
									Also mark the {chosen.fullTitle} as Sold in inventory
									<span className="block text-xs text-muted-foreground">
										It leaves the public listings and keeps a sold page for 90
										days.
									</span>
								</span>
							</label>
						)}
					</div>
				)}

				<DialogFooter>
					<Button variant="outline" size="admin" onClick={onClose}>
						Cancel
					</Button>
					<Button
						size="admin"
						onClick={save}
						disabled={saving || (kind === "lost" && !reason)}
					>
						{saving && <Loader2 className="size-3.5 animate-spin" />}
						{kind === "sold" ? "Mark sold" : "Mark lost"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
