import {
	type AdminLead,
	LEAD_STATUS_LABELS,
	LEAD_STATUSES,
} from "#/types/lead";
import { LeadCard } from "./lead-list";
import { STATUS_STYLE } from "./shared";
import { StatusControl } from "./status-control";

const CLOSED_DAYS = 30;

/**
 * Pipeline board: one column per status. Sold / Lost only show the last 30 days so the
 * board stays about work in progress. Move a lead with the menu under its card.
 */
export function LeadBoard({
	leads,
	counts,
}: {
	leads: AdminLead[];
	counts: Map<string, number>;
}) {
	const cutoff = Date.now() - CLOSED_DAYS * 86_400_000;
	return (
		<div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
			<div className="grid min-w-[1050px] grid-cols-5 gap-3">
				{LEAD_STATUSES.map((status) => {
					const closed = status === "sold" || status === "lost";
					const column = leads.filter(
						(l) =>
							l.status === status &&
							(!closed || Date.parse(l.updatedAt) >= cutoff),
					);
					return (
						<section
							key={status}
							className="flex min-w-0 flex-col rounded-lg border bg-muted/30"
							aria-label={LEAD_STATUS_LABELS[status]}
						>
							<header className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
								<span
									className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}
								>
									{LEAD_STATUS_LABELS[status]}
								</span>
								<span className="text-xs text-muted-foreground tabular-nums">
									{column.length}
									{closed && ` · ${CLOSED_DAYS} d`}
								</span>
							</header>
							<div className="max-h-[70vh] space-y-2 overflow-y-auto p-2">
								{column.length === 0 ? (
									<p className="px-1 py-6 text-center text-xs text-muted-foreground">
										Nothing here
									</p>
								) : (
									column.map((l) => (
										<div key={l.id} className="space-y-1.5">
											<LeadCard
												lead={l}
												compact
												returning={(counts.get(l.customerKey) ?? 1) > 1}
											/>
											<StatusControl
												lead={l}
												triggerClassName="h-7 bg-card text-xs"
											/>
										</div>
									))
								)}
							</div>
						</section>
					);
				})}
			</div>
		</div>
	);
}
