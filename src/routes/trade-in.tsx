import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SellTradePage } from "#/components/sell/sell-trade-page";
import { seo } from "#/lib/seo";
import { getTradeTargets } from "#/server/inventory.functions";

export const Route = createFileRoute("/trade-in")({
	// ?stock=STK1042 preselects the car they want (links from vehicle pages).
	validateSearch: z.object({
		stock: z.string().max(20).optional().catch(undefined),
	}),
	loader: () => getTradeTargets(),
	head: () =>
		seo({
			title: "Trade In Your Car in Everett, WA",
			description:
				"Get a trade-in value and put it toward your next car. Fast, fair and no obligation.",
			path: "/trade-in",
		}),
	component: TradeInPage,
});

function TradeInPage() {
	const vehicles = Route.useLoaderData();
	const { stock } = Route.useSearch();
	return (
		<SellTradePage mode="trade" vehicles={vehicles} initialStock={stock} />
	);
}
