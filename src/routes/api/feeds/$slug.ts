import { createFileRoute } from "@tanstack/react-router";

/** Public/tokenized marketplace inventory pull feed (PRD FX-05, SEO-10). */
export const Route = createFileRoute("/api/feeds/$slug")({
	server: {
		handlers: {
			GET: async ({ params, request }) => {
				const [
					{ eq },
					{ photoUrl },
					{ FALLBACK_LOCATION, toVehicleLocation },
					{ generateMarketplaceFeed },
					{ site },
					{ constantTimeHexEqual, sha256 },
					{ getDb },
					{
						feedRunLogsTable,
						marketplaceFeedsTable,
						vehicleFeedOverridesTable,
					},
					{ inventory },
				] = await Promise.all([
					import("drizzle-orm"),
					import("#/lib/images"),
					import("#/lib/locations"),
					import("#/lib/marketplace-feeds"),
					import("#/lib/site"),
					import("#/server/auth/crypto"),
					import("#/server/db"),
					import("#/server/db/schema"),
					import("#/server/inventory-repository"),
				]);

				const db = getDb();
				const [feed] = await db
					.select()
					.from(marketplaceFeedsTable)
					.where(eq(marketplaceFeedsTable.slug, params.slug))
					.limit(1);

				if (!feed || !feed.enabled) {
					return new Response("Feed not found", { status: 404 });
				}

				if (feed.pullTokenHash) {
					const url = new URL(request.url);
					const qToken = url.searchParams.get("token")?.trim() ?? "";
					const authHeader = request.headers.get("authorization") ?? "";
					const bToken =
						authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
					const presented = qToken || bToken;
					if (
						!presented ||
						!constantTimeHexEqual(sha256(presented), feed.pullTokenHash)
					) {
						return new Response("Unauthorized", { status: 401 });
					}
				}

				const started = Date.now();
				const [{ items }, overrides] = await Promise.all([
					inventory.list({ sort: "newest", page: 1000 }),
					db
						.select()
						.from(vehicleFeedOverridesTable)
						.where(eq(vehicleFeedOverridesTable.feedId, feed.id)),
				]);

				const overrideMap = new Map(overrides.map((o) => [o.vehicleId, o]));
				const fallbackLoc = toVehicleLocation(FALLBACK_LOCATION);

				const candidates = items.map((v) => {
					const urls: string[] = [];
					for (const item of v.gallery ?? []) {
						if (item.url) urls.push(item.url);
						else if (item.photoKey) urls.push(photoUrl(item.photoKey, 1400));
					}
					if (urls.length === 0 && v.coverImageUrl) urls.push(v.coverImageUrl);
					const ov = overrideMap.get(v.id);
					return {
						vehicle: v,
						photoUrls: urls,
						location: v.location ?? fallbackLoc,
						override: ov
							? {
									excluded: ov.excluded,
									customPrice: ov.customPrice,
									customTitle: ov.customTitle,
								}
							: undefined,
					};
				});

				const generated = generateMarketplaceFeed({
					channel: feed.channel as Parameters<
						typeof generateMarketplaceFeed
					>[0]["channel"],
					format: feed.format as "tsv" | "csv" | "json",
					candidates,
					rules: feed.rules ?? {},
					baseUrl: site.url,
				});

				const durationMs = Date.now() - started;
				await Promise.all([
					db
						.update(marketplaceFeedsTable)
						.set({
							lastGeneratedAt: new Date(),
							lastVehicleCount: generated.exportedCount,
							lastWarningCount: generated.issues.length,
						})
						.where(eq(marketplaceFeedsTable.id, feed.id)),
					db.insert(feedRunLogsTable).values({
						feedId: feed.id,
						trigger: "pull",
						status: "success",
						totalCandidates: candidates.length,
						exportedCount: generated.exportedCount,
						skippedCount: generated.skippedCount,
						validationIssues: generated.issues.slice(
							0,
							50,
						) as unknown as Record<string, unknown>[],
						durationMs,
					}),
				]).catch(() => {});

				const etag = `"${sha256(generated.content).slice(0, 16)}"`;
				return new Response(generated.content, {
					headers: {
						"Content-Type": generated.contentType,
						"Cache-Control": "public, max-age=300",
						ETag: etag,
					},
				});
			},
		},
	},
});
