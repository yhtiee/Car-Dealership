import { cn } from "cn";
import { useEffect, useMemo, useState } from "react";
import type { BlogHeading } from "#/lib/blog/markdown";

/** "On this page" list of H2 sections; highlights the one being read. */
export function TableOfContents({
	headings,
	className,
}: {
	headings: BlogHeading[];
	className?: string;
}) {
	const items = useMemo(
		() => headings.filter((h) => h.level === 2),
		[headings],
	);
	const [active, setActive] = useState<string | null>(null);

	useEffect(() => {
		const els = items
			.map((h) => document.getElementById(h.id))
			.filter((el): el is HTMLElement => Boolean(el));
		if (els.length === 0) return;
		const observer = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((e) => e.isIntersecting)
					.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
				if (visible[0]) setActive(visible[0].target.id);
			},
			{ rootMargin: "-96px 0px -65% 0px" },
		);
		for (const el of els) observer.observe(el);
		return () => observer.disconnect();
	}, [items]);

	if (items.length < 2) return null;
	return (
		<nav aria-label="On this page" className={className}>
			<p className="kicker mb-3">On this page</p>
			<ol className="space-y-1 border-l text-sm">
				{items.map((h) => (
					<li key={h.id}>
						<a
							href={`#${h.id}`}
							className={cn(
								"-ml-px block border-l-2 py-1 pl-3 leading-snug transition-colors",
								active === h.id
									? "border-primary font-medium text-foreground"
									: "border-transparent text-muted-foreground hover:text-foreground",
							)}
						>
							{h.text}
						</a>
					</li>
				))}
			</ol>
		</nav>
	);
}
