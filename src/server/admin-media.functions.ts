import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdminSession } from "#/server/auth/session";
import {
	createSignedMediaUpload,
	deleteStorageObjects,
} from "#/server/storage";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_BYTES = 250 * 1024 * 1024; // 250 MB

export const createMediaUploadUrlFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			folder: z.string().max(64).default("drafts"),
			filename: z.string().min(1).max(200),
			mimeType: z.string().min(1).max(100),
			sizeBytes: z.number().int().positive(),
		}),
	)
	.handler(async ({ data }) => {
		await requireAdminSession();

		const mime = data.mimeType.toLowerCase();
		const isImage = mime.startsWith("image/");
		const isVideo = mime.startsWith("video/");
		if (!isImage && !isVideo) {
			throw new Error("Only image and video files are supported.");
		}
		if (isImage && data.sizeBytes > MAX_IMAGE_BYTES) {
			throw new Error("Images must be 15 MB or smaller.");
		}
		if (isVideo && data.sizeBytes > MAX_VIDEO_BYTES) {
			throw new Error("Videos must be 250 MB or smaller.");
		}

		return createSignedMediaUpload({
			folder: data.folder,
			filename: data.filename,
			mimeType: mime,
		});
	});

export const deleteMediaObjectFn = createServerFn({ method: "POST" })
	.validator(z.object({ storagePath: z.string().min(1).max(400) }))
	.handler(async ({ data }) => {
		await requireAdminSession();
		await deleteStorageObjects([data.storagePath]);
		return { ok: true as const };
	});
