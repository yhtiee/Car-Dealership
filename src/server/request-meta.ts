import { getRequestHeader } from "@tanstack/react-start/server";
import { hmacSha256 } from "#/server/auth/crypto";
import { getServerEnv } from "#/server/env";

const BOT_UA =
	/bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|vercel-screenshot|lighthouse|headless|curl|wget|python-requests|axios|node-fetch/i;

export function requestUserAgent(): string {
	return (getRequestHeader("user-agent") ?? "").slice(0, 300);
}

/** True for search engines, link previewers and scripts (not counted as views). */
export function isLikelyBot(userAgent = requestUserAgent()): boolean {
	return !userAgent || BOT_UA.test(userAgent);
}

export function deviceTypeFrom(userAgent: string): string {
	if (/ipad|tablet/i.test(userAgent)) return "tablet";
	if (/mobi|iphone|android/i.test(userAgent)) return "mobile";
	if (!userAgent) return "unknown";
	return "desktop";
}

/** Raw client IP from proxy headers. Used only for Turnstile remoteip; never persisted. */
export function requestRawIp(): string {
	return (
		getRequestHeader("cf-connecting-ip")?.trim() ||
		getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ||
		getRequestHeader("x-real-ip")?.trim() ||
		""
	);
}

/** Keyed hash of the visitor IP: enough for rate limits, without storing the raw address. */
export function requestIpHash(): string {
	const ip = requestRawIp();
	if (!ip) return "";
	return hmacSha256(getServerEnv().AUTH_SECRET, `ip:${ip}`).slice(0, 32);
}
