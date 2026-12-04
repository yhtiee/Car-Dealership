import { randomUUID } from "node:crypto";
import { LEAD_PHOTO_PATH } from "#/lib/leads";
import { deriveMediaFunctionSecret } from "#/server/auth/crypto";
import { getServerEnv } from "#/server/env";

interface EdgeUploadResponse {
	ok?: boolean;
	signedUrl?: string;
	token?: string;
	path?: string;
	publicUrl?: string;
	error?: string;
}

async function callMediaEdgeFunction<T>(
	body: Record<string, unknown>,
): Promise<T> {
	const { SUPABASE_URL, AUTH_SECRET, SUPABASE_BUCKET } = getServerEnv();
	const secret = deriveMediaFunctionSecret(AUTH_SECRET);
	const endpoint = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/media-storage`;

	const res = await fetch(endpoint, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			"x-admin-media-secret": secret,
		},
		body: JSON.stringify({
			bucket: SUPABASE_BUCKET,
			...body,
		}),
	});

	const json = (await res.json()) as T & { error?: string };
	if (!res.ok) {
		throw new Error(json.error || `Media storage error (${res.status})`);
	}
	return json;
}

function safeExtension(filename: string, mimeType: string): string {
	const fromName = filename
		.split(".")
		.pop()
		?.toLowerCase()
		.replace(/[^a-z0-9]/g, "");
	if (fromName && fromName.length >= 2 && fromName.length <= 5) {
		return fromName;
	}
	if (mimeType.includes("png")) return "png";
	if (mimeType.includes("webp")) return "webp";
	if (mimeType.includes("heic")) return "heic";
	if (mimeType.includes("mp4")) return "mp4";
	if (mimeType.includes("quicktime")) return "mov";
	if (mimeType.includes("webm")) return "webm";
	return "jpg";
}

export async function createSignedMediaUpload({
	folder,
	filename,
	mimeType,
}: {
	folder: string;
	filename: string;
	mimeType: string;
}): Promise<{ signedUrl: string; path: string; publicUrl: string }> {
	const cleanFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "") || "drafts";
	const ext = safeExtension(filename, mimeType);
	const path = `vehicles/${cleanFolder}/${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;

	const data = await callMediaEdgeFunction<EdgeUploadResponse>({
		action: "create-signed-upload",
		path,
		mimeType,
	});

	if (!data.signedUrl || !data.path || !data.publicUrl) {
		throw new Error("Media Edge Function returned incomplete upload URL.");
	}
	return {
		signedUrl: data.signedUrl,
		path: data.path,
		publicUrl: data.publicUrl,
	};
}

export async function deleteStorageObjects(paths: string[]): Promise<void> {
	const valid = paths.filter(
		(p) => p.startsWith("vehicles/") && !p.includes(".."),
	);
	if (valid.length === 0) return;
	try {
		await callMediaEdgeFunction({
			action: "delete-objects",
			paths: valid,
		});
	} catch (err) {
		console.error("[storage] Failed to delete objects:", err);
	}
}

/* ---------- Customer photos for sell / trade-in leads (private bucket) ---------- */

const LEAD_PHOTO_EXT: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
};

function leadBucket(): string {
	return getServerEnv().LEAD_PHOTOS_BUCKET;
}

/** One-time signed upload URL for a customer photo. */
export async function createLeadPhotoUpload({
	draftId,
	mimeType,
}: {
	draftId: string;
	mimeType: string;
}): Promise<{ signedUrl: string; path: string }> {
	const ext = LEAD_PHOTO_EXT[mimeType];
	if (!ext) throw new Error("Please use a JPG, PNG or WebP photo.");
	const path = `leads/${draftId}/${Date.now().toString(36)}-${randomUUID().slice(0, 8)}.${ext}`;
	const data = await callMediaEdgeFunction<EdgeUploadResponse>({
		action: "create-signed-upload",
		bucket: leadBucket(),
		path,
		mimeType,
	});
	if (!data.signedUrl || !data.path) {
		throw new Error("Photo upload is unavailable right now.");
	}
	return { signedUrl: data.signedUrl, path: data.path };
}

/** Time-limited links to view private lead photos (admin pages and dealer emails). */
export async function signLeadPhotoUrls(
	paths: string[],
	expiresInSeconds: number,
): Promise<{ path: string; url: string }[]> {
	const valid = paths.filter((p) => LEAD_PHOTO_PATH.test(p));
	if (valid.length === 0) return [];
	const data = await callMediaEdgeFunction<{
		urls?: { path: string | null; signedUrl: string | null }[];
	}>({
		action: "create-signed-urls",
		bucket: leadBucket(),
		paths: valid,
		expiresIn: expiresInSeconds,
	});
	return (data.urls ?? [])
		.filter((u): u is { path: string; signedUrl: string } =>
			Boolean(u.path && u.signedUrl),
		)
		.map((u) => ({ path: u.path, url: u.signedUrl }));
}

/** Make sure the private lead-photo bucket exists with its type and size limits. */
export async function ensureLeadPhotoBucket(): Promise<{ created: boolean }> {
	return callMediaEdgeFunction<{ created: boolean }>({
		action: "ensure-private-bucket",
		bucket: leadBucket(),
	});
}

export async function deleteLeadPhotos(paths: string[]): Promise<void> {
	const valid = paths.filter((p) => LEAD_PHOTO_PATH.test(p));
	if (valid.length === 0) return;
	try {
		await callMediaEdgeFunction({
			action: "delete-objects",
			bucket: leadBucket(),
			paths: valid,
		});
	} catch (err) {
		console.error("[storage] Failed to delete lead photos:", err);
	}
}
