import { getServerEnv } from "#/server/env";

const SITEVERIFY_URL =
	"https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 5_000;

export type TurnstileOutcome =
	| { status: "verified" }
	| { status: "bypassed_unconfigured" }
	| { status: "retry_required"; codes: string[] }
	| { status: "failed"; codes: string[] };

interface SiteverifyResponse {
	success?: boolean;
	action?: string;
	hostname?: string;
	"error-codes"?: string[];
}

const RETRYABLE_CODES = new Set([
	"timeout-or-duplicate",
	"missing-input-response",
	"internal-error",
]);

let warnedUnconfigured = false;

export function isTurnstileServerConfigured(): boolean {
	try {
		return Boolean(getServerEnv().TURNSTILE_SECRET_KEY.trim());
	} catch {
		return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
	}
}

/**
 * Verifies a single-use Cloudflare Turnstile token server-side (PRD §12.3).
 * Gracefully bypasses when TURNSTILE_SECRET_KEY is not set (local dev / offline mode).
 */
export async function verifyTurnstileToken({
	token,
	remoteIp,
	expectedAction,
	secretKey,
	fetchImpl = fetch,
}: {
	token?: string;
	remoteIp?: string;
	expectedAction?: string;
	/** Optional override for unit tests; defaults to TURNSTILE_SECRET_KEY from server env. */
	secretKey?: string;
	fetchImpl?: typeof fetch;
}): Promise<TurnstileOutcome> {
	const secret = (
		secretKey !== undefined ? secretKey : getServerEnv().TURNSTILE_SECRET_KEY
	).trim();

	if (!secret) {
		if (!warnedUnconfigured) {
			warnedUnconfigured = true;
			console.info(
				"[spam] TURNSTILE_SECRET_KEY is unset; Turnstile verification bypassed.",
			);
		}
		return { status: "bypassed_unconfigured" };
	}

	const cleanToken = token?.trim() ?? "";
	if (!cleanToken) {
		return { status: "retry_required", codes: ["missing-input-response"] };
	}

	const body = new URLSearchParams();
	body.set("secret", secret);
	body.set("response", cleanToken);
	if (remoteIp) body.set("remoteip", remoteIp);

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
	try {
		const res = await fetchImpl(SITEVERIFY_URL, {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: body.toString(),
			signal: controller.signal,
		});
		if (!res.ok) {
			console.error("[spam] Turnstile HTTP error:", res.status);
			return { status: "retry_required", codes: [`http-${res.status}`] };
		}
		const json = (await res.json()) as SiteverifyResponse;
		const codes = Array.isArray(json["error-codes"]) ? json["error-codes"] : [];
		if (json.success) {
			if (expectedAction && json.action && json.action !== expectedAction) {
				return { status: "failed", codes: ["action-mismatch"] };
			}
			return { status: "verified" };
		}
		if (codes.length > 0 && codes.every((c) => RETRYABLE_CODES.has(c))) {
			return { status: "retry_required", codes };
		}
		return { status: "failed", codes };
	} catch (err) {
		console.error("[spam] Turnstile verification request failed:", err);
		// Network outage on Cloudflare's side shouldn't drop real buyers; let them retry.
		return { status: "retry_required", codes: ["network-error"] };
	} finally {
		clearTimeout(timer);
	}
}
