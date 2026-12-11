import { createServerFn } from "@tanstack/react-start";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { photoUrl } from "#/lib/images";
import {
	FALLBACK_LOCATION,
	locationSlug,
	toVehicleLocation,
} from "#/lib/locations";
import {
	type FeedFormat,
	generateMarketplaceFeed,
	MARKETPLACE_CHANNELS,
	type MarketplaceChannel,
} from "#/lib/marketplace-feeds";
import { site } from "#/lib/site";
import { generateOpaqueToken, sha256 } from "#/server/auth/crypto";
import { recordAuditLog, requirePermission } from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import {
	marketplaceFeedsTable,
	vehicleFeedOverridesTable,
} from "#/server/db/schema";
import { inventory } from "#/server/inventory-repository";

const feedInputSchema = z.object({
	id: z.string().uuid().optional(),
	name: z.string().trim().min(2).max(120),
	slug: z.string().trim().max(64).default(""),
	channel: z.enum(MARKETPLACE_CHANNELS),
	format: z.enum(["tsv", "csv", "json"]).default("csv"),
	enabled: z.boolean().default(true),
	requireToken: z.boolean().default(false),
	rules: z
		.object({
			locationIds: z.array(z.string().uuid()).optional(),
			includeStatuses: z.array(z.string()).optional(),
			excludeCallForPrice: z.boolean().optional(),
			minPhotos: z.number().int().min(0).max(20).optional(),
			requireVin: z.boolean().optional(),
			utmSource: z.string().max(60).optional(),
			utmMedium: z.string().max(60).optional(),
			utmCampaign: z.string().max(60).optional(),
			dealerChannelId: z.string().max(80).optional(),
		})
		.default({}),
});

export const adminListFeedsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("integrations.manage");
		const db = getDb();
		const rows = await withDbRetry(() =>
			db
				.select()
				.from(marketplaceFeedsTable)
				.orderBy(asc(marketplaceFeedsTable.name)),
		);
		return rows.map((r) => ({
			id: r.id,
			slug: r.slug,
			name: r.name,
			channel: r.channel as MarketplaceChannel,
			format: r.format as FeedFormat,
			enabled: r.enabled,
			isProtected: Boolean(r.pullTokenHash),
			rules: r.rules ?? {},
			lastGeneratedAt: r.lastGeneratedAt?.toISOString() ?? null,
			lastVehicleCount: r.lastVehicleCount,
			lastWarningCount: r.lastWarningCount,
		}));
	},
);

export const adminSaveFeedFn = createServerFn({ method: "POST" })
	.validator(feedInputSchema)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const slug = locationSlug(data.slug || data.name);
		if (!slug) throw new Error("Enter a valid feed name or slug.");

		const db = getDb();
		let freshToken: string | null = null;
		const now = new Date();

		if (data.id) {
			const [existing] = await db
				.select()
				.from(marketplaceFeedsTable)
				.where(eq(marketplaceFeedsTable.id, data.id))
				.limit(1);
			if (!existing) throw new Error("Feed not found.");

			let pullTokenHash = existing.pullTokenHash;
			if (data.requireToken && !pullTokenHash) {
				freshToken = generateOpaqueToken(24);
				pullTokenHash = sha256(freshToken);
			} else if (!data.requireToken) {
				pullTokenHash = "";
			}

			await db
				.update(marketplaceFeedsTable)
				.set({
					name: data.name,
					slug,
					channel: data.channel,
					format: data.format,
					enabled: data.enabled,
					pullTokenHash,
					rules: data.rules,
					updatedAt: now,
				})
				.where(eq(marketplaceFeedsTable.id, existing.id));
		} else {
			if (data.requireToken) {
				freshToken = generateOpaqueToken(24);
			}
			await db.insert(marketplaceFeedsTable).values({
				name: data.name,
				slug,
				channel: data.channel,
				format: data.format,
				enabled: data.enabled,
				pullTokenHash: freshToken ? sha256(freshToken) : "",
				rules: data.rules,
			});
		}

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "feed_saved",
			summary: `Saved marketplace feed ${data.name} (/api/feeds/${slug})`,
		});

		return {
			ok: true as const,
			slug,
			freshToken,
		};
	});

export const adminRotateFeedTokenFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const freshToken = generateOpaqueToken(24);
		const db = getDb();
		const [row] = await db
			.update(marketplaceFeedsTable)
			.set({ pullTokenHash: sha256(freshToken), updatedAt: new Date() })
			.where(eq(marketplaceFeedsTable.id, data.id))
			.returning({
				name: marketplaceFeedsTable.name,
				slug: marketplaceFeedsTable.slug,
			});
		if (!row) throw new Error("Feed not found.");
		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "feed_token_rotated",
			summary: `Rotated access token for feed ${row.name}`,
		});
		return { ok: true as const, slug: row.slug, freshToken };
	});

/** Pre-flight validation & sample output preview for any configured feed. */
export const adminPreviewFeedFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		await requirePermission("integrations.manage");
		const db = getDb();
		const [feed] = await db
			.select()
			.from(marketplaceFeedsTable)
			.where(eq(marketplaceFeedsTable.id, data.id))
			.limit(1);
		if (!feed) throw new Error("Feed not found.");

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
			channel: feed.channel as MarketplaceChannel,
			format: feed.format as FeedFormat,
			candidates,
			rules: feed.rules ?? {},
			baseUrl: site.url,
		});

		return {
			totalCandidates: candidates.length,
			exportedCount: generated.exportedCount,
			skippedCount: generated.skippedCount,
			issues: generated.issues.slice(0, 40),
			sample: generated.content.slice(0, 2500),
		};
	});
