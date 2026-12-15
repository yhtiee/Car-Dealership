import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Button } from "#/components/ui/button";
import { useDealer } from "#/lib/dealer";
import { money } from "#/lib/format";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getReservationReceiptFn } from "#/server/reservations.functions";

export const Route = createFileRoute("/reservation/$reference")({
	validateSearch: z.object({
		token: z.string().optional().catch(undefined),
	}),
	loaderDeps: ({ search }) => ({ token: search.token ?? "" }),
	loader: async ({ params, deps }) => {
		if (!deps.token) return null;
		return getReservationReceiptFn({
			data: { reference: params.reference, token: deps.token },
		});
	},
	head: ({ params }) =>
		seo({
			title: `Reservation ${params.reference} | ${site.name}`,
			description: "Vehicle reservation confirmation and deposit summary.",
			path: `/reservation/${params.reference}`,
		}),
	component: ReservationReceiptPage,
});

function ReservationReceiptPage() {
	const dealer = useDealer();
	const data = Route.useLoaderData();

	if (!data) {
		return (
			<section className="container-page grid min-h-[70svh] place-content-center justify-items-center gap-4 pt-[var(--hdr-h)] text-center">
				<h1 className="h-section">Reservation not found</h1>
				<p className="lead max-w-[44ch]">
					This confirmation link is invalid or incomplete. Check your email
					receipt or call {dealer.phone ?? "us"} for assistance.
				</p>
				<Button asChild>
					<Link to="/inventory">Browse inventory</Link>
				</Button>
			</section>
		);
	}

	const isConfirmed = data.status === "active" || data.status === "converted";

	return (
		<section className="pt-[calc(var(--hdr-h)+32px)] pb-24">
			<div className="container-page max-w-2xl">
				<div className="rounded-3xl border bg-card p-6 shadow-card sm:p-10 space-y-6">
					<div className="flex items-start gap-3">
						{isConfirmed ? (
							<CheckCircle2 className="mt-1 size-7 shrink-0 text-emerald-500" />
						) : (
							<Clock className="mt-1 size-7 shrink-0 text-brand" />
						)}
						<div>
							<p className="kicker">Reservation {data.reference}</p>
							<h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
								{data.status === "active"
									? "Your vehicle is reserved."
									: data.status === "pending_payment"
										? "Confirming your deposit..."
										: data.status === "refunded"
											? "Deposit refunded"
											: `Status: ${data.status}`}
							</h1>
						</div>
					</div>

					<div className="rounded-2xl border bg-muted/30 p-5 space-y-2 text-sm">
						<div className="flex justify-between gap-4">
							<span className="text-muted-foreground">Vehicle</span>
							<span className="font-semibold text-right">
								{data.vehicle.title}
							</span>
						</div>
						<div className="flex justify-between gap-4">
							<span className="text-muted-foreground">Stock #</span>
							<span className="font-mono">{data.vehicle.stock}</span>
						</div>
						<div className="flex justify-between gap-4">
							<span className="text-muted-foreground">Deposit amount</span>
							<span className="font-semibold">
								{money(data.amountCents / 100)}
							</span>
						</div>
						{data.holdExpiresAt && (
							<div className="flex justify-between gap-4">
								<span className="text-muted-foreground">Reserved until</span>
								<span className="font-medium">
									{new Date(data.holdExpiresAt).toLocaleString()}
								</span>
							</div>
						)}
					</div>

					{data.policy.policySummary && (
						<p className="flex items-start gap-2 text-xs text-muted-foreground">
							<ShieldCheck className="mt-0.5 size-4 shrink-0" />
							<span>{data.policy.policySummary}</span>
						</p>
					)}

					<div className="flex flex-wrap gap-3 pt-2">
						{data.vehicle.slug && (
							<Button asChild variant="outline">
								<Link to="/vehicle/$slug" params={{ slug: data.vehicle.slug }}>
									View vehicle listing
								</Link>
							</Button>
						)}
						<Button asChild>
							<Link to="/contact">Contact dealership</Link>
						</Button>
					</div>
				</div>
			</div>
		</section>
	);
}
