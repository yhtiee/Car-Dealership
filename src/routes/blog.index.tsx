import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { z } from "zod";
import { PostCard, PostCover, PostMeta } from "#/components/blog/post-card";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { jsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getPublicBlogListFn } from "#/server/blog.functions";

const searchSchema = z.object({
	page: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
	category: z.string().trim().max(60).optional().catch(undefined),
});

export const Route = createFileRoute("/blog/")({
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) =>
		getPublicBlogListFn({
			data: { page: deps.page ?? 1, category: deps.category || undefined },
		}),
	head: ({ match, loaderData }) => {
		const { category, page } = match.search;
		const title = category
			? `${category}: Used Car Advice`
			: "Used Car Buying Guides & Tips";
		const description = category
			? `${category} articles from ${site.name} in Everett, WA.`
			: `Practical guides on choosing, financing and inspecting a used car, from the ${site.name} team in Everett, WA.`;
		const path = `/blog${category ? `?category=${encodeURIComponent(category)}` : ""}${
			page && page > 1 ? `${category ? "&" : "?"}page=${page}` : ""
		}`;
		const base = site.url.replace(/\/$/, "");
		return {
			...seo({ title, description, path }),
			scripts: [
				jsonLd({
					"@context": "https://schema.org",
					"@type": "Blog",
					name: `${site.name} Blog`,
					url: `${base}/blog`,
					description,
					publisher: { "@type": "AutoDealer", name: site.name, url: base },
					blogPost: (loaderData?.posts ?? []).map((p) => ({
						"@type": "BlogPosting",
						headline: p.title,
						url: `${base}/blog/${p.slug}`,
						datePublished: p.publishedAt,
					})),
				}),
			],
		};
	},
	component: BlogIndexPage,
});

function BlogIndexPage() {
	const { posts, categories, page, pageCount, total } = Route.useLoaderData();
	const { category } = Route.useSearch();
	const showFeatured = page === 1 && !category && posts.length > 0;
	const featured = showFeatured ? posts[0] : undefined;
	const rest = showFeatured ? posts.slice(1) : posts;

	return (
		<section className="pt-[calc(var(--hdr-h)+28px)] pb-24 lg:pt-[calc(var(--hdr-h)+44px)]">
			<div className="container-page">
				<Breadcrumbs
					items={[
						{ label: "Home", to: "/" },
						...(category
							? [{ label: "Blog", to: "/blog" }, { label: category }]
							: [{ label: "Blog" }]),
					]}
				/>
				<div className="mt-5 mb-10 max-w-[52ch]">
					<h1 className="font-semibold leading-[0.98] tracking-[-0.04em] text-[clamp(40px,5.5vw,76px)]">
						{category ?? "Buy smarter."}
					</h1>
					<p className="lead mt-4">
						Honest guides on choosing, inspecting and financing a used car, from
						our team in Everett, WA.
					</p>
				</div>

				{categories.length > 1 && (
					<nav
						aria-label="Blog categories"
						className="mb-10 flex flex-wrap gap-2"
					>
						<CategoryChip label="All articles" active={!category} />
						{categories.map((c) => (
							<CategoryChip
								key={c}
								label={c}
								category={c}
								active={category === c}
							/>
						))}
					</nav>
				)}

				{total === 0 ? (
					<div className="rounded-3xl border bg-card p-10 text-center">
						<p className="text-lg font-medium">New articles are on the way.</p>
						<p className="mt-1 text-text-2">
							In the meantime, browse our latest vehicles.
						</p>
						<Button asChild className="mt-6">
							<Link to="/inventory">
								View inventory <ArrowRight className="size-4" />
							</Link>
						</Button>
					</div>
				) : (
					<>
						{featured && (
							<article className="group relative mb-12 grid overflow-hidden rounded-3xl border bg-card shadow-card lg:grid-cols-2">
								<div className="aspect-[1200/630] overflow-hidden bg-muted lg:aspect-auto lg:min-h-[360px]">
									<PostCover
										post={featured}
										priority
										className="transition-transform duration-500 group-hover:scale-[1.02]"
									/>
								</div>
								<div className="flex flex-col justify-center gap-4 p-7 sm:p-10">
									<p className="kicker">
										Latest{featured.category ? ` · ${featured.category}` : ""}
									</p>
									<h2 className="text-[clamp(26px,3vw,38px)] font-semibold leading-tight tracking-tight">
										<Link
											to="/blog/$slug"
											params={{ slug: featured.slug }}
											className="after:absolute after:inset-0 focus-visible:outline-none"
										>
											{featured.title}
										</Link>
									</h2>
									{featured.excerpt && (
										<p className="text-text-2">{featured.excerpt}</p>
									)}
									<div className="flex items-center justify-between gap-4 pt-2">
										<PostMeta post={featured} />
										<span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
											Read article
											<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
										</span>
									</div>
								</div>
							</article>
						)}

						{rest.length > 0 && (
							<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
								{rest.map((p) => (
									<PostCard key={p.id} post={p} />
								))}
							</div>
						)}

						{pageCount > 1 && (
							<nav
								aria-label="Blog pages"
								className="mt-12 flex items-center justify-center gap-3"
							>
								<PageLink
									page={page - 1}
									category={category}
									disabled={page <= 1}
								>
									<ChevronLeft className="size-4" /> Newer
								</PageLink>
								<span className="text-sm text-muted-foreground tabular-nums">
									Page {page} of {pageCount}
								</span>
								<PageLink
									page={page + 1}
									category={category}
									disabled={page >= pageCount}
								>
									Older <ChevronRight className="size-4" />
								</PageLink>
							</nav>
						)}
					</>
				)}
			</div>
		</section>
	);
}

function CategoryChip({
	label,
	category,
	active,
}: {
	label: string;
	category?: string;
	active: boolean;
}) {
	return (
		<Link
			to="/blog"
			search={category ? { category } : {}}
			aria-current={active ? "page" : undefined}
			className={cn(
				"rounded-md border px-4 py-2 text-sm font-medium transition-colors",
				active
					? "border-foreground bg-foreground text-background"
					: "border-border-strong text-text-2 hover:border-foreground hover:text-foreground",
			)}
		>
			{label}
		</Link>
	);
}

function PageLink({
	page,
	category,
	disabled,
	children,
}: {
	page: number;
	category?: string;
	disabled: boolean;
	children: React.ReactNode;
}) {
	if (disabled) {
		return (
			<Button variant="outline" size="sm" disabled>
				{children}
			</Button>
		);
	}
	return (
		<Button asChild variant="outline" size="sm">
			<Link
				to="/blog"
				search={{
					...(category ? { category } : {}),
					...(page > 1 ? { page } : {}),
				}}
			>
				{children}
			</Link>
		</Button>
	);
}
