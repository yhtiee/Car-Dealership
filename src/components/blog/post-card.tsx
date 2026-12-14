import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowUpRight, Newspaper } from "lucide-react";
import { formatBlogDate } from "#/lib/blog/posts";
import type { BlogPostSummary } from "#/types/blog";

/** Cover image, or a branded gradient when a post has none. */
export function PostCover({
	post,
	className,
	priority = false,
}: {
	post: BlogPostSummary;
	className?: string;
	priority?: boolean;
}) {
	if (post.coverImageUrl) {
		return (
			<img
				src={post.coverImageUrl}
				alt={post.coverImageAlt}
				loading={priority ? "eager" : "lazy"}
				decoding="async"
				width={1200}
				height={630}
				className={cn("size-full object-cover", className)}
			/>
		);
	}
	return (
		<div
			aria-hidden
			className={cn(
				"relative flex size-full items-end overflow-hidden bg-[radial-gradient(120%_120%_at_100%_0%,var(--brand-soft),transparent_60%),linear-gradient(135deg,color-mix(in_oklab,var(--primary)_22%,transparent),transparent)] p-5",
				className,
			)}
		>
			<Newspaper className="absolute top-5 right-5 size-10 text-primary/25" />
			{post.category && (
				<span className="text-xs font-semibold tracking-[0.14em] text-primary/80 uppercase">
					{post.category}
				</span>
			)}
		</div>
	);
}

export function PostMeta({ post }: { post: BlogPostSummary }) {
	return (
		<p className="text-[13px] text-muted-foreground">
			<time dateTime={post.publishedAt}>
				{formatBlogDate(post.publishedAt)}
			</time>
			<span aria-hidden> · </span>
			{post.readingMinutes} min read
		</p>
	);
}

export function PostCard({ post }: { post: BlogPostSummary }) {
	return (
		<article className="group relative flex flex-col overflow-hidden rounded-3xl border bg-card shadow-card transition-colors hover:border-border-strong">
			<div className="aspect-[1200/630] overflow-hidden border-b bg-muted">
				<PostCover
					post={post}
					className="transition-transform duration-500 group-hover:scale-[1.03]"
				/>
			</div>
			<div className="flex flex-1 flex-col gap-3 p-6">
				{post.category && <p className="kicker">{post.category}</p>}
				<h3 className="text-xl font-semibold leading-snug tracking-tight">
					<Link
						to="/blog/$slug"
						params={{ slug: post.slug }}
						className="after:absolute after:inset-0 focus-visible:outline-none"
					>
						{post.title}
					</Link>
				</h3>
				{post.excerpt && (
					<p className="line-clamp-3 text-sm text-text-2">{post.excerpt}</p>
				)}
				<div className="mt-auto flex items-center justify-between pt-2">
					<PostMeta post={post} />
					<ArrowUpRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
				</div>
			</div>
		</article>
	);
}
