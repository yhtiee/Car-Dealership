// Supabase Edge Function: media-storage
// Runs inside Supabase Edge Runtime where SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are automatically provided. Protected by ADMIN_MEDIA_SECRET so only the authenticated
// Auto Royal TanStack Start server can request signed upload URLs or delete objects.

import { createClient } from "jsr:@supabase/supabase-js@2";

const ALLOWED_MIME_PREFIXES = ["image/", "video/"];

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
		if (!path.startsWith("vehicles/") || path.includes("..")) {
			return jsonResponse({ error: "Invalid storage path" }, 400);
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
		const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
		return jsonResponse({
			ok: true,
			signedUrl: data.signedUrl,
			token: data.token,
			path: data.path,
			publicUrl: pub.publicUrl,
		});
	}

	if (payload.action === "delete-objects") {
		const paths = Array.isArray(payload.paths)
			? payload.paths.filter(
					(p): p is string =>
						typeof p === "string" &&
						p.startsWith("vehicles/") &&
						!p.includes(".."),
				)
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
