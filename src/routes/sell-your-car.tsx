import { createFileRoute } from "@tanstack/react-router";
import { SellTradePage } from "#/components/sell/sell-trade-page";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/sell-your-car")({
	head: () =>
		seo({
			title: "Sell Your Car in Everett, WA",
			description:
				"Sell your car in Everett, WA. Get a preliminary, no-obligation offer, usually within one business day. Tell us about it and add photos.",
			path: "/sell-your-car",
		}),
	component: () => <SellTradePage mode="sell" />,
});
