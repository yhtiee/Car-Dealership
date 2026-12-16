import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { canAccessLocation } from "#/lib/admin/permissions";
import { requirePermission } from "#/server/auth/session";
import { getDb } from "#/server/db";
import { adminNotificationsTable, vehiclesTable } from "#/server/db/schema";

export interface AdminNotice {
	id: string;
	kind: string;
	title: string;
	body: string;
	vehicleId: number | null;
	createdAt: string;
}

/** Undismissed notices (e.g. promotions that ended) for cars at the admin's locations. */
export const listAdminNoticesFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminNotice[]> => {
		const auth = await requirePermission("inventory.write_pricing_status");
		const rows = await getDb()
			.select({
				id: adminNotificationsTable.id,
				kind: adminNotificationsTable.kind,
				title: adminNotificationsTable.title,
				body: adminNotificationsTable.body,
				vehicleId: adminNotificationsTable.vehicleId,
				createdAt: adminNotificationsTable.createdAt,
				locationId: vehiclesTable.locationId,
			})
			.from(adminNotificationsTable)
			.leftJoin(
				vehiclesTable,
				eq(vehiclesTable.id, adminNotificationsTable.vehicleId),
			)
			.where(isNull(adminNotificationsTable.dismissedAt))
			.orderBy(desc(adminNotificationsTable.createdAt))
			.limit(50);
		return rows
			.filter((r) => canAccessLocation(auth.user, r.locationId))
			.map((r) => ({
				id: r.id,
				kind: r.kind,
				title: r.title,
				body: r.body,
				vehicleId: r.vehicleId,
				createdAt: r.createdAt.toISOString(),
			}));
	},
);

export const dismissAdminNoticesFn = createServerFn({ method: "POST" })
	.validator(z.object({ ids: z.array(z.string().uuid()).min(1).max(50) }))
	.handler(async ({ data }) => {
		await requirePermission("inventory.write_pricing_status");
		await getDb()
			.update(adminNotificationsTable)
			.set({ dismissedAt: new Date() })
			.where(
				and(
					inArray(adminNotificationsTable.id, data.ids),
					isNull(adminNotificationsTable.dismissedAt),
				),
			);
		return { ok: true as const };
	});
