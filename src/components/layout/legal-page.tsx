import { Link } from "@tanstack/react-router";
import { Check, Info } from "lucide-react";
import type * as React from "react";
import { LEGAL_UPDATED, legalNav } from "#/lib/site";
import { Breadcrumbs } from "./page-header";

/**
 * Legal template (approved idea: "readable"): plain-English summary first, last-updated date,
 * comfortable reading width, sticky page list. Final wording comes from the client's counsel (PRD LG-05).
 */
export function LegalPage({
	title,
	summary,
	updated = LEGAL_UPDATED,
	children,
}: {
	title: string;
	summary: string[];
	updated?: string;
	children: React.ReactNode;
}) {
	return (
		<>
			<section className="pt-[calc(var(--hdr-h)+28px)] pb-10 lg:pt-[calc(var(--hdr-h)+44px)] lg:pb-14">
				<div className="container-page">
					<Breadcrumbs items={[{ label: "Home", to: "/" }, { label: title }]} />
					<h1 className="mt-5 font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(40px,5vw,72px)]">
						{title}
					</h1>
					<p className="mt-4 text-sm text-muted-foreground">
						Last updated {updated}
					</p>
				</div>
			</section>
			<div className="container-page grid gap-10 pb-24 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-16">
				<nav
					aria-label="Legal pages"
					className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:sticky lg:top-[calc(var(--hdr-h)+24px)] lg:mx-0 lg:grid lg:px-0"
				>
					{legalNav.map((n) => (
						<Link
							key={n.to}
							to={n.to}
							className="flex-none rounded-md px-4 py-2.5 text-[15px] font-medium text-text-2 hover:bg-hover hover:text-foreground lg:rounded-md"
							activeProps={{
								className: "bg-foreground !text-background hover:bg-foreground",
								"aria-current": "page",
							}}
						>
							{n.label}
						</Link>
					))}
				</nav>
				<article className="max-w-[68ch]">
					<div className="rounded-2xl border bg-card p-6 shadow-card sm:p-8">
						<p className="kicker">In short</p>
						<ul className="mt-4 grid gap-3">
							{summary.map((s) => (
								<li key={s} className="flex gap-3 text-[17px] leading-snug">
									<Check className="mt-1 size-4 flex-none text-brand" /> {s}
								</li>
							))}
						</ul>
					</div>
					<div className="mt-12 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_li]:leading-[1.75] [&_li]:text-text-2 [&_p]:leading-[1.75] [&_p]:text-text-2 [&_p+p]:mt-4 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-1.5 [&_ul]:pl-5">
						{children}
					</div>
					{/* <p className="mt-12 flex items-start gap-3 rounded-2xl border border-dashed border-warning px-4 py-3.5 text-sm text-warning">
						<Info className="mt-0.5 size-[18px] flex-none" />
						Template only. Final wording must be written or approved by the
						client's legal counsel before launch.
					</p> */}
				</article>
			</div>
		</>
	);
}
