import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";

export const Route = createFileRoute("/accessibility")({
	head: () =>
		seo({
			title: "Accessibility Statement",
			description: "Our commitment to an accessible website.",
			path: "/accessibility",
		}),
	component: () => (
		<LegalPage
			title="Accessibility"
			summary={[
				"We aim to meet WCAG 2.2 Level AA.",
				"If anything is hard to use, call or email and we will help directly.",
			]}
		>
			<p>
				We aim to meet WCAG 2.2 Level AA. If anything on this site is hard to
				use,{" "}
				{site.phone
					? `call ${site.phone}`
					: "send us a message on our contact page"}{" "}
				or email {site.email} and we'll help directly and fix the issue.
			</p>
		</LegalPage>
	),
});
