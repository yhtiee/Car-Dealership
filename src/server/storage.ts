import { randomUUID } from "node:crypto";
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
