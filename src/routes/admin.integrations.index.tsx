import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CreditCard, Database, Landmark, Rss } from "lucide-react";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "#/components/ui/card";

export const Route = createFileRoute("/admin/integrations/")({
	staticData: { isAdmin: true },
	head: () => ({
		meta: [
			{ title: "Integrations — Auto Royal Admin" },
			{ name: "robots", content: "noindex, nofollow" },
		],
	}),
	component: AdminIntegrationsHubPage,
});

function AdminIntegrationsHubPage() {
	return (
		<div className="space-y-6">
			<div>
				<h1 className="text-2xl font-semibold tracking-tight">Integrations</h1>
				<p className="mt-1 text-sm text-muted-foreground">
					Connect payment deposits, lenders, marketplace feeds and DMS sync.
				</p>
			</div>

			<div className="grid gap-4 md:grid-cols-2">
				<Link to="/admin/integrations/financing" className="group block">
					<Card className="h-full transition-colors group-hover:border-foreground/40">
						<CardHeader>
							<div className="flex items-center justify-between">
								<Landmark className="size-5 text-brand" />
								<ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
							</div>
							<CardTitle className="mt-2 text-base">
								Financing Providers
							</CardTitle>
							<CardDescription>
								Multi-lender portal links & embeds (RouteOne, Dealertrack,
								700Credit, CUDL, credit unions) gated by PRD FS-04 compliance.
							</CardDescription>
						</CardHeader>
					</Card>
				</Link>

				<Link to="/admin/reservations" className="group block">
					<Card className="h-full transition-colors group-hover:border-foreground/40">
						<CardHeader>
							<div className="flex items-center justify-between">
								<CreditCard className="size-5 text-brand" />
								<ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
							</div>
							<CardTitle className="mt-2 text-base">
								Stripe Reservations & Deposits
							</CardTitle>
							<CardDescription>
								Online refundable vehicle holds via Stripe Checkout, automatic
								expiry and one-click refunds.
							</CardDescription>
						</CardHeader>
					</Card>
				</Link>

				<Link to="/admin/integrations/feeds" className="group block">
					<Card className="h-full transition-colors group-hover:border-foreground/40">
						<CardHeader>
							<div className="flex items-center justify-between">
								<Rss className="size-5 text-brand" />
								<ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
							</div>
							<CardTitle className="mt-2 text-base">
								Marketplace Inventory Feeds
							</CardTitle>
							<CardDescription>
								Google free vehicle listings, CarGurus free listing and public
								CSV/JSON feeds, plus paid marketplace options.
							</CardDescription>
						</CardHeader>
					</Card>
				</Link>

				<Link to="/admin/integrations/dms" className="group block">
					<Card className="h-full transition-colors group-hover:border-foreground/40">
						<CardHeader>
							<div className="flex items-center justify-between">
								<Database className="size-5 text-brand" />
								<ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
							</div>
							<CardTitle className="mt-2 text-base">
								DMS Inventory Sync
							</CardTitle>
							<CardDescription>
								CSV upload wizard, scheduled CSV URL pull and webhook sync with
								field-ownership protection.
							</CardDescription>
						</CardHeader>
					</Card>
				</Link>
			</div>
		</div>
	);
}
