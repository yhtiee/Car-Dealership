import { Link } from "@tanstack/react-router";
import { LayoutGrid, MessageSquare, Phone } from "lucide-react";
import type * as React from "react";
import { site } from "#/lib/site";

const item =
	"flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full text-[15px] font-semibold";

/**
 * Thumb-reachable Call / Text / primary action on phones (PRD VDP-27, GL-03).
 * Pages can replace the primary action (e.g. vehicle page → "Availability").
 */
export function MobileActionBar({ primary }: { primary?: React.ReactNode }) {
	const hasPhone = Boolean(site.tel && site.sms);
	return (
		<nav
			aria-label="Quick actions"
			className={`fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 grid gap-1 rounded-full border border-glass-border bg-[var(--bar-bg)] p-1.5 shadow-float backdrop-blur-lg lg:hidden ${
				hasPhone ? "grid-cols-[1fr_1fr_1.25fr]" : "grid-cols-[1fr_1.35fr]"
			}`}
		>
			{hasPhone ? (
				<>
					<a href={`tel:${site.tel}`} className={item}>
						<Phone className="size-[18px]" /> Call
					</a>
					<a href={`sms:${site.sms}`} className={item}>
						<MessageSquare className="size-[18px]" /> Text
					</a>
				</>
			) : (
				<Link to="/contact" className={item}>
					<MessageSquare className="size-[18px]" /> Contact
				</Link>
			)}
			{primary ?? (
				<Link
					to="/inventory"
					className={`${item} bg-primary text-primary-foreground`}
				>
					<LayoutGrid className="size-[18px]" /> Inventory
				</Link>
			)}
		</nav>
	);
}

export const mobileBarPrimaryClass = `${item} bg-primary text-primary-foreground`;
