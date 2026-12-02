import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";

/**
 * Theme: auto-detects the user's device preference (prefers-color-scheme) on first visit
 * when no manual choice cookie exists. Once the user toggles the theme manually, their
 * choice is saved in a cookie and respected across both the homepage and admin dashboard.
 */
export type Theme = "dark" | "light";
export const THEME_COOKIE = "noir-theme";

const parseSaved = (v: string | undefined | null): Theme | null =>
	v === "light" ? "light" : v === "dark" ? "dark" : null;

function readClientCookie(): Theme | null {
	if (typeof document === "undefined") return null;
	const match = document.cookie.match(
		new RegExp(`(?:^|;\\s*)${THEME_COOKIE}=(dark|light)(?:;|$)`),
	);
	return parseSaved(match?.[1]);
}

function detectDeviceTheme(): Theme {
	if (typeof window === "undefined" || !window.matchMedia) return "dark";
	return window.matchMedia("(prefers-color-scheme: light)").matches
		? "light"
		: "dark";
}

/** Pre-paint script placed in <head> so first paint matches device theme with zero flash. */
export const THEME_INIT_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|;\\s*)noir-theme=(dark|light)(?:;|$)/);var t=m?m[1]:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=t;}catch(e){}})();`;

export const getTheme = createIsomorphicFn()
	.server((): Theme | null => parseSaved(getCookie(THEME_COOKIE)))
	.client((): Theme | null => readClientCookie());

interface ThemeContextValue {
	theme: Theme;
	setTheme: (t: Theme) => void;
	toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useThemeState(initialSaved: Theme | null): ThemeContextValue {
	const [hasExplicitChoice, setHasExplicitChoice] = useState(
		initialSaved !== null,
	);
	const [theme, setState] = useState<Theme>(initialSaved ?? "dark");

	// When the user hasn't manually overridden the theme, follow the device's color scheme.
	useEffect(() => {
		if (hasExplicitChoice) return;
		const applySystem = () => {
			const sys = detectDeviceTheme();
			document.documentElement.dataset.theme = sys;
			setState(sys);
		};
		applySystem();

		const mq = window.matchMedia?.("(prefers-color-scheme: light)");
		if (!mq) return;
		mq.addEventListener("change", applySystem);
		return () => mq.removeEventListener("change", applySystem);
	}, [hasExplicitChoice]);

	const setTheme = useCallback((t: Theme) => {
		const apply = () => {
			document.documentElement.dataset.theme = t;
			// biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API isn't in Safari < 18.4; a single non-sensitive preference cookie
			document.cookie = `${THEME_COOKIE}=${t}; Path=/; Max-Age=31536000; SameSite=Lax`;
			setHasExplicitChoice(true);
			setState(t);
		};
		const reduced = window.matchMedia?.(
			"(prefers-reduced-motion: reduce)",
		).matches;
		const doc = document as Document & {
			startViewTransition?: (cb: () => void) => unknown;
		};
		if (doc.startViewTransition && !reduced) doc.startViewTransition(apply);
		else apply();
	}, []);

	return useMemo(
		() => ({
			theme,
			setTheme,
			toggle: () => setTheme(theme === "dark" ? "light" : "dark"),
		}),
		[theme, setTheme],
	);
}

export const ThemeProvider = ThemeContext.Provider;

export function useTheme(): ThemeContextValue {
	const ctx = useContext(ThemeContext);
	if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
	return ctx;
}
