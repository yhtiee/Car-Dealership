import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";
import {
	parseMarkdown,
	readingMinutes,
	referencedImageUrls,
} from "#/lib/blog/markdown";
import {
	BLOG_IMAGE_MAX_BYTES,
	BLOG_IMAGE_MIME_TYPES,
	BLOG_IMAGE_PATH,
	blogSlug,
} from "#/lib/blog/posts";
import { recordAuditLog, requirePermission } from "#/server/auth/session";
import {
	getPublishedPostPage,
	invalidateBlogCache,
	isImageUsedElsewhere,
	listPublishedPosts,
	rowToAdminMedia,
	rowToAdminPost,
} from "#/server/blog";
import { getDb, withDbRetry } from "#/server/db";
import { blogMediaTable, blogPostsTable } from "#/server/db/schema";
import {
	blogImageOrigin,
	createBlogImageUpload,
	deleteBlogImages,
} from "#/server/storage";
import type {
	AdminBlogMedia,
	AdminBlogPost,
	AdminBlogPostListItem,
	BlogListPage,
	BlogPostPage,
} from "#/types/blog";

function imageOrigins(): string[] {
	try {
		return [blogImageOrigin()];
	} catch {
		return [];
	}
}

/* --------------------------------- Public --------------------------------- */

export const getPublicBlogListFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			page: z.number().int().min(1).max(500).default(1),
			category: z.string().trim().max(60).optional(),
		}),
	)
	.handler(async ({ data }): Promise<BlogListPage> => listPublishedPosts(data));

export const getPublicBlogPostFn = createServerFn({ method: "GET" })
	.validator(z.object({ slug: z.string().trim().min(1).max(120) }))
	.handler(
		async ({ data }): Promise<BlogPostPage | null> =>
			getPublishedPostPage(data.slug, imageOrigins()),
	);

/* ---------------------------------- Admin --------------------------------- */

const postInputSchema = z.object({
	id: z.string().uuid().optional(),
	title: z.string().trim().min(3, "Enter a title").max(160),
	slug: z.string().trim().max(100).default(""),
	excerpt: z.string().trim().max(400).default(""),
	contentMd: z.string().max(200_000).default(""),
	coverImageUrl: z.string().trim().max(600).default(""),
	coverImageAlt: z.string().trim().max(200).default(""),
	coverStoragePath: z.string().trim().max(200).default(""),
	seoTitle: z.string().trim().max(120).default(""),
	seoDescription: z.string().trim().max(320).default(""),
	targetKeyword: z.string().trim().max(120).default(""),
	category: z.string().trim().max(60).default(""),
	tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
	authorName: z.string().trim().max(80).default("Auto Royal Team"),
	status: z.enum(["draft", "published"]),
	/** ISO date-time; a future time schedules the post. Empty = now on publish. */
	publishedAt: z.string().datetime({ offset: true }).nullable().default(null),
});

type PostInput = z.infer<typeof postInputSchema>;

/** Checks that must pass before a post can go live. */
function publishProblems(p: {
	title: string;
	contentMd: string;
	coverImageUrl: string;
	coverImageAlt: string;
}): string[] {
	const problems: string[] = [];
	if (!p.contentMd.trim()) problems.push("Write the article body.");
	if (p.coverImageUrl && !p.coverImageAlt.trim()) {
		problems.push("Add alt text to the cover image.");
	}
	const missingAlt = parseMarkdown(p.contentMd).some(
		(b) => b.type === "image" && !b.alt.trim(),
	);
	if (missingAlt) {
		problems.push(
			"Every image in the article needs alt text: ![describe the photo](url).",
		);
	}
	return problems;
}

function assertCoverAllowed(input: PostInput): void {
	if (input.coverStoragePath && !BLOG_IMAGE_PATH.test(input.coverStoragePath)) {
		throw new Error("Invalid cover image.");
	}
	if (input.coverImageUrl) {
		const origins = imageOrigins();
		let ok = false;
		try {
			ok = origins.includes(new URL(input.coverImageUrl).origin);
		} catch {
			ok = false;
		}
		if (!ok)
			throw new Error(
				"Upload the cover image instead of linking to another site.",
			);
	}
}

/** Link uploaded library images to the post once the post uses them. */
async function attachReferencedMedia(postId: string, input: PostInput) {
	const urls = [
		...referencedImageUrls(input.contentMd),
		...(input.coverImageUrl ? [input.coverImageUrl] : []),
	];
	if (urls.length === 0) return;
	await getDb()
		.update(blogMediaTable)
		.set({ postId })
		.where(
			and(
				isNull(blogMediaTable.postId),
				inArray(blogMediaTable.publicUrl, urls),
			),
		);
}

export const adminListBlogPostsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminBlogPostListItem[]> => {
		await requirePermission("blog.manage");
		const rows = await withDbRetry(() =>
			getDb()
				.select()
				.from(blogPostsTable)
				.orderBy(desc(blogPostsTable.updatedAt)),
		);
		return rows.map((r) => {
			const { contentMd: _omit, ...rest } = rowToAdminPost(r);
			return rest;
		});
	},
);

/** Everything the editor needs: the post (if editing), its images and the library. */
export const adminBlogEditorFn = createServerFn({ method: "GET" })
	.validator(z.object({ id: z.string().uuid().optional() }))
	.handler(
		async ({
			data,
		}): Promise<{
			post: AdminBlogPost | null;
			media: AdminBlogMedia[];
			imageOrigins: string[];
		}> => {
			await requirePermission("blog.manage");
			const db = getDb();
			const [postRows, mediaRows] = await withDbRetry(() =>
				Promise.all([
					data.id
						? db
								.select()
								.from(blogPostsTable)
								.where(eq(blogPostsTable.id, data.id))
								.limit(1)
						: Promise.resolve([]),
					db
						.select()
						.from(blogMediaTable)
						.orderBy(desc(blogMediaTable.createdAt))
						.limit(300),
				]),
			);
			if (data.id && postRows.length === 0) {
				throw new Error("This post no longer exists.");
			}
			return {
				post: postRows[0] ? rowToAdminPost(postRows[0]) : null,
				media: mediaRows.map(rowToAdminMedia),
				imageOrigins: imageOrigins(),
			};
		},
	);

export const adminSaveBlogPostFn = createServerFn({ method: "POST" })
	.validator(postInputSchema)
	.handler(async ({ data }) => {
		const auth = await requirePermission("blog.manage");
		const slug = blogSlug(data.slug || data.title);
		if (!slug) throw new Error("Enter a title or URL slug.");
		assertCoverAllowed(data);

		if (data.status === "published") {
			const problems = publishProblems(data);
			if (problems.length) throw new Error(problems.join(" "));
		}

		const db = getDb();
		const existing = data.id
			? (
					await db
						.select()
						.from(blogPostsTable)
						.where(eq(blogPostsTable.id, data.id))
						.limit(1)
				)[0]
			: undefined;
		if (data.id && !existing) throw new Error("This post no longer exists.");

		const clash = await db
			.select({ id: blogPostsTable.id })
			.from(blogPostsTable)
			.where(
				data.id
					? and(eq(blogPostsTable.slug, slug), ne(blogPostsTable.id, data.id))
					: eq(blogPostsTable.slug, slug),
			)
			.limit(1);
		if (clash.length > 0) {
			throw new Error(`The URL /blog/${slug} is already used by another post.`);
		}

		const now = new Date();
		let publishedAt: Date | null = data.publishedAt
			? new Date(data.publishedAt)
			: (existing?.publishedAt ?? null);
		if (data.status === "published" && !publishedAt) publishedAt = now;

		const values = {
			slug,
			title: data.title,
			excerpt: data.excerpt,
			contentMd: data.contentMd,
			coverImageUrl: data.coverImageUrl,
			coverImageAlt: data.coverImageAlt,
			coverStoragePath: data.coverStoragePath,
			seoTitle: data.seoTitle,
			seoDescription: data.seoDescription,
			targetKeyword: data.targetKeyword,
			category: data.category,
			tags: [...new Set(data.tags)],
			authorName: data.authorName || "Auto Royal Team",
			status: data.status,
			publishedAt,
			readingMinutes: readingMinutes(data.contentMd),
			updatedAt: now,
		};

		const [row] = existing
			? await db
					.update(blogPostsTable)
					.set(values)
					.where(eq(blogPostsTable.id, existing.id))
					.returning()
			: await db
					.insert(blogPostsTable)
					.values({ ...values, createdBy: auth.user.id })
					.returning();

		await attachReferencedMedia(row.id, data);
		invalidateBlogCache();

		const wasLive = existing?.status === "published";
		const isPublished = data.status === "published";
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: !existing
				? "blog_post_created"
				: isPublished && !wasLive
					? "blog_post_published"
					: !isPublished && wasLive
						? "blog_post_unpublished"
						: "blog_post_updated",
			summary: `${existing ? "Updated" : "Created"} blog post "${row.title}" (${row.status})`,
			metadata: { postId: row.id, slug: row.slug },
		});

		return { ok: true as const, post: rowToAdminPost(row) };
	});

export const adminSetBlogPostStatusFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			status: z.enum(["draft", "published"]),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("blog.manage");
		const db = getDb();
		const [existing] = await db
			.select()
			.from(blogPostsTable)
			.where(eq(blogPostsTable.id, data.id))
			.limit(1);
		if (!existing) throw new Error("This post no longer exists.");

		if (data.status === "published") {
			const problems = publishProblems(existing);
			if (problems.length) throw new Error(problems.join(" "));
		}
		const now = new Date();
		await db
			.update(blogPostsTable)
			.set({
				status: data.status,
				publishedAt:
					data.status === "published"
						? (existing.publishedAt ?? now)
						: existing.publishedAt,
				updatedAt: now,
			})
			.where(eq(blogPostsTable.id, data.id));
		invalidateBlogCache();

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action:
				data.status === "published"
					? "blog_post_published"
					: "blog_post_unpublished",
			summary: `${data.status === "published" ? "Published" : "Unpublished"} blog post "${existing.title}"`,
			metadata: { postId: existing.id, slug: existing.slug },
		});
		return { ok: true as const };
	});

export const adminDeleteBlogPostFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("blog.manage");
		const db = getDb();
		const [post] = await db
			.select()
			.from(blogPostsTable)
			.where(eq(blogPostsTable.id, data.id))
			.limit(1);
		if (!post) return { ok: true as const, deletedImages: 0 };

		const media = await db
			.select()
			.from(blogMediaTable)
			.where(
				or(
					eq(blogMediaTable.postId, post.id),
					post.coverStoragePath
						? eq(blogMediaTable.storagePath, post.coverStoragePath)
						: undefined,
				),
			);

		// Keep images another post still shows; remove the rest.
		const toDelete: typeof media = [];
		for (const m of media) {
			if (!(await isImageUsedElsewhere(m.publicUrl, post.id))) toDelete.push(m);
		}

		await db.delete(blogPostsTable).where(eq(blogPostsTable.id, post.id));
		if (toDelete.length) {
			await db.delete(blogMediaTable).where(
				inArray(
					blogMediaTable.id,
					toDelete.map((m) => m.id),
				),
			);
			await deleteBlogImages(toDelete.map((m) => m.storagePath));
		}
		invalidateBlogCache();

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "blog_post_deleted",
			summary: `Deleted blog post "${post.title}"${toDelete.length ? ` and ${toDelete.length} image(s)` : ""}`,
			metadata: { postId: post.id, slug: post.slug },
		});
		return { ok: true as const, deletedImages: toDelete.length };
	});

/* ------------------------------- Admin media ------------------------------ */

export const adminCreateBlogImageUploadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			postId: z.string().uuid().nullable().default(null),
			filename: z.string().trim().min(1).max(200),
			mimeType: z.string().trim().toLowerCase().max(100),
			sizeBytes: z.number().int().positive(),
		}),
	)
	.handler(async ({ data }) => {
		await requirePermission("blog.manage");
		if (!(BLOG_IMAGE_MIME_TYPES as readonly string[]).includes(data.mimeType)) {
			throw new Error("Please use a JPG, PNG, WebP, AVIF or GIF image.");
		}
		if (data.sizeBytes > BLOG_IMAGE_MAX_BYTES) {
			throw new Error("Images must be 10 MB or smaller.");
		}
		return createBlogImageUpload(data);
	});

export const adminRegisterBlogImageFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			postId: z.string().uuid().nullable().default(null),
			storagePath: z.string().regex(BLOG_IMAGE_PATH),
			publicUrl: z.string().url().max(600),
			altText: z.string().trim().max(200).default(""),
			mimeType: z.string().trim().toLowerCase().max(100),
			sizeBytes: z.number().int().min(0).max(BLOG_IMAGE_MAX_BYTES),
			width: z.number().int().positive().max(20_000).nullable().default(null),
			height: z.number().int().positive().max(20_000).nullable().default(null),
		}),
	)
	.handler(async ({ data }): Promise<AdminBlogMedia> => {
		const auth = await requirePermission("blog.manage");
		const url = new URL(data.publicUrl);
		if (
			!imageOrigins().includes(url.origin) ||
			!decodeURIComponent(url.pathname).endsWith(`/${data.storagePath}`)
		) {
			throw new Error("Image URL does not match the uploaded file.");
		}
		const db = getDb();
		if (data.postId) {
			const [post] = await db
				.select({ id: blogPostsTable.id })
				.from(blogPostsTable)
				.where(eq(blogPostsTable.id, data.postId))
				.limit(1);
			if (!post) data.postId = null;
		}
		const [row] = await db
			.insert(blogMediaTable)
			.values({
				postId: data.postId,
				storagePath: data.storagePath,
				publicUrl: data.publicUrl,
				altText: data.altText,
				mimeType: data.mimeType,
				sizeBytes: data.sizeBytes,
				width: data.width,
				height: data.height,
				uploadedBy: auth.user.id,
			})
			.onConflictDoUpdate({
				target: blogMediaTable.storagePath,
				set: { altText: data.altText, width: data.width, height: data.height },
			})
			.returning();
		return rowToAdminMedia(row);
	});

export const adminUpdateBlogMediaFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			altText: z.string().trim().max(200),
		}),
	)
	.handler(async ({ data }) => {
		await requirePermission("blog.manage");
		const [row] = await getDb()
			.update(blogMediaTable)
			.set({ altText: data.altText })
			.where(eq(blogMediaTable.id, data.id))
			.returning();
		if (!row) throw new Error("This image no longer exists.");
		return rowToAdminMedia(row);
	});

export const adminDeleteBlogMediaFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			force: z.boolean().default(false),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("blog.manage");
		const db = getDb();
		const [media] = await db
			.select()
			.from(blogMediaTable)
			.where(eq(blogMediaTable.id, data.id))
			.limit(1);
		if (!media) return { ok: true as const, inUse: false };

		if (!data.force && (await isImageUsedElsewhere(media.publicUrl))) {
			return { ok: false as const, inUse: true };
		}
		await db.delete(blogMediaTable).where(eq(blogMediaTable.id, media.id));
		await deleteBlogImages([media.storagePath]);
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "blog_media_deleted",
			summary: `Deleted blog image ${media.storagePath}`,
			metadata: { mediaId: media.id },
		});
		return { ok: true as const, inUse: false };
	});
