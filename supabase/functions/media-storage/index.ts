// Supabase Edge Function: media-storage
// Runs inside Supabase Edge Runtime where SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are automatically provided. Protected by ADMIN_MEDIA_SECRET so only the authenticated
// Auto Royal TanStack Start server can request signed upload URLs or delete objects.

import { createClient } from "jsr:@supabase/supabase-js@2";

const ALLOWED_MIME_PREFIXES = ["image/", "video/"];
/** Customer-submitted photos (sell / trade-in leads): images only, private bucket only. */
const LEAD_PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const LEAD_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/** Blog images (covers and in-article photos): images only, public bucket only. */
const BLOG_IMAGE_MIME_TYPES = [
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/avif",
	"image/gif",
];
const BLOG_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

function isSafePath(p: unknown): p is string {
	return (
		typeof p === "string" &&
		(p.startsWith("vehicles/") ||
			p.startsWith("leads/") ||
			p.startsWith("blog/")) &&
		!p.includes("..")
	);
}

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json",
		},
	});
}

function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

Deno.serve(async (req: Request) => {
	if (req.method !== "POST") {
		return jsonResponse({ error: "Method not allowed" }, 405);
	}

	const expectedSecret = Deno.env.get("ADMIN_MEDIA_SECRET");
	const providedSecret = req.headers.get("x-admin-media-secret") ?? "";
	if (!expectedSecret || !timingSafeEqual(providedSecret, expectedSecret)) {
		return jsonResponse({ error: "Unauthorized" }, 401);
	}

	const supabaseUrl = Deno.env.get("SUPABASE_URL");
	const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
	if (!supabaseUrl || !serviceRoleKey) {
		return jsonResponse({ error: "Supabase runtime env missing" }, 500);
	}

	const supabase = createClient(supabaseUrl, serviceRoleKey, {
		auth: { persistSession: false, autoRefreshToken: false },
	});

	let payload: {
		action?: string;
		bucket?: string;
		path?: string;
		paths?: string[];
		mimeType?: string;
		expiresIn?: number;
	};
	try {
		payload = await req.json();
	} catch {
		return jsonResponse({ error: "Invalid JSON body" }, 400);
	}

	const bucket = (payload.bucket ?? "").trim();
	if (!bucket || !/^[a-z0-9][a-z0-9-_]{1,62}$/i.test(bucket)) {
		return jsonResponse({ error: "Invalid bucket name" }, 400);
	}

	/** Lead photos must never land in a public bucket. */
	const bucketIsPrivate = async (): Promise<boolean> => {
		const { data, error } = await supabase.storage.getBucket(bucket);
		return !error && data?.public === false;
	};

	if (payload.action === "ensure-private-bucket") {
		const { data: existing } = await supabase.storage.getBucket(bucket);
		if (existing) {
			if (existing.public) {
				return jsonResponse(
					{ error: `Bucket ${bucket} exists but is public` },
					409,
				);
			}
			await supabase.storage.updateBucket(bucket, {
				public: false,
				fileSizeLimit: LEAD_PHOTO_MAX_BYTES,
				allowedMimeTypes: LEAD_PHOTO_MIME_TYPES,
			});
			return jsonResponse({ ok: true, created: false, bucket });
		}
		const { error: createError } = await supabase.storage.createBucket(bucket, {
			public: false,
			fileSizeLimit: LEAD_PHOTO_MAX_BYTES,
			allowedMimeTypes: LEAD_PHOTO_MIME_TYPES,
		});
		if (createError) {
			return jsonResponse({ error: createError.message }, 500);
		}
		return jsonResponse({ ok: true, created: true, bucket });
	}

	if (payload.action === "ensure-public-image-bucket") {
		const options = {
			public: true,
			fileSizeLimit: BLOG_IMAGE_MAX_BYTES,
			allowedMimeTypes: BLOG_IMAGE_MIME_TYPES,
		};
		const { data: existing } = await supabase.storage.getBucket(bucket);
		if (existing) {
			const { error: updateError } = await supabase.storage.updateBucket(
				bucket,
				options,
			);
			if (updateError) {
				return jsonResponse({ error: updateError.message }, 500);
			}
			return jsonResponse({ ok: true, created: false, bucket });
		}
		const { error: createError } = await supabase.storage.createBucket(
			bucket,
			options,
		);
		if (createError) {
			return jsonResponse({ error: createError.message }, 500);
		}
		return jsonResponse({ ok: true, created: true, bucket });
	}

	if (payload.action === "create-signed-urls") {
		const paths = Array.isArray(payload.paths)
			? payload.paths.filter(isSafePath).slice(0, 50)
			: [];
		const expiresIn = Math.min(
			Math.max(Number(payload.expiresIn) || 3600, 60),
			7 * 24 * 3600,
		);
		if (paths.length === 0) return jsonResponse({ ok: true, urls: [] });
		const { data, error } = await supabase.storage
			.from(bucket)
			.createSignedUrls(paths, expiresIn);
		if (error) return jsonResponse({ error: error.message }, 500);
		return jsonResponse({
			ok: true,
			urls: (data ?? []).map((d) => ({
				path: d.path,
				signedUrl: d.signedUrl,
				error: d.error,
			})),
		});
	}

	if (payload.action === "ensure-bucket") {
		const { data: buckets, error: listError } =
			await supabase.storage.listBuckets();
		if (listError) {
			return jsonResponse({ error: listError.message }, 500);
		}
		const exists = buckets?.some((b) => b.name === bucket);
		if (!exists) {
			const { error: createError } = await supabase.storage.createBucket(
				bucket,
				{
					public: true,
					fileSizeLimit: 262_144_000, // 250 MB (supports walkaround videos)
				},
			);
			if (createError) {
				return jsonResponse({ error: createError.message }, 500);
			}
			return jsonResponse({ ok: true, created: true, bucket });
		}
		return jsonResponse({ ok: true, created: false, bucket });
	}

	if (payload.action === "create-signed-upload") {
		const path = (payload.path ?? "").trim();
		const mimeType = (payload.mimeType ?? "").trim().toLowerCase();
		if (!isSafePath(path)) {
			return jsonResponse({ error: "Invalid storage path" }, 400);
		}
		if (path.startsWith("leads/")) {
			if (!LEAD_PHOTO_MIME_TYPES.includes(mimeType)) {
				return jsonResponse({ error: "Unsupported photo type" }, 400);
			}
			if (!(await bucketIsPrivate())) {
				return jsonResponse(
					{ error: "Lead photos require a private bucket" },
					400,
				);
			}
		}
		if (path.startsWith("blog/")) {
			if (!BLOG_IMAGE_MIME_TYPES.includes(mimeType)) {
				return jsonResponse({ error: "Unsupported image type" }, 400);
			}
			const { data: blogBucket, error: blogBucketError } =
				await supabase.storage.getBucket(bucket);
			if (blogBucketError || !blogBucket?.public) {
				return jsonResponse(
					{ error: "Blog images require a public bucket" },
					400,
				);
			}
		}
		if (
			mimeType &&
			!ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))
		) {
			return jsonResponse({ error: "Unsupported media MIME type" }, 400);
		}

		const { data, error } = await supabase.storage
			.from(bucket)
			.createSignedUploadUrl(path);
		if (error || !data) {
			return jsonResponse(
				{ error: error?.message ?? "Failed to create signed upload URL" },
				500,
			);
		}
		const publicUrl = path.startsWith("leads/")
			? ""
			: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
		return jsonResponse({
			ok: true,
			signedUrl: data.signedUrl,
			token: data.token,
			path: data.path,
			publicUrl,
		});
	}

	if (payload.action === "delete-objects") {
		const paths = Array.isArray(payload.paths)
			? payload.paths.filter(isSafePath)
			: [];
		if (paths.length === 0) {
			return jsonResponse({ ok: true, deleted: 0 });
		}
		const { error } = await supabase.storage.from(bucket).remove(paths);
		if (error) {
			return jsonResponse({ error: error.message }, 500);
		}
		return jsonResponse({ ok: true, deleted: paths.length });
	}

	return jsonResponse({ error: "Unknown action" }, 400);
});
