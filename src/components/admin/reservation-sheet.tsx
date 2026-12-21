import { Link } from "@tanstack/react-router";
import {
	CheckCircle2,
	ExternalLink,
	Mail,
	MessageSquare,
	Phone,
	RotateCcw,
} from "lucide-react";
import type { ReactNode } from "react";
import { phoneDigits } from "#/components/admin/crm/shared";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "#/components/ui/sheet";
import { money } from "#/lib/format";
import type { adminListReservationsFn } from "#/server/reservations.functions";

export type AdminReservation = Awaited<
	ReturnType<typeof adminListReservationsFn>
>["reservations"][number];

export const RESERVATION_STATUS_LABELS: Record<string, string> = {
	pending_payment: "Pending payment",
	active: "Active hold",
	converted: "Sold",
	refunded: "Refunded",
	released: "Released",
	expired: "Expired",
	failed: "Failed",
};

const STATUS_STYLE: Record<string, string> = {
	pending_payment: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
	active: "bg-brand/15 text-brand",
	converted: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
	refunded: "bg-muted text-foreground",
};

export function reservationStatusLabel(status: string): string {
	return RESERVATION_STATUS_LABELS[status] ?? status.replace(/_/g, " ");
}

export function ReservationStatusBadge({ status }: { status: string }) {
	return (
		<span
			className={`inline-flex shrink-0 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[status] ?? "bg-muted text-muted-foreground"}`}
		>
			{reservationStatusLabel(status)}
		</span>
	);
}

/** "Dec 21, 2026, 9:41 PM" in the admin's time zone. */
export function fmtDateTime(iso: string | null | undefined): string {
	if (!iso) return "";
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

export function ReservationSheet({
	reservation: r,
	stripeTestMode,
	canManage,
	canRefund,
	busy,
	onOpenChange,
	onExtend,
	onConvert,
	onRefund,
}: {
	reservation: AdminReservation | null;
	stripeTestMode: boolean;
	canManage: boolean;
	canRefund: boolean;
	busy: boolean;
	onOpenChange: (open: boolean) => void;
	onExtend: (r: AdminReservation) => void;
	onConvert: (r: AdminReservation) => void;
	onRefund: (r: AdminReservation) => void;
}) {
	return (
		<Sheet open={r !== null} onOpenChange={onOpenChange}>
			<SheetContent className="w-full overflow-y-auto sm:max-w-lg">
				{r && (
					<Detail
						r={r}
						stripeTestMode={stripeTestMode}
						canManage={canManage}
						canRefund={canRefund}
						busy={busy}
						onExtend={onExtend}
						onConvert={onConvert}
						onRefund={onRefund}
					/>
				)}
			</SheetContent>
		</Sheet>
	);
}

function Detail({
	r,
	stripeTestMode,
	canManage,
	canRefund,
	busy,
	onExtend,
	onConvert,
	onRefund,
}: {
	r: AdminReservation;
	stripeTestMode: boolean;
	canManage: boolean;
	canRefund: boolean;
	busy: boolean;
	onExtend: (r: AdminReservation) => void;
	onConvert: (r: AdminReservation) => void;
	onRefund: (r: AdminReservation) => void;
}) {
	const digits = phoneDigits(r.customerPhone);
	const v = r.vehicle;
	const stripeUrl = r.providerPaymentId
		? `https://dashboard.stripe.com/${stripeTestMode ? "test/" : ""}payments/${encodeURIComponent(r.providerPaymentId)}`
		: "";
	const active = r.status === "active";
	const holdLabel =
		r.holdExpiresAt &&
		`${fmtDateTime(r.holdExpiresAt)}${r.extendedCount > 0 ? ` (extended ${r.extendedCount}×)` : ""}`;

	return (
		<div className="space-y-6 px-4 pb-8">
			<SheetHeader className="px-0">
				<div className="flex flex-wrap items-center gap-2">
					<SheetTitle className="font-mono">{r.reference}</SheetTitle>
					<ReservationStatusBadge status={r.status} />
				</div>
				<SheetDescription>
					{money(r.amountCents / 100)} deposit · created{" "}
					{fmtDateTime(r.createdAt)}
				</SheetDescription>
			</SheetHeader>

			<Section title="Customer">
				<p className="text-sm font-medium">{r.customerName}</p>
				<div className="flex flex-wrap gap-2">
					<Button asChild size="admin-sm" variant="outline">
						<a href={`tel:${digits}`}>
							<Phone className="size-3.5" /> {r.customerPhone}
						</a>
					</Button>
					<Button asChild size="admin-sm" variant="outline">
						<a href={`sms:${digits}`}>
							<MessageSquare className="size-3.5" /> Text
						</a>
					</Button>
					<Button asChild size="admin-sm" variant="outline">
						<a href={`mailto:${r.customerEmail}`}>
							<Mail className="size-3.5" />
							<span className="max-w-48 truncate">{r.customerEmail}</span>
						</a>
					</Button>
				</div>
				<Rows
					rows={[
						["Text updates", r.smsConsent ? "Agreed to texts" : "Not agreed"],
					]}
				/>
			</Section>

			<Section title="Vehicle">
				<p className="text-sm font-medium">{v.title ?? "Unknown vehicle"}</p>
				<Rows
					rows={[
						["Stock #", v.stock],
						["VIN", v.vin],
						["Listed price", v.price ? money(v.price) : ""],
					]}
				/>
				<div className="flex flex-wrap gap-2">
					<Button asChild size="admin-sm" variant="outline">
						<Link
							to="/admin/inventory/$id"
							params={{ id: String(r.vehicleId) }}
						>
							Open in inventory
						</Link>
					</Button>
					{v.slug && (
						<Button asChild size="admin-sm" variant="outline">
							<a
								href={`/vehicle/${encodeURIComponent(v.slug)}`}
								target="_blank"
								rel="noopener noreferrer"
							>
								View listing <ExternalLink className="size-3.5" />
							</a>
						</Button>
					)}
				</div>
			</Section>

			<Section title="Timeline">
				<Rows
					rows={[
						["Created", fmtDateTime(r.createdAt)],
						[
							"Checkout window",
							r.status === "pending_payment"
								? `until ${fmtDateTime(r.checkoutExpiresAt)}`
								: "",
						],
						["Paid", fmtDateTime(r.paidAt)],
						[active ? "Hold expires" : "Hold ended", holdLabel || ""],
						["Sold", fmtDateTime(r.convertedAt)],
						["Refunded", fmtDateTime(r.refundedAt)],
						["Released", fmtDateTime(r.releasedAt)],
					]}
				/>
			</Section>

			<Section title="Deposit">
				<Rows
					rows={[
						["Amount", money(r.amountCents / 100)],
						[
							"Refunded",
							r.refundedCents > 0 ? money(r.refundedCents / 100) : "",
						],
						["Refund reason", r.refundReason],
						[
							"Refundable",
							r.policy.refundable === null
								? ""
								: r.policy.refundable
									? "Yes"
									: "No",
						],
						[
							"Hold length",
							r.policy.holdDurationHours
								? `${r.policy.holdDurationHours} hours`
								: "",
						],
						[
							"Terms accepted",
							r.termsAcceptedAt
								? `${r.termsVersion} · ${fmtDateTime(r.termsAcceptedAt)}`
								: r.termsVersion,
						],
					]}
				/>
				<div className="flex flex-wrap gap-2">
					{r.leadId && (
						<Button asChild size="admin-sm" variant="outline">
							<Link to="/admin/crm/leads" search={{ lead: r.leadId }}>
								Open lead in CRM
							</Link>
						</Button>
					)}
					{stripeUrl && (
						<Button asChild size="admin-sm" variant="outline">
							<a href={stripeUrl} target="_blank" rel="noopener noreferrer">
								View in Stripe <ExternalLink className="size-3.5" />
							</a>
						</Button>
					)}
				</div>
			</Section>

			{active && (canManage || canRefund) && (
				<div className="flex flex-wrap gap-2 border-t pt-5">
					{canManage && (
						<>
							<Button
								size="sm"
								variant="outline"
								disabled={busy}
								onClick={() => onExtend(r)}
							>
								+24h hold
							</Button>
							<Button size="sm" disabled={busy} onClick={() => onConvert(r)}>
								<CheckCircle2 className="mr-1 size-3.5" />
								Mark sold
							</Button>
						</>
					)}
					{canRefund && (
						<Button
							size="sm"
							variant="destructive"
							disabled={busy}
							onClick={() => onRefund(r)}
						>
							<RotateCcw className="mr-1 size-3.5" />
							Refund & release
						</Button>
					)}
				</div>
			)}
		</div>
	);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="space-y-2.5">
			<h3 className="text-sm font-semibold">{title}</h3>
			{children}
		</section>
	);
}

function Rows({ rows }: { rows: [string, string | undefined | null][] }) {
	const shown = rows.filter(([, v]) => v && v.trim().length > 0);
	if (shown.length === 0) return null;
	return (
		<dl className="divide-y rounded-md border text-sm">
			{shown.map(([k, v]) => (
				<div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 px-3 py-2">
					<dt className="text-muted-foreground">{k}</dt>
					<dd className="min-w-0 break-words tabular-nums">{v}</dd>
				</div>
			))}
		</dl>
	);
}
