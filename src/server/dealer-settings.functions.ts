import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { isSafeHttpUrl } from "#/lib/history-report";
import { recordAuditLog, requireAdminSession } from "#/server/auth/session";
import { getDb } from "#/server/db";
import { dealerSettingsTable } from "#/server/db/schema";
import {
	getDealerHistoryReportConfig,
	getDealerSpamSettings,
	invalidateDealerSettingsCache,
} from "#/server/dealer-settings";
import { invalidatePublicInventoryCache } from "#/server/inventory-repository";

const updateHistorySettingsSchema = z
	.object({
		enabled: z.boolean(),
		provider: z.enum(["none", "carfax", "autocheck", "vinaudit", "custom"]),
		providerName: z.string().max(80).default(""),
		dealerId: z.string().max(120).default(""),
		partnerCode: z.string().max(120).default(""),
		urlTemplate: z.string().max(500).default(""),
		/** Optional new API key/token; omit or leave blank to keep existing key unchanged. */
		apiKey: z.string().max(256).optional(),
		clearApiKey: z.boolean().optional(),
	})
	.superRefine((val, ctx) => {
		if (val.urlTemplate.trim()) {
			const sample = val.urlTemplate
				.trim()
				.replace(/\{vin\}/gi, "1FTFW1E84MFA00001")
				.replace(/\{stock\}/gi, "STK1001")
				.replace(/\{dealerId\}/gi, "12345")
				.replace(/\{partner\}/gi, "PARTNER");
			if (!isSafeHttpUrl(sample)) {
				ctx.addIssue({
					code: "custom",
					path: ["urlTemplate"],
					message: "URL template must start with https:// or http://",
				});
			}
		}
		if (val.enabled && val.provider === "custom") {
			if (!val.providerName.trim()) {
				ctx.addIssue({
					code: "custom",
					path: ["providerName"],
					message: "Enter the approved provider name",
				});
			}
			if (!val.urlTemplate.trim()) {
				ctx.addIssue({
					code: "custom",
					path: ["urlTemplate"],
					message:
						"Enter a report URL template containing {vin} (e.g. https://reports.example.com/?vin={vin})",
				});
			}
		}
	});

/** Admin-only: read current vehicle history report provider configuration. */
export const getAdminHistoryReportSettingsFn = createServerFn({
	method: "GET",
}).handler(async () => {
	await requireAdminSession();
	return getDealerHistoryReportConfig();
});

/** Admin-only: connect, update, or disconnect CARFAX / approved history report provider. */
export const updateAdminHistoryReportSettingsFn = createServerFn({
	method: "POST",
})
	.validator(updateHistorySettingsSchema)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();

		const [existing] = await db
			.select()
			.from(dealerSettingsTable)
			.where(eq(dealerSettingsTable.id, "default"))
			.limit(1);

		const nextApiKey = data.clearApiKey
			? ""
			: data.apiKey && data.apiKey.trim().length > 0
				? data.apiKey.trim()
				: (existing?.historyReportApiKey ?? "");

		const nextEnabled = data.provider === "none" ? false : data.enabled;

		const values = {
			id: "default",
			historyReportEnabled: nextEnabled,
			historyReportProvider: data.provider,
			historyReportProviderName: data.providerName.trim(),
			historyReportDealerId: data.dealerId.trim(),
			historyReportPartnerCode: data.partnerCode.trim(),
			historyReportUrlTemplate: data.urlTemplate.trim(),
			historyReportApiKey: nextApiKey,
			updatedBy: auth.user.email,
			updatedAt: now,
		};

		if (existing) {
			await db
				.update(dealerSettingsTable)
				.set(values)
				.where(eq(dealerSettingsTable.id, "default"));
		} else {
			await db.insert(dealerSettingsTable).values(values);
		}

		invalidateDealerSettingsCache();
		invalidatePublicInventoryCache();

		const providerDisplay =
			data.provider === "custom"
				? data.providerName.trim() || "Custom provider"
				: data.provider === "carfax"
					? "CARFAX"
					: data.provider === "autocheck"
						? "AutoCheck"
						: data.provider === "vinaudit"
							? "VinAudit"
							: "None";

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "profile_updated",
			summary: nextEnabled
				? `Connected ${providerDisplay} vehicle history report provider`
				: `Disabled dealer vehicle history report provider (${providerDisplay})`,
		});

		return getDealerHistoryReportConfig();
	});

const updateSpamSettingsSchema = z.object({
	enabled: z.boolean(),
	flagDisposableEmails: z.boolean(),
	retentionDays: z.number().int().min(7).max(365),
});

/** Admin-only: read website spam protection settings & Turnstile status. */
export const getAdminSpamSettingsFn = createServerFn({
	method: "GET",
}).handler(async () => {
	await requireAdminSession();
	return getDealerSpamSettings();
});

/** Admin-only: update website spam protection settings (PRD §12.3). */
export const updateAdminSpamSettingsFn = createServerFn({ method: "POST" })
	.validator(updateSpamSettingsSchema)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const now = new Date();

		await db
			.insert(dealerSettingsTable)
			.values({
				id: "default",
				spamProtectionEnabled: data.enabled,
				spamFlagDisposableEmails: data.flagDisposableEmails,
				spamRetentionDays: data.retentionDays,
				updatedBy: auth.user.email,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: dealerSettingsTable.id,
				set: {
					spamProtectionEnabled: data.enabled,
					spamFlagDisposableEmails: data.flagDisposableEmails,
					spamRetentionDays: data.retentionDays,
					updatedBy: auth.user.email,
					updatedAt: now,
				},
			});

		invalidateDealerSettingsCache();

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "spam_settings_updated",
			summary: `Spam protection ${data.enabled ? "enabled" : "disabled"} (disposable email flagging: ${data.flagDisposableEmails ? "on" : "off"}, retention: ${data.retentionDays}d)`,
		});

		return getDealerSpamSettings();
	});
