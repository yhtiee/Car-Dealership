import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { site } from "#/lib/site";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	const router = createTanStackRouter({
		routeTree,
		scrollRestoration: true,
		defaultPreload: site.features.homeDemoOnly ? false : "intent",
		// Keep preloaded and visited route data warm for 60s unless explicitly invalidated.
		defaultStaleTime: 60_000,
		defaultPreloadStaleTime: 60_000,
	});

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
