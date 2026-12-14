import { and, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { referencedImageUrls } from "#/lib/blog/markdown";
import { BLOG_PAGE_SIZE } from "#/lib/blog/posts";
import { getDb, withDbRetry } from "#/server/db";
import {
	type BlogMediaRow,
	type BlogPostRow,
	blogMediaTable,
	blogPostsTable,
} from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";
import type {
	AdminBlogMedia,
	AdminBlogPost,
	BlogImageMeta,
	BlogListPage,
	BlogPost,
	BlogPostPage,
	BlogPostStatus,
	BlogPostSummary,
} from "#/types/blog";

/* --------------------------------- Mappers -------------------------------- */

export function rowToSummary(r: BlogPostRow): BlogPostSummary {
	return {
		id: r.id,
		slug: r.slug,
		title: r.title,
		excerpt: r.excerpt,
		coverImageUrl: r.coverImageUrl,
		coverImageAlt: r.coverImageAlt,
		category: r.category,
		tags: r.tags ?? [],
		authorName: r.authorName,
		publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
		updatedAt: r.updatedAt.toISOString(),
		readingMinutes: r.readingMinutes,
	};
}

function rowToPost(r: BlogPostRow): BlogPost {
	return {
		...rowToSummary(r),
		contentMd: r.contentMd,
		seoTitle: r.seoTitle,
		seoDescription: r.seoDescription,
		targetKeyword: r.targetKeyword,
	};
}

export function rowToAdminPost(r: BlogPostRow): AdminBlogPost {
	return {
		id: r.id,
		slug: r.slug,
		title: r.title,
		excerpt: r.excerpt,
		contentMd: r.contentMd,
		coverImageUrl: r.coverImageUrl,
		coverImageAlt: r.coverImageAlt,
		coverStoragePath: r.coverStoragePath,
		seoTitle: r.seoTitle,
		seoDescription: r.seoDescription,
		targetKeyword: r.targetKeyword,
		category: r.category,
		tags: r.tags ?? [],
		authorName: r.authorName,
		status: (r.status === "published"
			? "published"
			: "draft") as BlogPostStatus,
		publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
		readingMinutes: r.readingMinutes,
		createdAt: r.createdAt.toISOString(),
		updatedAt: r.updatedAt.toISOString(),
	};
}

export function rowToAdminMedia(r: BlogMediaRow): AdminBlogMedia {
	return {
		id: r.id,
		postId: r.postId,
		storagePath: r.storagePath,
		publicUrl: r.publicUrl,
		altText: r.altText,
		mimeType: r.mimeType,
		sizeBytes: r.sizeBytes,
		width: r.width,
		height: r.height,
		createdAt: r.createdAt.toISOString(),
	};
}

/* ------------------------------ Public reads ------------------------------ */

/** Only published posts whose publish time has arrived are public. */
const isLive = () =>
	and(
		eq(blogPostsTable.status, "published"),
		lte(blogPostsTable.publishedAt, sql`now()`),
	);

const CACHE_TTL_MS = 60_000;
let cachedLive: { data: BlogPostRow[]; expiresAt: number } | null = null;

export function invalidateBlogCache(): void {
	cachedLive = null;
}

/** All live posts, newest first (cached briefly; the blog is small). */
async function liveRows(): Promise<BlogPostRow[]> {
	if (!hasDatabaseUrl()) return [];
	const now = Date.now();
	if (cachedLive && cachedLive.expiresAt > now) return cachedLive.data;
	const rows = await withDbRetry(() =>
		getDb()
			.select()
			.from(blogPostsTable)
			.where(isLive())
			.orderBy(desc(blogPostsTable.publishedAt)),
	);
	// A scheduled post should go live on time even inside the cache window.
	const nextGoLive = await nextScheduledAt();
	const expiresAt = Math.min(now + CACHE_TTL_MS, nextGoLive ?? Infinity);
	cachedLive = { data: rows, expiresAt };
	return rows;
}

async function nextScheduledAt(): Promise<number | null> {
	const [row] = await withDbRetry(() =>
		getDb()
			.select({ at: sql<Date | null>`min(${blogPostsTable.publishedAt})` })
			.from(blogPostsTable)
			.where(
				and(
					eq(blogPostsTable.status, "published"),
					sql`${blogPostsTable.publishedAt} > now()`,
				),
			),
	);
	return row?.at ? new Date(row.at).getTime() : null;
}

export async function listPublishedPosts({
	page = 1,
	category,
}: {
	page?: number;
	category?: string;
}): Promise<BlogListPage> {
	const rows = await liveRows();
	const categories = [
		...new Set(rows.map((r) => r.category).filter(Boolean)),
	].sort();
	const filtered = category
		? rows.filter((r) => r.category.toLowerCase() === category.toLowerCase())
		: rows;
	const pageCount = Math.max(1, Math.ceil(filtered.length / BLOG_PAGE_SIZE));
	const safePage = Math.min(Math.max(1, page), pageCount);
	const start = (safePage - 1) * BLOG_PAGE_SIZE;
	return {
		posts: filtered.slice(start, start + BLOG_PAGE_SIZE).map(rowToSummary),
		categories,
		total: filtered.length,
		page: safePage,
		pageCount,
	};
}

/** Every live post (sitemap). */
export async function listAllPublishedSummaries(): Promise<BlogPostSummary[]> {
	return (await liveRows()).map(rowToSummary);
}

export async function getPublishedPostPage(
	slug: string,
	imageOrigins: string[],
): Promise<BlogPostPage | null> {
	const rows = await liveRows();
	const row = rows.find((r) => r.slug === slug);
	if (!row) return null;

	// Related: same category first, then the newest others.
	const others = rows.filter((r) => r.id !== row.id);
	const related = [
		...others.filter((r) => row.category && r.category === row.category),
		...others.filter((r) => !row.category || r.category !== row.category),
	]
		.slice(0, 3)
		.map(rowToSummary);

	return {
		post: rowToPost(row),
		related,
		imageOrigins,
		imageMeta: await imageMetaFor(row.contentMd),
	};
}

/** Known sizes of uploaded images used in a post body. */
export async function imageMetaFor(
	contentMd: string,
): Promise<Record<string, BlogImageMeta>> {
	const urls = referencedImageUrls(contentMd).slice(0, 100);
	if (urls.length === 0 || !hasDatabaseUrl()) return {};
	const media = await withDbRetry(() =>
		getDb()
			.select({
				url: blogMediaTable.publicUrl,
				width: blogMediaTable.width,
				height: blogMediaTable.height,
			})
			.from(blogMediaTable)
			.where(inArray(blogMediaTable.publicUrl, urls)),
	);
	return Object.fromEntries(
		media.map((m) => [m.url, { width: m.width, height: m.height }]),
	);
}

/* ------------------------------ Admin helpers ----------------------------- */

/** True when any post other than `exceptPostId` uses this image (body or cover). */
export async function isImageUsedElsewhere(
	url: string,
	exceptPostId?: string,
): Promise<boolean> {
	const pattern = `%${url.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	const used = sql`(${blogPostsTable.coverImageUrl} = ${url} or ${blogPostsTable.contentMd} like ${pattern})`;
	const [row] = await getDb()
		.select({ n: sql<number>`count(*)::int` })
		.from(blogPostsTable)
		.where(
			exceptPostId ? and(used, ne(blogPostsTable.id, exceptPostId)) : used,
		);
	return (row?.n ?? 0) > 0;
}
