import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { useDealer } from "#/lib/dealer";
import { seo } from "#/lib/seo";
import { disclosures, site } from "#/lib/site";

export const Route = createFileRoute("/terms")({
	head: () =>
		seo({
			title: "Terms of Use",
			description:
				"Terms for using the Auto Royal Auto Sales website in Everett, WA.",
			path: "/terms",
		}),
	component: TermsPage,
});

function TermsPage() {
	const dealer = useDealer();
	return (
		<LegalPage
			title="Terms of Use"
			summary={[
				"Vehicle information comes partly from third parties: please inspect and verify before you buy.",
				"Prices exclude tax, title, registration, licensing and a negotiable documentary service fee.",
				"Website estimates and preliminary offers are not binding offers or credit approvals.",
				"Nothing on this site limits rights you have under applicable law.",
			]}
		>
			<p>
				These Terms of Use apply to your use of this website, operated by{" "}
				{site.legalName}, doing business as {dealer.name}, a licensed motor
				vehicle dealer in Everett, Washington (Washington Dealer License #
				{dealer.dealerLicence}). By using the website you agree to these terms.
				If you do not agree, please do not use the website.
			</p>

			<h2>Vehicle information</h2>
			<p>{disclosures.vehicleInfo}</p>
			<p>
				Photos may show equipment that differs from the vehicle for sale, and a
				vehicle may be sold before the website is updated. Please contact us to
				confirm availability, equipment and mileage before you visit.
			</p>

			<h2>Prices, fees and promotions</h2>
			<p>{disclosures.pricing}</p>
			<p>
				Promotional offers apply only until the stated expiry date and are
				subject to the conditions shown with them. If we find an error in a
				listing, we will correct it and tell you before you complete a purchase.
				The final terms of any sale are those in the signed purchase documents.
			</p>

			<h2>Financing and payment estimates</h2>
			<p>{disclosures.financing}</p>
			<p>{disclosures.paymentEstimate}</p>

			<h2>Trade-ins and vehicles we buy</h2>
			<p>{disclosures.preliminaryOffer}</p>

			<h2>Online reservations and deposits</h2>
			<p>
				Where online vehicle reservations are offered, the deposit amount, how
				long the vehicle is held and refund terms are shown before you pay and
				in your confirmation.
			</p>

			<h2>Your use of the website</h2>
			<p>
				Please use the website only for lawful purposes. Do not attempt to
				interfere with its operation, submit false information, scrape it in
				bulk or send automated form submissions. Do not send Social Security
				numbers, bank account numbers or other sensitive financial information
				through ordinary website forms.
			</p>

			<h2>Content and trademarks</h2>
			<p>
				Website text, design and our logo belong to {site.legalName} or our
				licensors. Vehicle manufacturer names and logos belong to their owners
				and are used only to describe vehicles.
			</p>

			<h2>Links to other websites</h2>
			<p>
				Links to third-party sites, such as vehicle history reports, lenders or
				maps, are provided for convenience. We are not responsible for their
				content or privacy practices.
			</p>

			<h2>Privacy</h2>
			<p>
				Our <Link to="/privacy-policy">Privacy Policy</Link> explains how we
				handle your information.
			</p>

			<h2>Your rights under law</h2>
			<p>
				Nothing in these terms limits any rights you have under applicable
				federal or Washington State law, including consumer protection and
				warranty laws. To the extent permitted by law, the website is provided
				&ldquo;as available&rdquo;, and we are not liable for indirect or
				consequential losses arising from your use of it.
			</p>

			<h2>Governing law and changes</h2>
			<p>
				These terms are governed by the laws of the State of Washington. We may
				update them from time to time; the &ldquo;Last updated&rdquo; date shows
				the latest version.
			</p>

			<h2>Contact</h2>
			<p>
				{dealer.name}, {dealer.fullAddress}.{" "}
				{dealer.phone ? `${dealer.phone} · ` : ""}
				<a href={`mailto:${dealer.email}`}>{dealer.email}</a>
			</p>
		</LegalPage>
	);
}
