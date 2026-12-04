import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { recordAuditLog, requireAdminSession } from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import { leadsTable } from "#/server/db/schema";
import { signLeadPhotoUrls } from "#/server/storage";
import { type AdminLead, LEAD_STATUSES } from "#/types/lead";
import { detailSections } from "./leads/detail-sections";

/** All leads, newest first (filtering happens in the browser; volumes are small). */
export const listAdminLeadsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminLead[]> => {
		await requireAdminSession();
		const db = getDb();
		const rows = await withDbRetry(() =>
			db
				.select()
				.from(leadsTable)
				.orderBy(desc(leadsTable.createdAt))
				.limit(1000),
		);
		return rows.map((r) => ({
			id: r.id,
			reference: r.reference,
			type: r.type,
			status: (LEAD_STATUSES as readonly string[]).includes(r.status)
				? (r.status as AdminLead["status"])
				: "new",
			name: r.name,
			email: r.email,
			phone: r.phone,
			contactPreference: r.contactPreference,
			message: r.message,
			smsConsent: r.smsConsent,
			vehicleId: r.vehicleId,
			vehicle: (r.vehicleSnapshot as AdminLead["vehicle"]) ?? null,
			details: detailSections(r.details ?? {}),
			sourceUrl: r.sourceUrl,
			landingUrl: r.landingUrl,
			referrer: r.referrer,
			utm: r.utm ?? {},
			deviceType: r.deviceType,
			internalNotes: r.internalNotes,
			photos: Array.isArray(r.photos) ? r.photos : [],
			notified: Boolean(r.notifiedAt),
			notifyError: r.notifyError,
			createdAt: r.createdAt.toISOString(),
			updatedAt: r.updatedAt.toISOString(),
		}));
	},
);

/** Short-lived links to a lead's private customer photos. */
export const getLeadPhotoUrlsFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		await requireAdminSession();
		const db = getDb();
		const [row] = await db
			.select({ photos: leadsTable.photos })
			.from(leadsTable)
			.where(eq(leadsTable.id, data.id))
			.limit(1);
		if (!row) throw new Error("Lead not found.");
		const paths = Array.isArray(row.photos) ? row.photos : [];
		const signed = await signLeadPhotoUrls(paths, 60 * 60);
		return signed.map((p) => p.url);
	});

/** Move a lead through New → Contacted → Appointment → Sold / Lost, and keep notes. */
export const updateAdminLeadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			status: z.enum(LEAD_STATUSES).optional(),
			internalNotes: z.string().max(5000).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const [updated] = await db
			.update(leadsTable)
			.set({
				...(data.status ? { status: data.status } : {}),
				...(data.internalNotes !== undefined
					? { internalNotes: data.internalNotes }
					: {}),
				updatedAt: new Date(),
			})
			.where(eq(leadsTable.id, data.id))
			.returning({
				reference: leadsTable.reference,
				status: leadsTable.status,
				vehicleId: leadsTable.vehicleId,
			});
		if (!updated) throw new Error("Lead not found.");
		if (data.status) {
			await recordAuditLog({
				actorEmail: auth.user.email,
				action: "lead_updated",
				vehicleId: updated.vehicleId ?? undefined,
				summary: `Lead ${updated.reference} marked ${data.status}`,
			});
		}
		return { ok: true as const };
	});
