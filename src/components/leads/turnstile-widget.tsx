import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "#/lib/site";
import { useTheme } from "#/lib/theme";

const TURNSTILE_SCRIPT_ID = "cf-turnstile-api";
const TURNSTILE_SCRIPT_SRC =
	"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileRenderOptions {
	sitekey: string;
	action?: string;
	theme?: "light" | "dark" | "auto";
	appearance?: "always" | "execute" | "interaction-only";
	"refresh-expired"?: "auto" | "manual" | "never";
	callback?: (token: string) => void;
	"expired-callback"?: () => void;
	"error-callback"?: (errorCode?: string) => void;
}

interface TurnstileApi {
	render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
	reset: (widgetId?: string) => void;
	remove: (widgetId?: string) => void;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

let scriptLoadPromise: Promise<TurnstileApi | null> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi | null> {
	if (typeof window === "undefined") return Promise.resolve(null);
	if (window.turnstile) return Promise.resolve(window.turnstile);
	if (scriptLoadPromise) return scriptLoadPromise;

	scriptLoadPromise = new Promise<TurnstileApi | null>((resolve) => {
		const finish = () => resolve(window.turnstile ?? null);
		const existing = document.getElementById(
			TURNSTILE_SCRIPT_ID,
		) as HTMLScriptElement | null;
		if (existing) {
			if (window.turnstile) {
				finish();
				return;
			}
			existing.addEventListener("load", finish, { once: true });
			existing.addEventListener("error", () => resolve(null), { once: true });
			return;
		}
		const script = document.createElement("script");
		script.id = TURNSTILE_SCRIPT_ID;
		script.src = TURNSTILE_SCRIPT_SRC;
		script.async = true;
		script.defer = true;
		script.onload = finish;
		script.onerror = () => {
			scriptLoadPromise = null;
			resolve(null);
		};
		document.head.appendChild(script);
	});
	return scriptLoadPromise;
}

export function getTurnstileSiteKey(): string {
	return (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
}

/**
 * Invisible-first Cloudflare Turnstile widget (PRD §12.3).
 * Uses `appearance="interaction-only"` so real visitors see nothing unless challenged.
 * Renders nothing when VITE_TURNSTILE_SITE_KEY is not configured.
 */
export function TurnstileWidget({
	action,
	onToken,
	onError,
	resetKey = 0,
	className,
}: {
	action: string;
	onToken: (token: string | null) => void;
	onError?: (hasError: boolean) => void;
	resetKey?: number;
	className?: string;
}) {
	const siteKey = getTurnstileSiteKey();
	const { theme } = useTheme();
	const containerRef = useRef<HTMLDivElement>(null);
	const widgetIdRef = useRef<string | null>(null);
	const onTokenRef = useRef(onToken);
	const onErrorRef = useRef(onError);
	onTokenRef.current = onToken;
	onErrorRef.current = onError;

	useEffect(() => {
		if (!siteKey) return;
		let cancelled = false;

		void loadTurnstileScript().then((api) => {
			if (cancelled || !api || !containerRef.current) {
				if (!cancelled && !api) onErrorRef.current?.(true);
				return;
			}
			if (widgetIdRef.current) {
				try {
					api.remove(widgetIdRef.current);
				} catch {
					// ignore cleanup error
				}
				widgetIdRef.current = null;
			}
			widgetIdRef.current = api.render(containerRef.current, {
				sitekey: siteKey,
				action,
				theme: theme === "dark" ? "dark" : "light",
				appearance: "interaction-only",
				"refresh-expired": "auto",
				callback: (token) => {
					onErrorRef.current?.(false);
					onTokenRef.current(token);
				},
				"expired-callback": () => {
					onTokenRef.current(null);
				},
				"error-callback": () => {
					onTokenRef.current(null);
					onErrorRef.current?.(true);
				},
			});
		});

		return () => {
			cancelled = true;
			if (widgetIdRef.current && window.turnstile) {
				try {
					window.turnstile.remove(widgetIdRef.current);
				} catch {
					// ignore cleanup error
				}
				widgetIdRef.current = null;
			}
		};
	}, [siteKey, action, theme]);

	useEffect(() => {
		if (!resetKey || !widgetIdRef.current || !window.turnstile) return;
		onTokenRef.current(null);
		try {
			window.turnstile.reset(widgetIdRef.current);
		} catch {
			// ignore reset error
		}
	}, [resetKey]);

	if (!siteKey) return null;
	return <div ref={containerRef} className={className} />;
}

/** Off-screen honeypot input hidden from people and assistive technology (PRD §12.3). */
export function HoneypotField({
	value,
	onChange,
}: {
	value: string;
	onChange: (next: string) => void;
}) {
	return (
		<input
			name="website"
			tabIndex={-1}
			autoComplete="new-password"
			aria-hidden="true"
			className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
			value={value}
			onChange={(e) => onChange(e.target.value)}
		/>
	);
}

/** Shared state for Turnstile token, honeypot, and form-start timestamp across all lead forms. */
export function useSpamGuard() {
	const [website, setWebsite] = useState("");
	const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
	const [turnstileError, setTurnstileError] = useState(false);
	const [resetKey, setResetKey] = useState(0);
	const startedAtRef = useRef<number>(Date.now());
	const turnstileConfigured = Boolean(getTurnstileSiteKey());

	const resetTurnstile = useCallback(() => {
		setTurnstileToken(null);
		setResetKey((k) => k + 1);
	}, []);

	const resetAll = useCallback(() => {
		setWebsite("");
		setTurnstileToken(null);
		setTurnstileError(false);
		startedAtRef.current = Date.now();
		setResetKey((k) => k + 1);
	}, []);

	return {
		website,
		setWebsite,
		turnstileToken,
		setTurnstileToken,
		turnstileError,
		setTurnstileError,
		resetKey,
		resetTurnstile,
		resetAll,
		turnstileConfigured,
		getPayload: () => ({
			website: website || undefined,
			turnstileToken: turnstileToken || undefined,
			formStartedAt: startedAtRef.current,
		}),
	};
}

/** Formats user-facing errors from submitLead cleanly (rate limits, security check, SSN). */
export function leadSubmitErrorMessage(err: unknown): string {
	const raw = err instanceof Error ? err.message : "";
	if (/Social Security/i.test(raw)) {
		return "Please remove anything that looks like a Social Security number from your message.";
	}
	if (/security check|several requests/i.test(raw)) {
		return raw;
	}
	return site.phone
		? `Something went wrong. Please try again or call us on ${site.phone}.`
		: "Something went wrong. Please try again or reach out via our contact page.";
}
