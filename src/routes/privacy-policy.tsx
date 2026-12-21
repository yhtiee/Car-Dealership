import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "#/components/layout/legal-page";
import { hasGtm, tracking } from "#/lib/analytics";
import { useDealer } from "#/lib/dealer";
import { CONSENT_TEXT } from "#/lib/leads";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";

export const Route = createFileRoute("/privacy-policy")({
	head: () =>
		seo({
			title: "Privacy Policy",
			description:
				"How Auto Royal Auto Sales collects, uses, shares and protects your information, and the choices you have.",
			path: "/privacy-policy",
		}),
	component: PrivacyPolicyPage,
});

/** How long inquiry records are kept when no purchase follows (see "Retention"). */
const LEAD_RETENTION = "24 months after our last contact with you";

function PrivacyPolicyPage() {
	const dealer = useDealer();
	const usesGa = Boolean(tracking.ga4Id);
	const usesMeta = Boolean(tracking.metaPixelId);
	const usesGtm = hasGtm;

	return (
		<LegalPage
			title="Privacy Policy"
			summary={[
				"We collect what you type into our forms, plus limited technical data needed to run and protect the site.",
				"We never ask for your Social Security number, date of birth or bank details through ordinary website forms.",
				"We use your details to answer your inquiry. Marketing emails and texts are optional, off by default and never a condition of buying a vehicle.",
				"You can opt out of marketing at any time, and ask to see, correct or delete your information.",
			]}
		>
			<p>
				This Privacy Policy explains how {site.legalName}, doing business as{" "}
				{dealer.name} (&ldquo;we&rdquo;, &ldquo;us&rdquo;), collects, uses,
				shares and protects personal information through this website,{" "}
				{site.url.replace(/^https?:\/\//, "")}. It applies to information
				collected online. Information you give us in person at the dealership is
				handled under the same principles.
			</p>

			<h2>Information we collect</h2>
			<h3>Information you give us</h3>
			<ul>
				<li>
					<b>Contact, availability, test-drive, offer and quote forms:</b> your
					name, phone number, email address, how you prefer to be contacted,
					your message, and the vehicle or appointment time you&apos;re asking
					about.
				</li>
				<li>
					<b>Financing inquiry:</b> the details above plus optional, general
					information such as a self-described credit range, an intended down
					payment, a monthly budget and whether you have a trade-in. A financing
					inquiry is not a credit application.
				</li>
				<li>
					<b>Trade-in and &ldquo;sell your car&rdquo; forms:</b> your
					vehicle&apos;s VIN, year, make, model, mileage, condition, title
					status, whether there is an outstanding loan (with an approximate
					payoff amount and the lender&apos;s name if you choose to share them),
					photos you upload, and your asking price.
				</li>
				<li>
					<b>Vehicle reservations and purchases:</b> your contact details and
					the vehicle you are buying. If you pay a deposit online, your card is
					processed by our payment processor; we do not see or store your full
					card number.
				</li>
			</ul>
			<h3>What we never collect through ordinary website forms</h3>
			<p>
				Social Security numbers, dates of birth, driver&apos;s license numbers,
				bank account or routing numbers, or other sensitive financial
				information. Our forms reject anything that looks like these numbers. If
				you apply for credit, you will do so through a lender&apos;s or our
				secure credit application system, which has its own privacy notice.
			</p>
			<h3>Information collected automatically</h3>
			<ul>
				<li>
					Basic technical data such as your browser type, device type, the pages
					you came from and marketing campaign tags in the link you followed. We
					store this with your inquiry so we know how you found us.
				</li>
				<li>
					Spam-prevention signals when you submit a form: a Cloudflare Turnstile
					check and a one-way hashed version of your IP address used for rate
					limiting. These are used only to block automated abuse.
				</li>
				<li>
					Cookies and similar technologies described in{" "}
					<a href="#cookies">Cookies and tracking</a> below.
				</li>
			</ul>

			<h2>How we use your information</h2>
			<ul>
				<li>
					To answer your inquiry, arrange test drives and appointments, and
					prepare offers, trade-in values and purchase paperwork.
				</li>
				<li>
					To discuss financing options and, only with your permission, help you
					apply with a lender.
				</li>
				<li>
					To send marketing emails or texts, only if you opted in to them.
				</li>
				<li>
					To operate, secure and improve the website, prevent fraud and spam,
					and keep business records.
				</li>
				<li>
					To comply with law, including dealer recordkeeping requirements.
				</li>
			</ul>

			<h2>How we store and protect it</h2>
			<p>
				Your information is stored with our hosting and database providers in
				the United States. The website uses HTTPS (SSL/TLS) encryption. Customer
				photos are kept in private storage and opened only through short-lived
				links. Access to customer information is limited to authorized
				dealership staff, protected by individual accounts, role-based
				permissions and two-factor verification, and activity is logged. No
				system is perfectly secure, but we use reasonable administrative,
				technical and physical safeguards appropriate to the information we
				hold.
			</p>

			<h2>When we share information</h2>
			<p>We do not sell your personal information. We share it only:</p>
			<ul>
				<li>
					<b>With lenders</b>, when you ask us to help you obtain financing, and
					only the information needed for that purpose. Lenders use it under
					their own privacy notices.
				</li>
				<li>
					<b>With service providers</b> who help us run the dealership and this
					website and are required to protect it: website hosting (Vercel),
					database and file storage (Supabase), email delivery (Resend), spam
					protection (Cloudflare Turnstile), maps (Google Maps), payment
					processing for online deposits, vehicle history providers such as
					CARFAX when you open a report, and our dealer management or customer
					relationship software if we use one.
				</li>
				<li>
					<b>When required by law</b>, to respond to legal process, or to
					protect our rights, our customers or others, and as part of a sale or
					transfer of our business.
				</li>
			</ul>

			<h2 id="cookies">Cookies and tracking</h2>
			<ul>
				<li>
					<b>Essential:</b> a cookie that remembers your light or dark display
					preference, browser storage that remembers how you found us until you
					send an inquiry, and the cookies Cloudflare Turnstile needs to tell
					people from bots.
				</li>
				<li>
					<b>Embedded content:</b> our map is provided by Google Maps and
					vehicle photos may load from image hosting services; these providers
					receive your IP address and may set their own cookies.
				</li>
				{usesGa && (
					<li>
						<b>Google Analytics:</b> with your consent, we use Google Analytics
						to understand how visitors use the site. Learn more in{" "}
						<a
							href="https://policies.google.com/technologies/partner-sites"
							target="_blank"
							rel="noopener noreferrer"
						>
							how Google uses information from sites that use its services
						</a>
						.
					</li>
				)}
				{usesMeta && (
					<li>
						<b>Meta Pixel:</b> with your consent, we use the Meta Pixel to
						measure our Facebook and Instagram ads and show ads to people who
						visited our site.
					</li>
				)}
				{usesGtm && (
					<li>
						<b>Google Tag Manager and Google Analytics:</b> we use Google Tag
						Manager to measure how visitors use the site and how our ads
						perform. Google receives your IP address and may set cookies on your
						device. Learn more in{" "}
						<a
							href="https://policies.google.com/technologies/partner-sites"
							target="_blank"
							rel="noopener noreferrer"
						>
							how Google uses information from sites that use its services
						</a>
						. You can block these cookies in your browser settings.
					</li>
				)}
				{!usesGa && !usesMeta && !usesGtm && (
					<li>
						<b>Analytics and advertising:</b> we do not currently use analytics
						or advertising cookies such as Google Analytics or the Meta Pixel.
						If we add them, we will update this policy and ask for your consent
						before they load.
					</li>
				)}
			</ul>
			{(usesGa || usesMeta) && (
				<p>
					Analytics and advertising cookies load only after you select
					&ldquo;Accept&rdquo; in our cookie banner. You can change your choice
					any time with &ldquo;Cookie settings&rdquo; at the bottom of every
					page, or block cookies in your browser.
				</p>
			)}

			<h2>Your consent to emails, calls and texts</h2>
			<p>
				When you send an inquiry, you agree that we may contact you by phone,
				text or email about that inquiry. Each form also offers separate,
				optional boxes that are unchecked by default:
			</p>
			<ul>
				<li>&ldquo;{CONSENT_TEXT.sms}&rdquo;</li>
				<li>&ldquo;{CONSENT_TEXT.marketingEmail}&rdquo;</li>
				<li>&ldquo;{CONSENT_TEXT.marketingSms}&rdquo;</li>
			</ul>
			<p>
				Consent to marketing is never a condition of purchasing a vehicle or any
				other goods or services. We record the wording you agreed to and when.
			</p>

			<h2>Opting out of marketing</h2>
			<ul>
				<li>Reply STOP to any text message.</li>
				<li>Use the unsubscribe link in any marketing email.</li>
				<li>
					Use our <Link to="/unsubscribe">unsubscribe page</Link>, or email{" "}
					<a href={`mailto:${dealer.email}`}>{dealer.email}</a>
					{dealer.phone ? ` or call ${dealer.phone}` : ""}.
				</li>
			</ul>
			<p>
				We will process your request promptly. We may still contact you about an
				inquiry, appointment or purchase you have with us.
			</p>

			<h2>Retention and deletion</h2>
			<p>
				We keep inquiry records only as long as we need them. If an inquiry does
				not lead to a purchase, we delete or anonymize it no later than{" "}
				{LEAD_RETENTION}, unless you ask us to delete it sooner. Suspected spam
				submissions are deleted after a short review period. Records of vehicle
				sales, trade-ins, purchases and financing are kept for as long as
				federal and Washington State law require dealers to keep them, and are
				then securely deleted.
			</p>

			<h2>Your privacy requests</h2>
			<p>
				You can ask us to tell you what personal information we hold about you,
				correct it, or delete it, subject to records we must keep by law. Email{" "}
				<a href={`mailto:${dealer.email}`}>{dealer.email}</a>
				{dealer.phone ? `, call ${dealer.phone},` : ""} or write to us at the
				address below. We will verify your identity before acting on a request
				and respond within a reasonable time.
			</p>

			<h2>Federal and Washington State privacy requirements</h2>
			<p>
				We handle personal information in line with applicable federal law,
				including the Gramm-Leach-Bliley Act and the FTC&apos;s Privacy and
				Safeguards Rules for consumer financing information, the Telephone
				Consumer Protection Act for calls and texts, and the CAN-SPAM Act for
				marketing email, and with applicable Washington State law, including the
				state&apos;s data breach notification law (RCW 19.255). We do not
				collect consumer health data. If you apply for financing, you will
				receive a separate financial privacy notice before or when your credit
				application is submitted.
			</p>
			<p>
				This website is not directed to children under 13, and we do not
				knowingly collect their personal information.
			</p>

			<h2>Changes to this policy</h2>
			<p>
				We may update this policy from time to time. The &ldquo;Last
				updated&rdquo; date at the top shows when it last changed.
			</p>

			<h2>Contact us</h2>
			<p>
				{dealer.name}
				<br />
				{dealer.fullAddress}
				<br />
				{dealer.phone && (
					<>
						{dealer.phone}
						<br />
					</>
				)}
				<a href={`mailto:${dealer.email}`}>{dealer.email}</a>
				<br />
				Washington Dealer License #{dealer.dealerLicence}
			</p>
		</LegalPage>
	);
}
