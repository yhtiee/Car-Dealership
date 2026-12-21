/**
 * Site analytics events (PRD §13). Sends to GA4 (gtag) or Google Tag Manager (dataLayer)
 * when they're present and does nothing otherwise. GTM (VITE_GTM_ID) loads from the
 * root document's <head> on every public page; GA4 / Meta Pixel load only after consent.
 */

type Params = Record<string, string | number | boolean | undefined>;

declare global {
	interface Window {
		gtag?: (...args: unknown[]) => void;
		dataLayer?: unknown[];
	}
}

export function trackEvent(name: string, params: Params = {}): void {
	if (typeof window === "undefined") return;
	try {
		if (typeof window.gtag === "function") window.gtag("event", name, params);
		else if (Array.isArray(window.dataLayer))
			window.dataLayer.push({ event: name, ...params });
	} catch {
		// Analytics must never break a click.
	}
}

/**
 * Third-party tracking IDs (set in the deploy env, inlined at build time). Empty = not
 * installed: no script loads and the Privacy Policy does not list it.
 */
export const tracking = {
	ga4Id: ((import.meta.env.VITE_GA4_ID as string | undefined) ?? "").trim(),
	metaPixelId: (
		(import.meta.env.VITE_META_PIXEL_ID as string | undefined) ?? ""
	).trim(),
};

/** Consent-gated trackers only. GTM loads for every visitor and doesn't show the banner. */
export const hasTracking = Boolean(tracking.ga4Id || tracking.metaPixelId);

/** Google Tag Manager container ID (e.g. GTM-XXXXXXX). Empty = GTM not installed. */
export const gtmId = (
	(import.meta.env.VITE_GTM_ID as string | undefined) ?? ""
).trim();

const GTM_ID_PATTERN = /^GTM-[A-Z0-9]+$/;

/** Google's standard GTM <head> bootstrap. Returns "" for a malformed ID. */
export function gtmHeadScript(id: string): string {
	if (!GTM_ID_PATTERN.test(id)) return "";
	return `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(id)});`;
}

/** True when a well-formed GTM container ID is configured. */
export const hasGtm = GTM_ID_PATTERN.test(gtmId);

export type TrackingConsent = "granted" | "denied";
export const CONSENT_COOKIE = "ar-cookie-consent";

export function readTrackingConsent(): TrackingConsent | null {
	if (typeof document === "undefined") return null;
	const m = document.cookie.match(
		/(?:^|;\s*)ar-cookie-consent=(granted|denied)/,
	);
	return m ? (m[1] as TrackingConsent) : null;
}

export function saveTrackingConsent(value: TrackingConsent): void {
	// biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API isn't in Safari < 18.4; a single non-sensitive preference cookie
	document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax`;
}

/** Load GA4 / Meta Pixel. Only ever called after the visitor accepts analytics cookies. */
export function loadTrackingScripts(): void {
	if (typeof window === "undefined") return;
	const w = window as Window & {
		__arTrackingLoaded?: boolean;
		fbq?: ((...args: unknown[]) => void) & {
			callMethod?: (...a: unknown[]) => void;
			queue?: unknown[];
			loaded?: boolean;
			version?: string;
			push?: unknown;
		};
		_fbq?: unknown;
	};
	if (w.__arTrackingLoaded) return;
	w.__arTrackingLoaded = true;

	if (tracking.ga4Id) {
		const s = document.createElement("script");
		s.async = true;
		s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tracking.ga4Id)}`;
		document.head.appendChild(s);
		w.dataLayer = w.dataLayer || [];
		w.gtag = (...args: unknown[]) => {
			w.dataLayer?.push(args);
		};
		w.gtag("js", new Date());
		w.gtag("config", tracking.ga4Id, { anonymize_ip: true });
	}

	if (tracking.metaPixelId) {
		const fbq = ((...args: unknown[]) => {
			if (fbq.callMethod) fbq.callMethod(...args);
			else fbq.queue?.push(args);
		}) as NonNullable<typeof w.fbq>;
		fbq.queue = [];
		fbq.loaded = true;
		fbq.version = "2.0";
		fbq.push = fbq;
		w.fbq = fbq;
		w._fbq = fbq;
		const s = document.createElement("script");
		s.async = true;
		s.src = "https://connect.facebook.net/en_US/fbevents.js";
		document.head.appendChild(s);
		fbq("init", tracking.metaPixelId);
		fbq("track", "PageView");
	}
}
