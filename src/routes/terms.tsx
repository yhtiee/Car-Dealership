import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";

export const Route = createFileRoute("/terms")({
	head: () =>
		seo({
			title: "Terms of Use",
			description: "Terms for using this website.",
			path: "/terms",
		}),
	component: () => (
		<LegalPage
			title="Terms of Use"
			summary={[
				"Vehicle details are provided in good faith; please verify before you buy.",
				"Prices and availability can change without notice.",
				"Content on this site belongs to the dealership.",
			]}
		>
			<p>
				By using this website you agree to these terms. Vehicle information is
				provided in good faith but may contain errors; please verify details
				before purchase.
			</p>
			<p>
				Prices and availability can change without notice. All content is owned
				by {site.legalName}.
			</p>
		</LegalPage>
	),
});
