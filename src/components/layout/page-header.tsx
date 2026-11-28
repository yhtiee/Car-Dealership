import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type * as React from "react";

export interface Crumb {
	label: string;
	to?: string;
	search?: Record<string, string>;
}

export function Breadcrumbs({
	items,
	className,
}: {
	items: Crumb[];
	className?: string;
}) {
	return (
		<nav
			aria-label="Breadcrumb"
			className={cn(
				"flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground",
				className,
			)}
		>
			{items.map((c, i) => (
				<span key={c.label} className="inline-flex items-center gap-1.5">
					{i > 0 && (
						<ChevronRight className="size-3.5 opacity-60" aria-hidden />
					)}
					{c.to ? (
						<Link to={c.to} search={c.search} className="hover:text-foreground">
							{c.label}
						</Link>
					) : (
						<span aria-current="page" className="font-medium text-foreground">
							{c.label}
						</span>
					)}
				</span>
			))}
		</nav>
	);
}

/** Inner-page header with a soft cobalt wash (PRD §5). */
export function PageHeader({
	title,
	highlight,
	lead,
	crumbs,
	children,
}: {
	title: string;
	highlight?: string;
	lead?: React.ReactNode;
	crumbs?: Crumb[];
	children?: React.ReactNode;
}) {
	return (
		<section className="relative isolate pt-[calc(var(--hdr-h)+40px)] pb-8 lg:pt-[calc(var(--hdr-h)+64px)] lg:pb-12">
			<div
				aria-hidden
				className="absolute inset-0 -z-10 bg-[radial-gradient(60%_80%_at_85%_0%,var(--brand-soft),transparent_70%)]"
			/>
			<div className="container-page">
				{crumbs && (
					<Breadcrumbs items={[{ label: "Home", to: "/" }, ...crumbs]} />
				)}
				<h1 className="mt-3.5 font-semibold leading-[0.98] tracking-[-0.045em] text-[clamp(40px,5.4vw,76px)]">
					{title}
					{highlight && <span className="text-brand"> {highlight}</span>}
				</h1>
				{lead && <p className="lead mt-4 max-w-[52ch]">{lead}</p>}
				{children}
			</div>
		</section>
	);
}

export function SectionHeading({
	kicker,
	title,
	action,
	id,
	className,
}: {
	kicker: string;
	title: string;
	action?: React.ReactNode;
	id?: string;
	className?: string;
}) {
	return (
		<div className={cn("mb-8 flex items-end justify-between gap-6", className)}>
			<div>
				<p className="kicker mb-3.5">{kicker}</p>
				<h2 id={id} className="h-section">
					{title}
				</h2>
			</div>
			{action && <div className="hidden md:block">{action}</div>}
		</div>
	);
}
