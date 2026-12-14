import { BLOG_IMAGE_MAX_BYTES, BLOG_IMAGE_MIME_TYPES } from "#/lib/blog/posts";
import { shrinkPhoto } from "#/lib/photo-resize";
import { uploadFileWithProgress } from "#/lib/upload";
import {
	adminCreateBlogImageUploadFn,
	adminRegisterBlogImageFn,
} from "#/server/blog.functions";
import type { AdminBlogMedia } from "#/types/blog";

async function imageSize(
	blob: Blob,
): Promise<{ width: number | null; height: number | null }> {
	try {
		const bmp = await createImageBitmap(blob);
		const size = { width: bmp.width, height: bmp.height };
		bmp.close();
		return size;
	} catch {
		return { width: null, height: null };
	}
}

/**
 * Starting alt text from a descriptive filename ("2018-toyota-rav4-interior.jpg"
 * -> "2018 toyota rav4 interior"). Camera names like IMG_2041 give "" so the
 * author is asked to describe the photo.
 */
export function altFromFilename(name: string): string {
	const base = name
		.replace(/\.[a-z0-9]+$/i, "")
		.replace(/[_-]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	const words = base.match(/[a-z]{3,}/gi) ?? [];
	if (
		words.length < 2 ||
		/^(img|dsc|dscn|pxl|photo|image|screenshot|screen shot|whatsapp)\b/i.test(
			base,
		)
	) {
		return "";
	}
	return base.slice(0, 120);
}

/**
 * Resize (except GIFs, to keep animation), upload to the blog-media bucket and
 * record the image in blog_media. Returns the saved media row.
 */
export async function uploadBlogImage(
	file: File,
	{
		postId,
		altText,
		onProgress,
	}: {
		postId: string | null;
		altText?: string;
		onProgress?: (percent: number) => void;
	},
): Promise<AdminBlogMedia> {
	const accepted = BLOG_IMAGE_MIME_TYPES as readonly string[];
	if (!accepted.includes(file.type) && !file.type.startsWith("image/")) {
		throw new Error("Only images can be added to blog posts.");
	}
	const keepOriginal = file.type === "image/gif" || file.type === "image/avif";
	const blob: Blob = keepOriginal ? file : await shrinkPhoto(file);
	const mimeType = blob.type || file.type;
	if (!accepted.includes(mimeType)) {
		throw new Error("Please use a JPG, PNG, WebP, AVIF or GIF image.");
	}
	if (blob.size > BLOG_IMAGE_MAX_BYTES) {
		throw new Error("Images must be 10 MB or smaller.");
	}

	const { width, height } = await imageSize(blob);
	const filename =
		mimeType === "image/jpeg"
			? `${file.name.replace(/\.[a-z0-9]+$/i, "")}.jpg`
			: file.name;
	const upload = await adminCreateBlogImageUploadFn({
		data: { postId, filename, mimeType, sizeBytes: blob.size },
	});
	await uploadFileWithProgress(upload.signedUrl, blob, (p) => onProgress?.(p));
	return adminRegisterBlogImageFn({
		data: {
			postId,
			storagePath: upload.path,
			publicUrl: upload.publicUrl,
			altText: altText ?? altFromFilename(file.name),
			mimeType,
			sizeBytes: blob.size,
			width,
			height,
		},
	});
}
