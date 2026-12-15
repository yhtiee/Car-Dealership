import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { useDealer } from "#/lib/dealer";
import { ESTIMATE_ASSUMPTIONS } from "#/lib/finance";
import { seo } from "#/lib/seo";
import { disclosures } from "#/lib/site";

export const Route = createFileRoute("/disclosures")({
	head: () =>
		seo({
			title: "Pricing, Financing & Vehicle Disclosures",
			description:
				"Pricing, financing, payment estimate, vehicle history and warranty disclosures for Auto Royal Auto Sales in Everett, WA.",
			path: "/disclosures",
		}),
	component: DisclosuresPage,
});

function DisclosuresPage() {
	const dealer = useDealer();
	return (
		<LegalPage
			title="Disclosures"
			summary={[
				"Prices exclude sales tax, title, registration and licensing fees, and a negotiable documentary service fee of up to $200.",
				"Financing is subject to credit approval and is not guaranteed.",
				"Monthly payments shown are illustrative estimates, not offers of credit.",
				"Warranty coverage, if any, is stated on each vehicle's FTC Buyers Guide.",
			]}
		>
			<h2>Pricing</h2>
			<p>{disclosures.pricing}</p>
			<p>
				Promotional offers apply only until the expiry date shown with the offer
				and are subject to the conditions stated with it.
			</p>

			<h2>Financing</h2>
			<p>{disclosures.financing}</p>
			<p>
				You are always welcome to arrange financing through your own bank or
				credit union. A financing inquiry on this website is not a credit
				application, and we never ask for your Social Security number or bank
				account details through ordinary website forms.
			</p>

			<h2>Payment estimates</h2>
			<p>{disclosures.paymentEstimate}</p>
			<p>{ESTIMATE_ASSUMPTIONS.replace(/^\*/, "")}</p>
			<p>
				The <Link to="/financing">payment calculator</Link> lets you change the
				down payment, APR and loan term to see how each affects the estimate.
			</p>

			<h2>Vehicle history and warranty</h2>
			<p>{disclosures.vehicleInfo}</p>

			<h2>Trade-ins and vehicles we buy</h2>
			<p>{disclosures.preliminaryOffer}</p>

			<h2>Dealer license</h2>
			<p>
				{dealer.name}, {dealer.fullAddress}. Washington Dealer License #
				{dealer.dealerLicence}.
			</p>
		</LegalPage>
	);
}
