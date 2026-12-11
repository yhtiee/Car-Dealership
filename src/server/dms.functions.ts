import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	DEFAULT_FIELD_OWNERSHIP,
	DMS_PROVIDERS,
	type DmsProvider,
	normalizeDmsCsvRows,
} from "#/lib/dms-sync";
import { generateOpaqueToken, sha256 } from "#/server/auth/crypto";
import { recordAuditLog, requirePermission } from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import { dmsConnectionsTable, dmsSyncRunsTable } from "#/server/db/schema";
import { executeDmsBatchSync } from "#/server/integrations/dms/engine";

export const adminListDmsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requirePermission("integrations.manage");
		const db = getDb();
		const [connections, runs] = await withDbRetry(() =>
			Promise.all([
				db
					.select()
					.from(dmsConnectionsTable)
					.orderBy(desc(dmsConnectionsTable.createdAt)),
				db
					.select()
					.from(dmsSyncRunsTable)
					.orderBy(desc(dmsSyncRunsTable.startedAt))
					.limit(20),
			]),
		);

		return {
			connections: connections.map((c) => ({
				id: c.id,
				name: c.name,
				provider: c.provider as DmsProvider,
				enabled: c.enabled,
				autoPublishNew: c.autoPublishNew,
				fieldOwnership: c.fieldOwnership ?? DEFAULT_FIELD_OWNERSHIP,
				csvUrl: c.config?.csvUrl ?? "",
				hasWebhookSecret: Boolean(c.webhookSecretHash),
				lastSyncAt: c.lastSyncAt?.toISOString() ?? null,
				lastSyncStatus: c.lastSyncStatus,
			})),
			runs: runs.map((r) => ({
				id: r.id,
				mode: r.mode,
				trigger: r.trigger,
				status: r.status,
				createdCount: r.createdCount,
				updatedCount: r.updatedCount,
				unchangedCount: r.unchangedCount,
				conflictCount: r.conflictCount,
				errorCount: r.errorCount,
				actorEmail: r.actorEmail,
				startedAt: r.startedAt.toISOString(),
			})),
		};
	},
);

export const adminSaveDmsConnectionFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			name: z.string().trim().min(2).max(120),
			provider: z.enum(DMS_PROVIDERS),
			enabled: z.boolean().default(true),
			autoPublishNew: z.boolean().default(false),
			csvUrl: z.string().trim().max(500).default(""),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		if (data.provider === "csv_url" && !/^https:\/\//i.test(data.csvUrl)) {
			throw new Error("CSV URL pull requires a valid https:// URL.");
		}
		const freshWebhookSecret =
			data.provider === "webhook_push" ? generateOpaqueToken(24) : null;

		const [created] = await getDb()
			.insert(dmsConnectionsTable)
			.values({
				name: data.name,
				provider: data.provider,
				enabled: data.enabled,
				autoPublishNew: data.autoPublishNew,
				fieldOwnership: DEFAULT_FIELD_OWNERSHIP,
				config: data.csvUrl ? { csvUrl: data.csvUrl } : {},
				webhookSecretHash: freshWebhookSecret ? sha256(freshWebhookSecret) : "",
			})
			.returning({ id: dmsConnectionsTable.id });

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "dms_connection_saved",
			summary: `Added DMS connection ${data.name} (${data.provider})`,
		});

		return {
			ok: true as const,
			id: created.id,
			freshWebhookSecret,
		};
	});

/** Run a CSV upload import (supports dryRun=true diff preview or dryRun=false live apply). */
export const adminRunDmsCsvImportFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			rawCsv: z
				.string()
				.min(10, "Paste or upload a CSV file with headers")
				.max(2_000_000),
			dryRun: z.boolean().default(true),
			autoPublishNew: z.boolean().default(false),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const parsed = normalizeDmsCsvRows(data.rawCsv);
		if (parsed.records.length === 0) {
			throw new Error(
				parsed.errors[0] || "No valid vehicle rows found in CSV.",
			);
		}

		const summary = await executeDmsBatchSync({
			records: parsed.records,
			mode: data.dryRun ? "dry_run" : "live",
			trigger: "manual",
			actorEmail: auth.user.email,
			ownership: DEFAULT_FIELD_OWNERSHIP,
			autoPublishNew: data.autoPublishNew,
		});

		if (!data.dryRun) {
			await recordAuditLog({
				actorEmail: auth.user.email,
				actorUserId: auth.user.id,
				action: "dms_sync_completed",
				summary: `DMS CSV sync: ${summary.created} created, ${summary.updated} updated, ${summary.unchanged} unchanged`,
			});
		}

		return {
			...summary,
			parseErrors: parsed.errors.slice(0, 20),
		};
	});

/** Trigger an on-demand sync for a saved CSV URL connection. */
export const adminRunDmsUrlSyncFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			connectionId: z.string().uuid(),
			dryRun: z.boolean().default(true),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const [conn] = await getDb()
			.select()
			.from(dmsConnectionsTable)
			.where(eq(dmsConnectionsTable.id, data.connectionId))
			.limit(1);
		if (!conn || !conn.config?.csvUrl) {
			throw new Error("CSV URL connection not found.");
		}

		const res = await fetch(conn.config.csvUrl, {
			signal: AbortSignal.timeout(15_000),
		});
		if (!res.ok) {
			throw new Error(`Could not fetch CSV URL (HTTP ${res.status}).`);
		}
		const rawCsv = await res.text();
		const parsed = normalizeDmsCsvRows(rawCsv, conn.columnMapping ?? {});
		const summary = await executeDmsBatchSync({
			connectionId: conn.id,
			locationId: conn.locationId,
			records: parsed.records,
			mode: data.dryRun ? "dry_run" : "live",
			trigger: "manual",
			actorEmail: auth.user.email,
			ownership: conn.fieldOwnership ?? DEFAULT_FIELD_OWNERSHIP,
			autoPublishNew: conn.autoPublishNew,
		});

		return { ...summary, parseErrors: parsed.errors.slice(0, 20) };
	});
