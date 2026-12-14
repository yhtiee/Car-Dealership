import type { BlogDisplayStatus, BlogPostStatus } from "#/types/blog";

export const BLOG_PAGE_SIZE = 9;

/** Suggested categories in the editor (any text is allowed). */
export const BLOG_CATEGORIES = [
	"Buying Guides",
	"Buying Tips",
	"Local Guides",
	"Financing",
	"Trade-Ins",
	"Ownership",
] as const;

/** SEO length targets used by the editor's counters. */
export const SEO_TITLE_MAX = 60;
export const SEO_DESCRIPTION_MAX = 160;

/** Images allowed in the blog bucket. */
export const BLOG_IMAGE_MIME_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/avif",
	"image/gif",
] as const;
export const BLOG_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** Storage paths for blog images: blog/<post id or "library">/<file>. */
export const BLOG_IMAGE_PATH = /^blog\/[a-z0-9-]{1,40}\/[A-Za-z0-9._-]{1,80}$/;

/** URL-safe slug: "Best Used SUVs Under $20,000 in 2026" -> "best-used-suvs-under-20000-in-2026". */
export function blogSlug(input: string): string {
	return input
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[$,']/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 80)
		.replace(/-+$/g, "");
}

export function blogDisplayStatus(
	status: BlogPostStatus,
	publishedAt: string | null,
	now: Date = new Date(),
): BlogDisplayStatus {
	if (status !== "published") return "draft";
	if (publishedAt && new Date(publishedAt).getTime() > now.getTime()) {
		return "scheduled";
	}
	return "published";
}

/** "December 4, 2026" */
export function formatBlogDate(iso: string): string {
	return new Date(iso).toLocaleDateString("en-US", {
		year: "numeric",
		month: "long",
		day: "numeric",
		timeZone: "America/Los_Angeles",
	});
}
