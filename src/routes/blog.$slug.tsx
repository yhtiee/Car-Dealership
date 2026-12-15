import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Clock, Phone } from "lucide-react";
import { useMemo } from "react";
import { Markdown } from "#/components/blog/markdown";
import { PostCard } from "#/components/blog/post-card";
import { TableOfContents } from "#/components/blog/toc";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import {
	extractFaq,
	extractHeadings,
	parseMarkdown,
} from "#/lib/blog/markdown";
import { formatBlogDate } from "#/lib/blog/posts";
import { useDealer } from "#/lib/dealer";
import { jsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getPublicBlogPostFn } from "#/server/blog.functions";

export const Route = createFileRoute("/blog/$slug")({
	loader: async ({ params }) => {
		const data = await getPublicBlogPostFn({ data: { slug: params.slug } });
		if (!data) throw notFound();
		return data;
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const { post } = loaderData;
		const base = site.url.replace(/\/$/, "");
		const url = `${base}/blog/${post.slug}`;
		const image = post.coverImageUrl || `${base}/og/home.jpg`;
		const s = seo({
			title: post.seoTitle || post.title,
			description: post.seoDescription || post.excerpt,
			path: `/blog/${post.slug}`,
			type: "article",
			image,
			imageAlt: post.coverImageUrl ? post.coverImageAlt : site.name,
		});
		const faqs = extractFaq(parseMarkdown(post.contentMd));
		return {
			...s,
			meta: [
				...s.meta,
				{ property: "article:published_time", content: post.publishedAt },
				{ property: "article:modified_time", content: post.updatedAt },
				...(post.category
					? [{ property: "article:section", content: post.category }]
					: []),
				...post.tags.map((t) => ({ property: "article:tag", content: t })),
			],
			scripts: [
				jsonLd({
					"@context": "https://schema.org",
					"@type": "BlogPosting",
					headline: post.title,
					description: post.seoDescription || post.excerpt,
					image: [image],
					datePublished: post.publishedAt,
					dateModified: post.updatedAt,
					author: {
						"@type": "Organization",
						name: post.authorName || site.name,
					},
					publisher: {
						"@type": "Organization",
						name: site.name,
						logo: {
							"@type": "ImageObject",
							url: `${base}/brand/icon-512.png`,
						},
					},
					mainEntityOfPage: { "@type": "WebPage", "@id": url },
					...(post.targetKeyword ? { keywords: post.targetKeyword } : {}),
					...(post.category ? { articleSection: post.category } : {}),
				}),
				jsonLd({
					"@context": "https://schema.org",
					"@type": "BreadcrumbList",
					itemListElement: [
						{ "@type": "ListItem", position: 1, name: "Home", item: base },
						{
							"@type": "ListItem",
							position: 2,
							name: "Blog",
							item: `${base}/blog`,
						},
						{ "@type": "ListItem", position: 3, name: post.title, item: url },
					],
				}),
				...(faqs.length
					? [
							jsonLd({
								"@context": "https://schema.org",
								"@type": "FAQPage",
								mainEntity: faqs.map((f) => ({
									"@type": "Question",
									name: f.question,
									acceptedAnswer: { "@type": "Answer", text: f.answer },
								})),
							}),
						]
					: []),
			],
		};
	},
	component: BlogPostPage,
});

function BlogPostPage() {
	const { post, related, imageOrigins, imageMeta } = Route.useLoaderData();
	const headings = useMemo(
		() => extractHeadings(parseMarkdown(post.contentMd)),
		[post.contentMd],
	);

	return (
		<>
			<article className="pt-[calc(var(--hdr-h)+28px)] pb-16 lg:pt-[calc(var(--hdr-h)+44px)]">
				<div className="container-page">
					<Breadcrumbs
						items={[
							{ label: "Home", to: "/" },
							{ label: "Blog", to: "/blog" },
							{ label: post.title },
						]}
						className="[&>span:last-child]:max-w-[40ch] [&>span:last-child]:truncate"
					/>

					<header className="mt-6 max-w-[860px]">
						{post.category && (
							<Link
								to="/blog"
								search={{ category: post.category }}
								className="kicker hover:text-foreground"
							>
								{post.category}
							</Link>
						)}
						<h1 className="mt-3 font-semibold leading-[1.04] tracking-[-0.035em] text-[clamp(34px,4.6vw,60px)]">
							{post.title}
						</h1>
						{post.excerpt && <p className="lead mt-5">{post.excerpt}</p>}
						<div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
							<span className="font-medium text-foreground">
								{post.authorName}
							</span>
							<span className="inline-flex items-center gap-1.5">
								<CalendarDays className="size-4" />
								<time dateTime={post.publishedAt}>
									{formatBlogDate(post.publishedAt)}
								</time>
							</span>
							<span className="inline-flex items-center gap-1.5">
								<Clock className="size-4" />
								{post.readingMinutes} min read
							</span>
						</div>
					</header>

					{post.coverImageUrl && (
						<img
							src={post.coverImageUrl}
							alt={post.coverImageAlt}
							width={1200}
							height={630}
							decoding="async"
							className="mt-10 aspect-[1200/630] w-full rounded-3xl border object-cover"
						/>
					)}

					<div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_260px]">
						<div className="min-w-0 max-w-[760px]">
							<Markdown
								source={post.contentMd}
								imageOrigins={imageOrigins}
								imageMeta={imageMeta}
								className="prose-lg"
							/>
							<ShopCta />
						</div>
						<aside className="hidden lg:block">
							<div className="sticky top-[calc(var(--hdr-h)+32px)] space-y-8">
								<TableOfContents headings={headings} />
								<div className="rounded-2xl border bg-card p-5">
									<p className="font-semibold">Shopping in Everett?</p>
									<p className="mt-1 text-sm text-text-2">
										See what's on the lot today, with prices and photos.
									</p>
									<Button asChild size="sm" className="mt-4 w-full">
										<Link to="/inventory">View inventory</Link>
									</Button>
								</div>
							</div>
						</aside>
					</div>
				</div>
			</article>

			{related.length > 0 && (
				<section className="border-t pt-16 pb-24">
					<div className="container-page">
						<div className="mb-8 flex items-end justify-between gap-6">
							<h2 className="text-[clamp(26px,3vw,36px)] font-semibold tracking-tight">
								Keep reading
							</h2>
							<Link
								to="/blog"
								className="hidden items-center gap-1.5 text-sm font-semibold hover:underline md:inline-flex"
							>
								All articles <ArrowRight className="size-4" />
							</Link>
						</div>
						<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
							{related.map((p) => (
								<PostCard key={p.id} post={p} />
							))}
						</div>
					</div>
				</section>
			)}
		</>
	);
}

function ShopCta() {
	const dealer = useDealer();
	return (
		<div className="not-prose mt-14 overflow-hidden rounded-3xl border bg-[radial-gradient(70%_120%_at_100%_0%,var(--brand-soft),transparent_70%)] p-7 sm:p-9">
			<p className="kicker">{site.name}</p>
			<h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
				Ready to find your next car?
			</h2>
			<p className="mt-2 max-w-[52ch] text-text-2">
				Browse quality pre-owned vehicles in Everett, WA, check your financing
				options, or get an offer on your trade-in.
			</p>
			<div className="mt-6 flex flex-wrap gap-3">
				<Button asChild>
					<Link to="/inventory">
						Browse inventory <ArrowRight className="size-4" />
					</Link>
				</Button>
				<Button asChild variant="outline">
					<Link to="/financing">Get pre-approved</Link>
				</Button>
				{dealer.tel && (
					<Button asChild variant="ghost">
						<a href={`tel:${dealer.tel}`}>
							<Phone className="size-4" /> {dealer.phone}
						</a>
					</Button>
				)}
			</div>
		</div>
	);
}
