import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { useDealer } from "#/lib/dealer";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/accessibility")({
	head: () =>
		seo({
			title: "Accessibility Statement",
			description:
				"Our commitment to an accessible website for everyone, and how to reach us if anything is hard to use.",
			path: "/accessibility",
		}),
	component: AccessibilityPage,
});

function AccessibilityPage() {
	const dealer = useDealer();
	return (
		<LegalPage
			title="Accessibility"
			summary={[
				"We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2, Level AA.",
				"If anything is hard to use, call or email us and we'll help directly.",
			]}
		>
			<p>
				{dealer.name} wants everyone to be able to shop for a vehicle, ask a
				question or arrange a visit on this website, including people who use
				assistive technology.
			</p>

			<h2>What we do</h2>
			<ul>
				<li>
					Design to WCAG 2.2 Level AA: readable text contrast in light and dark
					modes, visible focus outlines and full keyboard navigation.
				</li>
				<li>
					Label form fields, describe errors in words and keep forms short, one
					step at a time.
				</li>
				<li>Provide text alternatives for meaningful images.</li>
				<li>
					Respect your device&apos;s &ldquo;reduce motion&rdquo; setting by
					turning off non-essential animation.
				</li>
				<li>Work on phones, tablets and desktops, and at 200% zoom.</li>
			</ul>

			<h2>Known limitations</h2>
			<p>
				Some content comes from third parties, such as embedded maps, vehicle
				history reports and lender applications, and may not fully meet these
				standards. We will help you get the same information another way.
			</p>

			<h2>Need help or found a problem?</h2>
			<p>
				If any part of this website is hard to use,{" "}
				{dealer.phone ? (
					<>
						call us at <a href={`tel:${dealer.tel}`}>{dealer.phone}</a> or{" "}
					</>
				) : null}
				email <a href={`mailto:${dealer.email}`}>{dealer.email}</a>. Tell us the
				page and the problem, and we&apos;ll help you directly and work to fix
				it. You can also visit us at {dealer.fullAddress}.
			</p>
		</LegalPage>
	);
}
