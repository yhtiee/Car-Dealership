import { createFileRoute } from "@tanstack/react-router";
import { site } from "#/lib/site";

/** robots.txt built from the site URL so the sitemap link is always the real domain. */
export const Route = createFileRoute("/robots.txt")({
	server: {
		handlers: {
			GET: () => {
				const base = site.url.replace(/\/$/, "");
				const body = `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${base}/sitemap.xml\n`;
				return new Response(body, {
					headers: { "Content-Type": "text/plain; charset=utf-8" },
				});
			},
		},
	},
});
