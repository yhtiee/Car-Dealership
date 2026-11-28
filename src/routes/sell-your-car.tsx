import { createFileRoute } from "@tanstack/react-router";
import { SellTradePage } from "#/components/sell/sell-trade-page";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/sell-your-car")({
	head: () =>
		seo({
			title: "Sell Your Car in Everett, WA",
			description:
				"Get a real offer on your car, usually within one business day. Tell us about it, add photos and get a no-obligation number.",
			path: "/sell-your-car",
		}),
	component: () => <SellTradePage mode="sell" />,
});
