import { cn } from "cn";
import { useEffect, useState } from "react";
import { useDealer } from "#/lib/dealer";
import {
	DAY_NAMES,
	hoursLabel,
	localNow,
	openStatus,
	type OpenStatus as Status,
	WEEK_ORDER,
} from "#/lib/hours";

/** Computed on the client only (time-dependent), so server and client HTML always match. */
function useNow() {
	const { timeZone } = useDealer();
	const [now, setNow] = useState<ReturnType<typeof localNow> | null>(null);
	useEffect(() => {
		setNow(localNow(new Date(), timeZone));
		const id = window.setInterval(
			() => setNow(localNow(new Date(), timeZone)),
			60_000,
		);
		return () => window.clearInterval(id);
	}, [timeZone]);
	return now;
}

export function OpenStatus({
	className,
	pill = false,
}: {
	className?: string;
	pill?: boolean;
}) {
	const { hours } = useDealer();
	const now = useNow();
	const s: Status | null = now ? openStatus(now, hours) : null;
	return (
		<p
			className={cn(
				"inline-flex min-h-6 items-center text-sm font-semibold",
				pill && "min-h-10 rounded-md border bg-surface-inset px-3.5",
				className,
			)}
			aria-live="polite"
		>
			{s && (
				<>
					<span
						aria-hidden
						className={cn(
							"mr-2 inline-block size-2 rounded-full",
							s.open
								? "bg-success shadow-[0_0_0_4px_color-mix(in_oklab,var(--success)_22%,transparent)]"
								: "shadow-[inset_0_0_0_1.5px_currentColor]",
						)}
					/>
					{s.label}
					{s.detail && (
						<span className="font-normal text-muted-foreground">
							&nbsp;· {s.detail}
						</span>
					)}
				</>
			)}
		</p>
	);
}

export function HoursTable({ className }: { className?: string }) {
	const { hours } = useDealer();
	const now = useNow();
	return (
		<table className={cn("w-full text-[15px]", className)}>
			<caption className="sr-only">Opening hours</caption>
			<tbody>
				{WEEK_ORDER.map((d) => {
					const today = now?.day === d;
					return (
						<tr
							key={d}
							className={cn(
								"border-b text-text-2",
								today && "font-semibold text-foreground",
							)}
						>
							<th scope="row" className="py-2.5 text-left font-[inherit]">
								{DAY_NAMES[d]}
								{today && (
									<span className="ml-2 rounded-sm bg-primary px-2 py-0.5 text-[11px] font-semibold tracking-wide text-primary-foreground">
										Today
									</span>
								)}
							</th>
							<td className="py-2.5 text-right">{hoursLabel(d, hours)}</td>
						</tr>
					);
				})}
			</tbody>
		</table>
	);
}
