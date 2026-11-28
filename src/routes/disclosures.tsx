import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";

export const Route = createFileRoute("/disclosures")({
	head: () =>
		seo({
			title: "Pricing, Financing & Vehicle Disclosures",
			description:
				"Pricing, payment estimate and vehicle information disclosures.",
			path: "/disclosures",
		}),
	component: () => (
		<LegalPage
			title="Disclosures"
			summary={[
				"Prices exclude tax, title, licence and the documentary service fee.",
				"Monthly payments shown are estimates, not offers of credit.",
				"History reports come from a third party and may not include every event.",
				"Used cars are sold as-is unless a written warranty is provided.",
			]}
		>
			<h2>Pricing</h2>
			<p>
				Advertised prices exclude sales tax, title, licence and a documentary
				service fee of up to ${site.docFeeMax}, as permitted under Washington
				law.
			</p>
			<h2>Payment estimates</h2>
			<p>
				Monthly payment examples are for illustration only and are not an offer
				of credit. Actual rates and terms depend on credit approval, lender,
				vehicle, term, taxes and fees.
			</p>
			<h2>Vehicle information</h2>
			<p>
				Specifications are partly obtained from VIN decoding services. Vehicle
				history reports are provided by a third party and may not include every
				event. Used vehicles are sold as-is unless a written warranty is
				provided; the FTC Buyers Guide displayed on each vehicle forms part of
				the sales contract.
			</p>
			<h2>Dealer license</h2>
			<p>Washington Dealer License #{site.dealerLicence}.</p>
		</LegalPage>
	),
});
