/// <reference types="vite/client" />
import { TanStackDevtools } from "@tanstack/react-devtools";
import {
	createRootRoute,
	type ErrorComponentProps,
	HeadContent,
	Link,
	redirect,
	Scripts,
	useMatches,
	useRouter,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { MotionConfig } from "motion/react";
import { type ReactNode, useEffect, useMemo } from "react";
import { CookieConsent } from "#/components/common/cookie-consent";
import { MobileActionBar } from "#/components/layout/mobile-action-bar";
import { SiteFooter } from "#/components/layout/site-footer";
import { SiteHeader } from "#/components/layout/site-header";
import { Button } from "#/components/ui/button";
import { Toaster } from "#/components/ui/sonner";
import { gtmHeadScript, gtmId, hasGtm } from "#/lib/analytics";
import { DealerProvider, toDealerInfo } from "#/lib/dealer";
import { captureLandingAttribution } from "#/lib/lead-attribution";
import { seo } from "#/lib/seo";
import { isPublicRouteEnabled, site } from "#/lib/site";
import {
	getTheme,
	THEME_INIT_SCRIPT,
	ThemeProvider,
	useThemeState,
} from "#/lib/theme";
import { getPublicDealerFn } from "#/server/locations.functions";
import appCss from "../styles.css?url";

declare module "@tanstack/react-router" {
	interface StaticDataRouteOption {
		/** The route renders its own mobile action bar (e.g. vehicle page → "Availability"). */
		customMobileBar?: boolean;
		/** Admin routes render their own isolated shell (no public header/footer/mobile bar). */
		isAdmin?: boolean;
	}
}

export const Route = createRootRoute({
	beforeLoad: ({ location }) => {
		if (!isPublicRouteEnabled(location.pathname)) {
			throw redirect({ to: "/" });
		}
		return { theme: getTheme() };
	},
	/** Dealer contact details and hours (Admin → Locations), shared by every page. */
	loader: () => getPublicDealerFn(),
	staleTime: 5 * 60_000,
	head: () => {
		const base = seo({
			title: `Used Cars, SUVs & Trucks in Everett, WA | ${site.name}`,
			description: site.tagline,
		});
		return {
			meta: [
				{ charSet: "utf-8" },
				{
					name: "viewport",
					content: "width=device-width, initial-scale=1, viewport-fit=cover",
				},
				{ name: "theme-color", content: "#000000" },
				{ name: "format-detection", content: "telephone=no" },
				...base.meta,
			],
			links: [
				{ rel: "stylesheet", href: appCss },
				{ rel: "preconnect", href: "https://images.unsplash.com" },
				{ rel: "icon", href: "/favicon.ico", sizes: "48x48" },
				{
					rel: "icon",
					href: "/brand/icon-192.png",
					type: "image/png",
					sizes: "192x192",
				},
				{ rel: "apple-touch-icon", href: "/brand/apple-touch-icon.png" },
			],
		};
	},
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
	errorComponent: RootErrorBoundary,
});

function RootDocument({ children }: { children: ReactNode }) {
	const { theme: initialTheme } = Route.useRouteContext();
	const theme = useThemeState(initialTheme);
	const dealerLocation = Route.useLoaderData();
	const dealer = useMemo(() => toDealerInfo(dealerLocation), [dealerLocation]);
	const matches = useMatches();
	const customBar = matches.some((m) => m.staticData?.customMobileBar);
	const isAdmin = matches.some(
		(m) => m.staticData?.isAdmin || m.pathname.startsWith("/admin"),
	);
	/** Google Tag Manager on every public page; never on admin screens. */
	const loadGtm = hasGtm && !isAdmin;

	useEffect(() => {
		captureLandingAttribution();
	}, []);

	useEffect(() => {
		if (!site.features.homeDemoOnly || isAdmin) return;
		const isBlockedAnchor = (target: EventTarget | null) => {
			if (!(target instanceof Element)) return false;
			const anchor = target.closest("a[href]");
			if (!(anchor instanceof HTMLAnchorElement)) return false;
			const rawHref = anchor.getAttribute("href");
			if (!rawHref || rawHref === "#") return true;
			if (rawHref.startsWith("#")) return false;
			try {
				const url = new URL(anchor.href, window.location.origin);
				if (isPublicRouteEnabled(url.pathname)) return false;
				return url.origin === window.location.origin;
			} catch {
				return false;
			}
		};
		const blockMouse = (e: MouseEvent) => {
			if (!isBlockedAnchor(e.target)) return;
			e.preventDefault();
			e.stopPropagation();
		};
		const blockKey = (e: KeyboardEvent) => {
			if (e.key !== "Enter" || !isBlockedAnchor(e.target)) return;
			e.preventDefault();
			e.stopPropagation();
		};
		document.addEventListener("click", blockMouse, true);
		document.addEventListener("auxclick", blockMouse, true);
		document.addEventListener("keydown", blockKey, true);
		return () => {
			document.removeEventListener("click", blockMouse, true);
			document.removeEventListener("auxclick", blockMouse, true);
			document.removeEventListener("keydown", blockKey, true);
		};
	}, [isAdmin]);

	return (
		<html
			lang="en"
			data-theme={theme.theme}
			data-demo-home={
				site.features.homeDemoOnly && !isAdmin ? "true" : undefined
			}
			suppressHydrationWarning
		>
			<head>
				<HeadContent />
				{loadGtm && (
					<script
						// biome-ignore lint/security/noDangerouslySetInnerHtml: Google Tag Manager bootstrap; ID is validated against GTM-[A-Z0-9]+
						dangerouslySetInnerHTML={{ __html: gtmHeadScript(gtmId) }}
					/>
				)}
				<script
					// biome-ignore lint/security/noDangerouslySetInnerHtml: Static pre-paint device theme detector (no user input)
					dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
				/>
			</head>
			<body>
				{loadGtm && (
					<noscript>
						<iframe
							title="Google Tag Manager"
							src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`}
							height="0"
							width="0"
							style={{ display: "none", visibility: "hidden" }}
						/>
					</noscript>
				)}
				<ThemeProvider value={theme}>
					<DealerProvider value={dealer}>
						<MotionConfig reducedMotion="user">
							{isAdmin ? (
								<>
									{children}
									<Toaster />
								</>
							) : (
								<>
									<a
										href="#main"
										className="absolute -top-16 left-4 z-[100] rounded-[var(--radius)] bg-primary px-4 py-2.5 text-primary-foreground focus:top-3"
									>
										Skip to content
									</a>
									<SiteHeader />
									<main id="main">{children}</main>
									<SiteFooter />
									{!customBar && <MobileActionBar />}
									<CookieConsent />
									<Toaster />
								</>
							)}
						</MotionConfig>
					</DealerProvider>
				</ThemeProvider>
				{import.meta.env.DEV && (
					<TanStackDevtools
						config={{ position: "bottom-right" }}
						plugins={[
							{
								name: "TanStack Router",
								render: <TanStackRouterDevtoolsPanel />,
							},
						]}
					/>
				)}
				<Scripts />
			</body>
		</html>
	);
}

function RootErrorBoundary({ error, reset }: ErrorComponentProps) {
	const router = useRouter();
	return (
		<section className="container-page grid min-h-[70svh] place-content-center justify-items-center gap-4 pt-[var(--hdr-h)] text-center">
			<p className="kicker">Connection error</p>
			<h1 className="h-section">Couldn't load inventory right now.</h1>
			<p className="lead max-w-[46ch]">
				There was a temporary issue connecting to the database. Please try again
				in a moment.
			</p>
			{import.meta.env.DEV && error instanceof Error && (
				<p className="max-w-xl rounded-md border bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
					{error.message.slice(0, 220)}
				</p>
			)}
			<div className="mt-2 flex flex-wrap justify-center gap-3">
				<Button
					type="button"
					onClick={() => {
						reset();
						void router.invalidate();
					}}
				>
					Try again
				</Button>
				<Button asChild variant="outline">
					<Link to="/">Reload home</Link>
				</Button>
			</div>
		</section>
	);
}

function NotFound() {
	return (
		<section className="container-page grid min-h-[70svh] place-content-center justify-items-center gap-4 pt-[var(--hdr-h)] text-center">
			<p className="kicker">404</p>
			<h1 className="h-section">This one's driven off.</h1>
			<p className="lead max-w-[42ch]">
				The page or vehicle you're looking for isn't here any more. It may have
				sold.
			</p>
			<div className="mt-2 flex flex-wrap justify-center gap-3">
				<Button asChild>
					<Link to="/inventory">Browse inventory</Link>
				</Button>
				<Button asChild variant="outline">
					<Link to="/">Home</Link>
				</Button>
			</div>
		</section>
	);
}
