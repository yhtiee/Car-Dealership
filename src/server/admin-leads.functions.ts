import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { recordAuditLog, requireAdminSession } from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import { leadsTable } from "#/server/db/schema";
import { type AdminLead, LEAD_STATUSES } from "#/types/lead";

function detailText(value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	if (typeof value === "boolean") return value ? "Yes" : "No";
	if (Array.isArray(value))
		return value.map(detailText).filter(Boolean).join(", ");
	if (typeof value === "object") {
		return Object.entries(value as Record<string, unknown>)
			.map(([k, v]) => {
				const t = detailText(v);
				return t ? `${k}: ${t}` : "";
			})
			.filter(Boolean)
			.join(", ");
	}
	return String(value);
}

function formatDetails(
	details: Record<string, unknown>,
): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [k, v] of Object.entries(details)) {
		const t = detailText(v);
		if (t) out[k] = t;
	}
	return out;
}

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
			details: formatDetails(r.details ?? {}),
			sourceUrl: r.sourceUrl,
			landingUrl: r.landingUrl,
			referrer: r.referrer,
			utm: r.utm ?? {},
			deviceType: r.deviceType,
			internalNotes: r.internalNotes,
			notified: Boolean(r.notifiedAt),
			notifyError: r.notifyError,
			createdAt: r.createdAt.toISOString(),
			updatedAt: r.updatedAt.toISOString(),
		}));
	},
);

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
