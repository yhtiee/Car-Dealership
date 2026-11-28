import { createIsomorphicFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import {
	createContext,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";

/**
 * Theme: dark (default) or light, stored in a cookie so the server renders the right
 * <html data-theme> and the right hero photo on first paint (no flash, no swap).
 */
export type Theme = "dark" | "light";
export const THEME_COOKIE = "noir-theme";

const parse = (v: string | undefined | null): Theme =>
	v === "light" ? "light" : "dark";

export const getTheme = createIsomorphicFn()
	.server((): Theme => parse(getCookie(THEME_COOKIE)))
	.client((): Theme => parse(document.documentElement.dataset.theme));

interface ThemeContextValue {
	theme: Theme;
	setTheme: (t: Theme) => void;
	toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useThemeState(initial: Theme): ThemeContextValue {
	const [theme, setState] = useState<Theme>(initial);
	const setTheme = useCallback((t: Theme) => {
		const apply = () => {
			document.documentElement.dataset.theme = t;
			// biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API isn't in Safari < 18.4; a single non-sensitive preference cookie
			document.cookie = `${THEME_COOKIE}=${t}; Path=/; Max-Age=31536000; SameSite=Lax`;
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
