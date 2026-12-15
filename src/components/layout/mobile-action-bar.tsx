import { Link } from "@tanstack/react-router";
import { LayoutGrid, MessageSquare, Phone } from "lucide-react";
import type * as React from "react";
import { smsHref, trackContact } from "#/lib/contact-links";
import { useDealer } from "#/lib/dealer";

const item =
	"flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-md text-[15px] font-semibold";

/**
 * Thumb-reachable Call / Text / primary action on phones (PRD VDP-27, GL-03).
 * Pages can replace the primary action (e.g. vehicle page → "Availability").
 */
export function MobileActionBar({
	primary,
	smsBody,
	stock,
}: {
	primary?: React.ReactNode;
	/** Pre-filled text (vehicle pages name the car). */
	smsBody?: string;
	/** Vehicle the Call / Text taps are about (analytics). */
	stock?: string;
}) {
	const dealer = useDealer();
	const hasPhone = Boolean(dealer.tel && dealer.sms);
	return (
		<nav
			aria-label="Quick actions"
			className={`fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 grid gap-1 rounded-lg border border-glass-border bg-[var(--bar-bg)] p-1.5 shadow-float backdrop-blur-lg lg:hidden ${
				hasPhone ? "grid-cols-[1fr_1fr_1.25fr]" : "grid-cols-[1fr_1.35fr]"
			}`}
		>
			{hasPhone ? (
				<>
					<a
						href={`tel:${dealer.tel}`}
						className={item}
						onClick={() => trackContact("call", stock)}
					>
						<Phone className="size-[18px]" /> Call
					</a>
					<a
						href={smsHref(smsBody, dealer.sms)}
						className={item}
						onClick={() => trackContact("text", stock)}
					>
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
