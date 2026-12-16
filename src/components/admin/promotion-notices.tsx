import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Tag, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
	type AdminNotice,
	dismissAdminNoticesFn,
	listAdminNoticesFn,
} from "#/server/admin-notifications.functions";
import { promoStatus, type Vehicle } from "#/types/vehicle";

const when = (iso: string) =>
	new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "Promotions ended" notices at the top of Admin → Inventory, until dismissed. */
export function PromotionNotices() {
	const [notices, setNotices] = useState<AdminNotice[]>([]);
	useEffect(() => {
		let live = true;
		listAdminNoticesFn()
			.then((n) => live && setNotices(n))
			.catch(() => {});
		return () => {
			live = false;
		};
	}, []);

	const dismiss = (ids: string[]) => {
		setNotices((n) => n.filter((x) => !ids.includes(x.id)));
		void dismissAdminNoticesFn({ data: { ids } }).catch(() => {});
	};

	if (notices.length === 0) return null;
	return (
		<section
			aria-label="Promotions that ended"
			className="rounded-lg border border-warning/30 bg-warning/10 p-3.5"
		>
			<div className="flex items-center justify-between gap-3">
				<p className="inline-flex items-center gap-2 text-sm font-semibold">
					<Tag className="size-4 text-warning" />
					{notices.length === 1
						? "A promotion ended"
						: `${notices.length} promotions ended`}
				</p>
				{notices.length > 1 && (
					<button
						type="button"
						onClick={() => dismiss(notices.map((n) => n.id))}
						className="text-xs font-semibold text-muted-foreground hover:text-foreground"
					>
						Dismiss all
					</button>
				)}
			</div>
			<ul className="mt-2 grid gap-1.5">
				{notices.slice(0, 6).map((n) => (
					<li
						key={n.id}
						className="flex items-start justify-between gap-3 rounded-md bg-background/70 px-3 py-2 text-sm"
					>
						<div className="min-w-0">
							{n.vehicleId ? (
								<Link
									to="/admin/inventory/$id"
									params={{ id: String(n.vehicleId) }}
									className="font-semibold hover:text-brand"
								>
									{n.title.replace(/^Promotion ended: /, "")}
								</Link>
							) : (
								<span className="font-semibold">{n.title}</span>
							)}
							<p className="text-xs text-muted-foreground">
								{n.body} · {when(n.createdAt)}
							</p>
						</div>
						<button
							type="button"
							onClick={() => dismiss([n.id])}
							aria-label={`Dismiss: ${n.title}`}
							className="grid size-7 flex-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
						>
							<X className="size-4" />
						</button>
					</li>
				))}
			</ul>
			{notices.length > 6 && (
				<p className="mt-2 text-xs text-muted-foreground">
					And {notices.length - 6} more.
				</p>
			)}
		</section>
	);
}

/** Small "Promo · Live/Scheduled" tag for admin inventory rows. */
export function PromoTag({
	vehicle,
	className,
}: {
	vehicle: Pick<
		Vehicle,
		| "promoLabel"
		| "promoConditions"
		| "promoExpiresAt"
		| "promoType"
		| "promoAmount"
		| "promoStartsAt"
	>;
	className?: string;
}) {
	const status = promoStatus(vehicle);
	if (status !== "live" && status !== "scheduled") return null;
	return (
		<span
			title={
				status === "live"
					? `Promotion live until ${when(vehicle.promoExpiresAt as string)}`
					: `Promotion starts ${when(vehicle.promoStartsAt as string)}`
			}
			className={cn(
				"inline-flex items-center gap-1 rounded-sm px-1.5 py-px text-[11px] font-semibold",
				status === "live"
					? "bg-success/15 text-success"
					: "bg-brand/15 text-brand",
				className,
			)}
		>
			<Tag className="size-3" />
			{status === "live" ? "Promo" : "Promo scheduled"}
		</span>
	);
}
