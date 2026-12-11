import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { seo } from "#/lib/seo";

export const Route = createFileRoute("/privacy-policy")({
	head: () =>
		seo({
			title: "Privacy Policy",
			description: "What we collect, why, and the choices you have.",
			path: "/privacy-policy",
		}),
	component: () => (
		<LegalPage
			title="Privacy Policy"
			summary={[
				"We only collect what you type into our forms, plus basic site analytics.",
				"We never ask for your SSN, date of birth or bank details on this website.",
				"We use your details only to reply to you, and text you only if you opt in.",
				"Ask us any time to see or delete your information.",
			]}
		>
			<p>
				This policy explains what we collect when you use this website, why, and
				the choices you have.
			</p>
			<h2>What we collect</h2>
			<ul>
				<li>
					Details you give us in forms: name, phone, email, vehicle interest,
					trade-in details and photos.
				</li>
				<li>
					Basic usage data through analytics and, with your consent, advertising
					cookies (Google Analytics, Meta Pixel).
				</li>
				<li>
					Technical spam-prevention signals (Cloudflare Turnstile verification
					and hashed IP rate-limit checks) when you submit a form, used solely
					to block automated abuse and not for advertising or cross-site
					tracking.
				</li>
			</ul>
			<h2>What we never collect on this website</h2>
			<p>
				Social Security numbers, dates of birth, bank account details or other
				sensitive financial information. Credit applications are handled only by
				our approved lending partner's secure application.
			</p>
			<h2>How we use it</h2>
			<ul>
				<li>To reply to your enquiry and arrange test drives or offers.</li>
				<li>To send texts only if you opted in (reply STOP to opt out).</li>
				<li>To improve the website.</li>
			</ul>
			<h2>Your choices</h2>
			<p>
				Contact [privacy email] to access or delete your information. Lead data
				is kept for [24 months].
			</p>
		</LegalPage>
	),
});
