import { createFileRoute } from "@tanstack/react-router";
import { isPublicRouteEnabled, legalNav, primaryNav, site } from "#/lib/site";

function xmlEscape(s: string): string {
	return s
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");
}

/** sitemap.xml: public pages plus every listed vehicle (PRD §14.2). */
export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				const base = site.url.replace(/\/$/, "");
				const pages = [
					"/",
					...primaryNav.map((n) => n.to),
					...legalNav.map((n) => n.to),
				].filter((p) => isPublicRouteEnabled(p));
				// Imported here so the database code never ships in the browser bundle.
				const [{ inventory }, { getPublicLocations }, blog] = await Promise.all(
					[
						import("#/server/inventory-repository"),
						import("#/server/locations"),
						import("#/server/blog"),
					],
				);
				const [{ items }, pubLocations, blogPosts] = await Promise.all([
					inventory.list({ sort: "newest", page: 1000 }),
					getPublicLocations(),
					isPublicRouteEnabled("/blog")
						? blog.listAllPublishedSummaries().catch(() => [])
						: Promise.resolve([]),
				]);

				const locationUrls = pubLocations.isMulti
					? [
							`<url><loc>${xmlEscape(`${base}/locations`)}</loc></url>`,
							...pubLocations.locations.map(
								(l) =>
									`<url><loc>${xmlEscape(`${base}/locations/${l.slug}`)}</loc></url>`,
							),
						]
					: [];

				const urls = [
					...pages.map((p) => `<url><loc>${xmlEscape(base + p)}</loc></url>`),
					...locationUrls,
					...blogPosts.map(
						(p) =>
							`<url><loc>${xmlEscape(`${base}/blog/${p.slug}`)}</loc><lastmod>${p.updatedAt.slice(0, 10)}</lastmod></url>`,
					),
					...items.map(
						(v) =>
							`<url><loc>${xmlEscape(`${base}/vehicle/${v.slug}`)}</loc><lastmod>${v.listedAt.slice(0, 10)}</lastmod></url>`,
					),
				];
				const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
				return new Response(body, {
					headers: {
						"Content-Type": "application/xml; charset=utf-8",
						"Cache-Control": "public, max-age=900",
					},
				});
			},
		},
	},
});
