import { Link } from "@tanstack/react-router";
import { Facebook, Instagram, Youtube } from "lucide-react";
import type * as React from "react";
import { CookieSettingsLink } from "#/components/common/cookie-consent";
import { useDealer } from "#/lib/dealer";
import { hoursSummary } from "#/lib/hours";
import { disclosures, legalNav, site } from "#/lib/site";
import { Brand } from "./site-header";

function TikTok(props: React.SVGProps<SVGSVGElement>) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			role="img"
			aria-label="TikTok"
			strokeWidth={1.75}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
			{...props}
		>
			<path d="M9 12a4 4 0 1 0 4 4V3c.4 2.6 2.4 4.6 5 5" />
		</svg>
	);
}

/** Only profiles with a real URL are shown. */
const SOCIAL = [
	{ href: site.social.facebook, label: "Facebook", Icon: Facebook },
	{ href: site.social.instagram, label: "Instagram", Icon: Instagram },
	{ href: site.social.tiktok, label: "TikTok", Icon: TikTok },
	{ href: site.social.youtube, label: "YouTube", Icon: Youtube },
].filter((s) => /^https?:\/\//.test(s.href));

const linkCls = "text-[15px] text-text-2 transition-colors hover:text-brand";

/** Footer is always a dark island (anchors the page in both themes). */
export function SiteFooter() {
	const dealer = useDealer();
	return (
		<footer className="force-dark border-t bg-surface-deep pt-16 pb-34 lg:pb-12">
			<div className="container-page">
				<div className="grid gap-10 lg:grid-cols-[2fr_1fr_1fr_1fr]">
					<div>
						<Brand />
						<p className="mt-3 text-sm font-medium text-brand">{site.slogan}</p>
						<address className="mt-3 text-[15px] not-italic leading-7 text-text-2">
							{dealer.fullAddress}
							<br />
							{dealer.tel && dealer.phone && (
								<>
									<a href={`tel:${dealer.tel}`}>{dealer.phone}</a> ·{" "}
								</>
							)}
							<a href={`mailto:${dealer.email}`}>{dealer.email}</a>
							<br />
							<span className="text-[14px]">{hoursSummary(dealer.hours)}</span>
						</address>
						{SOCIAL.length > 0 && (
							<div className="mt-5 flex gap-2">
								{SOCIAL.map(({ href, label, Icon }) => (
									<a
										key={label}
										href={href}
										target="_blank"
										rel="noopener noreferrer"
										aria-label={`${label} (opens in new tab)`}
										className="grid size-11 place-items-center rounded-full border border-border-strong transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
									>
										<Icon className="size-[18px]" />
									</a>
								))}
							</div>
						)}
						{site.googleBusinessUrl && (
							<a
								href={site.googleBusinessUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="mt-4 inline-block text-sm font-medium text-text-2 hover:text-brand"
							>
								Find us on Google
							</a>
						)}
					</div>
					<FooterCol title="Inventory">
						<Link to="/inventory" className={linkCls}>
							All vehicles
						</Link>
						<Link
							to="/inventory"
							search={{ category: "economy" }}
							className={linkCls}
						>
							Economy
						</Link>
						<Link
							to="/inventory"
							search={{ category: "premium" }}
							className={linkCls}
						>
							Premium
						</Link>
						<Link
							to="/inventory"
							search={{ category: "suv" }}
							className={linkCls}
						>
							SUVs
						</Link>
						<Link
							to="/inventory"
							search={{ category: "truck" }}
							className={linkCls}
						>
							Trucks
						</Link>
					</FooterCol>
					<FooterCol title="Services">
						<Link to="/financing" className={linkCls}>
							Financing
						</Link>
						<Link to="/sell-your-car" className={linkCls}>
							Sell your car
						</Link>
						<Link to="/trade-in" className={linkCls}>
							Trade in
						</Link>
						<Link to="/contact" className={linkCls}>
							Find me a car
						</Link>
					</FooterCol>
					<FooterCol title="Dealership">
						<Link to="/about" className={linkCls}>
							About us
						</Link>
						<Link to="/blog" className={linkCls}>
							Blog
						</Link>
						<Link to="/contact" className={linkCls}>
							Contact &amp; hours
						</Link>
					</FooterCol>
				</div>
				<div className="mt-12 grid gap-3.5 border-t pt-6 text-[13px] leading-relaxed text-muted-foreground">
					<nav
						aria-label="Legal"
						className="flex flex-wrap gap-x-5 gap-y-2 font-medium text-text-2"
					>
						{legalNav.map((n) => (
							<Link key={n.to} to={n.to} className="hover:text-brand">
								{n.label}
							</Link>
						))}
						<Link to="/unsubscribe" className="hover:text-brand">
							Unsubscribe
						</Link>
						<CookieSettingsLink className="cursor-pointer hover:text-brand" />
					</nav>
					<p className="max-w-[110ch]">{disclosures.pricing}</p>
					<p>
						© {new Date().getFullYear()} {site.legalName}. Washington Dealer
						License #{dealer.dealerLicence}.
					</p>
				</div>
			</div>
		</footer>
	);
}

function FooterCol({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<div>
			<h2 className="mb-3.5 text-[13px] font-semibold text-muted-foreground">
				{title}
			</h2>
			<div className="grid gap-2.5">{children}</div>
		</div>
	);
}
