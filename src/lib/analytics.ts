/**
 * Site analytics events (PRD §13). No analytics script is installed yet; this sends to
 * GA4 (gtag) and Google Tag Manager (dataLayer) when they're present and does nothing
 * otherwise, so call sites don't change when GA4 is added.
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
