import { cn } from "cn";
import { Fragment, type ReactNode, useMemo } from "react";
import {
	type Block,
	type Inline,
	parseMarkdown,
	safeHref,
	safeImageSrc,
} from "#/lib/blog/markdown";
import { site } from "#/lib/site";
import type { BlogImageMeta } from "#/types/blog";

interface RenderOptions {
	imageOrigins: readonly string[];
	imageMeta: Record<string, BlogImageMeta>;
}

const SITE_ORIGIN = new URL(site.url).origin;

function isExternal(href: string): boolean {
	if (!/^https?:/i.test(href)) return false;
	try {
		const host = new URL(href).hostname.replace(/^www\./, "");
		return host !== new URL(SITE_ORIGIN).hostname.replace(/^www\./, "");
	} catch {
		return true;
	}
}

function renderInlines(nodes: Inline[], opts: RenderOptions): ReactNode[] {
	return nodes.map((n, i) => {
		const key = `${n.type}-${i}`;
		switch (n.type) {
			case "text":
				return <Fragment key={key}>{n.value}</Fragment>;
			case "strong":
				return <strong key={key}>{renderInlines(n.children, opts)}</strong>;
			case "em":
				return <em key={key}>{renderInlines(n.children, opts)}</em>;
			case "code":
				return <code key={key}>{n.value}</code>;
			case "link": {
				const href = safeHref(n.href);
				const children = renderInlines(n.children, opts);
				if (!href) return <Fragment key={key}>{children}</Fragment>;
				return isExternal(href) ? (
					<a key={key} href={href} target="_blank" rel="noopener noreferrer">
						{children}
					</a>
				) : (
					<a key={key} href={href}>
						{children}
					</a>
				);
			}
			case "image": {
				const src = safeImageSrc(n.src, opts.imageOrigins);
				if (!src) return <Fragment key={key}>{n.alt}</Fragment>;
				const meta = opts.imageMeta[n.src];
				return (
					<img
						key={key}
						src={src}
						alt={n.alt}
						width={meta?.width ?? undefined}
						height={meta?.height ?? undefined}
						loading="lazy"
						decoding="async"
						className="h-auto max-w-full rounded-xl"
					/>
				);
			}
			default:
				return null;
		}
	});
}

function renderBlock(b: Block, i: number, opts: RenderOptions): ReactNode {
	const key = `${b.type}-${i}`;
	switch (b.type) {
		case "heading": {
			const children = renderInlines(b.children, opts);
			if (b.level === 2)
				return (
					<h2 key={key} id={b.id} className="scroll-mt-28">
						{children}
					</h2>
				);
			if (b.level === 3)
				return (
					<h3 key={key} id={b.id} className="scroll-mt-28">
						{children}
					</h3>
				);
			return (
				<h4 key={key} id={b.id} className="scroll-mt-28">
					{children}
				</h4>
			);
		}
		case "paragraph":
			return <p key={key}>{renderInlines(b.children, opts)}</p>;
		case "list": {
			const items = b.items.map((item, j) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: list items have no stable id
				<li key={j}>{renderInlines(item, opts)}</li>
			));
			return b.ordered ? (
				<ol key={key} start={b.start !== 1 ? b.start : undefined}>
					{items}
				</ol>
			) : (
				<ul key={key}>{items}</ul>
			);
		}
		case "blockquote":
			return (
				<blockquote key={key}>
					{b.paragraphs.map((p, j) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: paragraphs have no stable id
						<p key={j}>{renderInlines(p, opts)}</p>
					))}
				</blockquote>
			);
		case "image": {
			const src = safeImageSrc(b.src, opts.imageOrigins);
			if (!src) return null;
			const meta = opts.imageMeta[b.src];
			return (
				<figure key={key}>
					<img
						src={src}
						alt={b.alt}
						width={meta?.width ?? undefined}
						height={meta?.height ?? undefined}
						loading="lazy"
						decoding="async"
						className="h-auto w-full rounded-xl"
					/>
					{b.title ? <figcaption>{b.title}</figcaption> : null}
				</figure>
			);
		}
		case "hr":
			return <hr key={key} />;
	}
}

/** Article typography shared by the public post page and the admin preview. */
export const articleProseClass =
	"prose prose-neutral dark:prose-invert max-w-none prose-headings:font-semibold prose-headings:tracking-tight prose-h2:mt-12 prose-h2:text-2xl prose-h3:mt-8 prose-h3:text-xl prose-p:leading-relaxed prose-a:text-primary prose-a:underline-offset-2 prose-li:my-1 prose-img:rounded-xl";

/** Renders blog Markdown as React elements (never raw HTML). */
export function Markdown({
	source,
	imageOrigins = [],
	imageMeta = {},
	className,
}: {
	source: string;
	imageOrigins?: readonly string[];
	imageMeta?: Record<string, BlogImageMeta>;
	className?: string;
}) {
	const blocks = useMemo(() => parseMarkdown(source), [source]);
	const opts = { imageOrigins, imageMeta };
	return (
		<div className={cn(articleProseClass, className)}>
			{blocks.map((b, i) => renderBlock(b, i, opts))}
		</div>
	);
}
