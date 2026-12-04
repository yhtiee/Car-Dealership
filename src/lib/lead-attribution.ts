/**
 * Marketing attribution for leads (PRD LD-02): where the visitor first landed,
 * the external referrer, and UTM campaign tags. First touch is kept for the browser tab.
 */
const KEY = "ar_landing_v1";
const UTM_KEYS = [
	"utm_source",
	"utm_medium",
	"utm_campaign",
	"utm_term",
	"utm_content",
] as const;

interface Landing {
	landingUrl: string;
	referrer: string;
}

/** Call once on page load: remembers the first page and referrer of this visit. */
export function captureLandingAttribution(): void {
	if (typeof window === "undefined") return;
	try {
		if (window.sessionStorage.getItem(KEY)) return;
		const external =
			document.referrer && !document.referrer.startsWith(window.location.origin)
				? document.referrer
				: "";
		const landing: Landing = {
			landingUrl: window.location.href,
			referrer: external,
		};
		window.sessionStorage.setItem(KEY, JSON.stringify(landing));
	} catch {
		// Storage can be blocked (private mode); attribution is best-effort.
	}
}

export function getLeadAttribution():
	| {
			pageUrl: string;
			landingUrl: string;
			referrer: string;
			utm: Record<string, string>;
	  }
	| undefined {
	if (typeof window === "undefined") return undefined;
	let landing: Landing = { landingUrl: window.location.href, referrer: "" };
	try {
		const raw = window.sessionStorage.getItem(KEY);
		if (raw) landing = JSON.parse(raw) as Landing;
	} catch {
		// ignore
	}
	const utm: Record<string, string> = {};
	for (const url of [landing.landingUrl, window.location.href]) {
		try {
			const params = new URL(url).searchParams;
			for (const k of UTM_KEYS) {
				const val = params.get(k);
				if (val && !utm[k]) utm[k] = val.slice(0, 120);
			}
		} catch {
			// ignore malformed URL
		}
	}
	return {
		pageUrl: window.location.href.slice(0, 500),
		landingUrl: landing.landingUrl.slice(0, 500),
		referrer: landing.referrer.slice(0, 500),
		utm,
	};
}
