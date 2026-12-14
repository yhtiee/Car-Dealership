/** Status stored in the database. A published post with a future publishedAt is "scheduled". */
export type BlogPostStatus = "draft" | "published";
/** Status shown in the admin UI. */
export type BlogDisplayStatus = "draft" | "scheduled" | "published";

/** Card data for the public blog index and related posts. */
export interface BlogPostSummary {
	id: string;
	slug: string;
	title: string;
	excerpt: string;
	coverImageUrl: string;
	coverImageAlt: string;
	category: string;
	tags: string[];
	authorName: string;
	publishedAt: string;
	updatedAt: string;
	readingMinutes: number;
}

export interface BlogImageMeta {
	width: number | null;
	height: number | null;
}

/** A published post as rendered on /blog/$slug. */
export interface BlogPost extends BlogPostSummary {
	contentMd: string;
	seoTitle: string;
	seoDescription: string;
	targetKeyword: string;
}

export interface BlogPostPage {
	post: BlogPost;
	related: BlogPostSummary[];
	/** Origins blog images may load from (the blog-media bucket). */
	imageOrigins: string[];
	/** Known pixel sizes for images in the body, keyed by URL (avoids layout shift). */
	imageMeta: Record<string, BlogImageMeta>;
}

export interface BlogListPage {
	posts: BlogPostSummary[];
	categories: string[];
	total: number;
	page: number;
	pageCount: number;
}

/** Full editable post for the admin CMS. */
export interface AdminBlogPost {
	id: string;
	slug: string;
	title: string;
	excerpt: string;
	contentMd: string;
	coverImageUrl: string;
	coverImageAlt: string;
	coverStoragePath: string;
	seoTitle: string;
	seoDescription: string;
	targetKeyword: string;
	category: string;
	tags: string[];
	authorName: string;
	status: BlogPostStatus;
	publishedAt: string | null;
	readingMinutes: number;
	createdAt: string;
	updatedAt: string;
}

export type AdminBlogPostListItem = Omit<AdminBlogPost, "contentMd">;

export interface AdminBlogMedia {
	id: string;
	postId: string | null;
	storagePath: string;
	publicUrl: string;
	altText: string;
	mimeType: string;
	sizeBytes: number;
	width: number | null;
	height: number | null;
	createdAt: string;
}
