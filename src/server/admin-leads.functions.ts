import { createServerFn } from "@tanstack/react-start";
import {
	and,
	count,
	desc,
	eq,
	inArray,
	isNotNull,
	lt,
	notInArray,
} from "drizzle-orm";
import { z } from "zod";
import { withCustomerKeys } from "#/lib/crm/customers";
import { dealerDayStart, formatDealerDateTime } from "#/lib/crm/time";
import { recordAuditLog, requireAdminSession } from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import type {
	LeadActivityInsert,
	LeadActivityRow,
	LeadRow,
	LeadUpdate,
} from "#/server/db/schema";
import {
	dealerSettingsTable,
	leadActivitiesTable,
	leadsTable,
} from "#/server/db/schema";
import { signLeadPhotoUrls } from "#/server/storage";
import {
	ACTIVITY_OUTCOMES,
	type AdminLead,
	APPOINTMENT_STATUS_LABELS,
	APPOINTMENT_STATUSES,
	CONTACT_KINDS,
	LEAD_STATUS_LABELS,
	LEAD_STATUSES,
	type LeadActivity,
	type LeadStatus,
	LOST_REASONS,
	type ReplyTemplate,
} from "#/types/lead";
import { detailSections } from "./leads/detail-sections";
import { sendAppointmentConfirmation } from "./leads/email";

/**
 * Admin → CRM (built-in, PRD LD-05/06). One owner today, so no assignment yet.
 * Every write is admin-only; status changes also go to the audit log.
 */

const CLOSED: LeadStatus[] = ["sold", "lost"];

function iso(d: Date | null | undefined): string {
	return d ? d.toISOString() : "";
}

function str(v: unknown): string {
	return typeof v === "string" ? v : "";
}

/** DB row → what the admin UI works with (customerKey is filled in by the list). */
function toAdminLead(r: LeadRow): AdminLead {
	const details = r.details ?? {};
	return {
		id: r.id,
		reference: r.reference,
		type: r.type,
		status: (LEAD_STATUSES as readonly string[]).includes(r.status)
			? (r.status as LeadStatus)
			: "new",
		name: r.name,
		email: r.email,
		phone: r.phone,
		contactPreference: r.contactPreference,
		message: r.message,
		smsConsent: r.smsConsent,
		vehicleId: r.vehicleId,
		vehicle: (r.vehicleSnapshot as AdminLead["vehicle"]) ?? null,
		details: detailSections(details),
		sourceUrl: r.sourceUrl,
		landingUrl: r.landingUrl,
		referrer: r.referrer,
		utm: r.utm ?? {},
		deviceType: r.deviceType,
		internalNotes: r.internalNotes,
		photos: Array.isArray(r.photos) ? r.photos : [],
		notified: Boolean(r.notifiedAt),
		notifyError: r.notifyError,
		crm: r.crmSentAt
			? "sent"
			: r.notifyError?.includes("crm ")
				? "failed"
				: "off",
		preferredDate: str(details.preferredDate),
		preferredTime: str(details.preferredTime),
		nextFollowUpAt: iso(r.nextFollowUpAt),
		followUpNote: r.followUpNote,
		appointmentAt: iso(r.appointmentAt),
		appointmentStatus: (APPOINTMENT_STATUSES as readonly string[]).includes(
			r.appointmentStatus,
		)
			? (r.appointmentStatus as AdminLead["appointmentStatus"])
			: "",
		firstContactedAt: iso(r.firstContactedAt),
		lostReason: r.lostReason,
		soldVehicleId: r.soldVehicleId,
		customerKey: r.id,
		createdAt: r.createdAt.toISOString(),
		updatedAt: r.updatedAt.toISOString(),
	};
}

function toActivity(a: LeadActivityRow): LeadActivity {
	return {
		id: a.id,
		leadId: a.leadId,
		kind: a.kind as LeadActivity["kind"],
		outcome: a.outcome as LeadActivity["outcome"],
		body: a.body,
		actorEmail: a.actorEmail,
		createdAt: a.createdAt.toISOString(),
	};
}

async function getLeadRow(id: string): Promise<LeadRow> {
	const [row] = await getDb()
		.select()
		.from(leadsTable)
		.where(eq(leadsTable.id, id))
		.limit(1);
	if (!row) throw new Error("Lead not found.");
	return row;
}

async function logActivity(values: LeadActivityInsert) {
	const [row] = await getDb()
		.insert(leadActivitiesTable)
		.values(values)
		.returning();
	return toActivity(row);
}

/** All leads, newest first, grouped into customers (filtering is in the browser; volumes are small). */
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
		return withCustomerKeys(rows.map(toAdminLead));
	},
);

/** Timeline for one or more leads (a customer's enquiries), newest first. */
export const listLeadActivitiesFn = createServerFn({ method: "POST" })
	.validator(z.object({ leadIds: z.array(z.string().uuid()).min(1).max(50) }))
	.handler(async ({ data }): Promise<LeadActivity[]> => {
		await requireAdminSession();
		const rows = await getDb()
			.select()
			.from(leadActivitiesTable)
			.where(inArray(leadActivitiesTable.leadId, data.leadIds))
			.orderBy(desc(leadActivitiesTable.createdAt))
			.limit(500);
		return rows.map(toActivity);
	});

/**
 * Log a call / text / email / note. The first contact sets first_contacted_at and moves
 * a New lead to Contacted. Optionally sets or clears the follow-up in the same step.
 */
export const addLeadActivityFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			leadId: z.string().uuid(),
			kind: z.enum(["note", ...CONTACT_KINDS]),
			outcome: z.enum(ACTIVITY_OUTCOMES).optional(),
			body: z.string().trim().max(2000).default(""),
			/** ISO time for the next follow-up, null to clear it, omitted to leave it. */
			nextFollowUpAt: z.string().datetime().nullable().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		if (data.kind === "note" && !data.body)
			throw new Error("Write a note first.");
		const row = await getLeadRow(data.leadId);
		const db = getDb();
		const isContact = data.kind !== "note";
		const now = new Date();

		const activities: LeadActivity[] = [];
		activities.push(
			await logActivity({
				leadId: row.id,
				kind: data.kind,
				outcome: isContact ? (data.outcome ?? "") : "",
				body: data.body,
				actorEmail: auth.user.email,
			}),
		);

		const patch: LeadUpdate = {};
		if (isContact && !row.firstContactedAt) patch.firstContactedAt = now;
		if (isContact && row.status === "new") {
			patch.status = "contacted";
			activities.push(
				await logActivity({
					leadId: row.id,
					kind: "status",
					body: `Status: ${LEAD_STATUS_LABELS.new} → ${LEAD_STATUS_LABELS.contacted}`,
					actorEmail: auth.user.email,
				}),
			);
		}
		if (data.nextFollowUpAt !== undefined) {
			patch.nextFollowUpAt = data.nextFollowUpAt
				? new Date(data.nextFollowUpAt)
				: null;
			if (!data.nextFollowUpAt) patch.followUpNote = "";
		}

		let updated = row;
		if (Object.keys(patch).length) {
			[updated] = await db
				.update(leadsTable)
				.set({ ...patch, updatedAt: now })
				.where(eq(leadsTable.id, row.id))
				.returning();
		}
		return { lead: toAdminLead(updated), activities };
	});

/** Set or clear the next follow-up reminder. */
export const setFollowUpFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			leadId: z.string().uuid(),
			at: z.string().datetime().nullable(),
			note: z.string().trim().max(300).default(""),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.leadId);
		const at = data.at ? new Date(data.at) : null;
		const [updated] = await getDb()
			.update(leadsTable)
			.set({
				nextFollowUpAt: at,
				followUpNote: at ? data.note : "",
				updatedAt: new Date(),
			})
			.where(eq(leadsTable.id, row.id))
			.returning();
		const activity = await logActivity({
			leadId: row.id,
			kind: "follow_up",
			body: at
				? `Follow-up set for ${formatDealerDateTime(at)}${data.note ? `: ${data.note}` : ""}`
				: "Follow-up cleared",
			actorEmail: auth.user.email,
		});
		return { lead: toAdminLead(updated), activities: [activity] };
	});

/**
 * Confirm, move or resolve a test drive / visit. Scheduling moves an early-stage lead to
 * "Appointment set" and can email the customer a confirmation.
 */
export const setAppointmentFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			leadId: z.string().uuid(),
			at: z.string().datetime().nullable(),
			status: z.enum(APPOINTMENT_STATUSES),
			notifyCustomer: z.boolean().default(false),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.leadId);
		if (data.status === "scheduled" && !data.at)
			throw new Error("Pick a date and time.");
		const at = data.at ? new Date(data.at) : row.appointmentAt;
		const now = new Date();
		const patch: LeadUpdate = {
			appointmentAt: at,
			appointmentStatus: data.status,
			updatedAt: now,
		};
		if (!row.firstContactedAt) patch.firstContactedAt = now;
		const activities: LeadActivity[] = [];
		if (
			data.status === "scheduled" &&
			(row.status === "new" || row.status === "contacted")
		) {
			patch.status = "appointment";
		}
		const [updated] = await getDb()
			.update(leadsTable)
			.set(patch)
			.where(eq(leadsTable.id, row.id))
			.returning();

		const when = at ? formatDealerDateTime(at) : "";
		const verb =
			data.status === "scheduled"
				? row.appointmentAt &&
					at &&
					row.appointmentAt.getTime() !== at.getTime()
					? "Appointment moved to"
					: "Appointment set for"
				: `Appointment marked ${APPOINTMENT_STATUS_LABELS[data.status]}`;
		let emailNote = "";
		if (data.status === "scheduled" && data.notifyCustomer && at) {
			const vehicle = row.vehicleSnapshot as { title?: string } | null;
			const sent = await sendAppointmentConfirmation({
				to: row.email,
				name: row.name,
				vehicleTitle: vehicle?.title ?? null,
				when,
				replyTo: auth.user.email,
			});
			emailNote = sent.ok
				? " · confirmation emailed"
				: ` · confirmation email failed (${sent.error})`;
		}
		activities.push(
			await logActivity({
				leadId: row.id,
				kind: "appointment",
				body: `${verb}${data.status === "scheduled" ? ` ${when}` : ""}${emailNote}`,
				actorEmail: auth.user.email,
			}),
		);
		if (patch.status) {
			activities.push(
				await logActivity({
					leadId: row.id,
					kind: "status",
					body: `Status: ${LEAD_STATUS_LABELS[row.status as LeadStatus] ?? row.status} → ${LEAD_STATUS_LABELS.appointment}`,
					actorEmail: auth.user.email,
				}),
			);
		}
		return {
			lead: toAdminLead(updated),
			activities,
			emailError: emailNote.includes("failed") ? emailNote : null,
		};
	});

/**
 * Move a lead through New → Contacted → Appointment → Sold / Lost.
 * Lost needs a reason; Sold records which car. Closing a lead clears its follow-up.
 * Marking the vehicle itself Sold is a separate inventory call from the UI.
 */
export const updateAdminLeadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			status: z.enum(LEAD_STATUSES).optional(),
			lostReason: z.enum(LOST_REASONS).optional(),
			soldVehicleId: z.number().int().positive().nullable().optional(),
			internalNotes: z.string().max(5000).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.id);
		if (data.status === "lost" && !data.lostReason)
			throw new Error("Pick a reason the lead was lost.");
		const now = new Date();
		const patch: LeadUpdate = { updatedAt: now };
		if (data.internalNotes !== undefined)
			patch.internalNotes = data.internalNotes;

		const changed = data.status && data.status !== row.status;
		if (data.status) {
			patch.status = data.status;
			patch.lostReason = data.status === "lost" ? (data.lostReason ?? "") : "";
			patch.soldVehicleId =
				data.status === "sold"
					? (data.soldVehicleId ?? row.vehicleId ?? null)
					: null;
			if (CLOSED.includes(data.status)) {
				patch.nextFollowUpAt = null;
				patch.followUpNote = "";
			}
			if (data.status !== "new" && !row.firstContactedAt)
				patch.firstContactedAt = now;
		}

		const [updated] = await getDb()
			.update(leadsTable)
			.set(patch)
			.where(eq(leadsTable.id, row.id))
			.returning();

		const activities: LeadActivity[] = [];
		if (changed && data.status) {
			const from = LEAD_STATUS_LABELS[row.status as LeadStatus] ?? row.status;
			const extra =
				data.status === "lost"
					? ` (${data.lostReason})`
					: data.status === "sold" && updated.soldVehicleId
						? ` (vehicle #${updated.soldVehicleId})`
						: "";
			activities.push(
				await logActivity({
					leadId: row.id,
					kind: "status",
					body: `Status: ${from} → ${LEAD_STATUS_LABELS[data.status]}${extra}`,
					actorEmail: auth.user.email,
				}),
			);
			await recordAuditLog({
				actorEmail: auth.user.email,
				action: "lead_updated",
				vehicleId: updated.vehicleId ?? undefined,
				summary: `Lead ${updated.reference} marked ${data.status}${extra}`,
			});
		}
		return { lead: toAdminLead(updated), activities };
	});

/** Counts for the CRM nav badge: new leads + follow-ups due today or earlier. */
export const crmBadgeFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requireAdminSession();
		const db = getDb();
		const endOfToday = dealerDayStart(new Date(), 1);
		const [[fresh], [due]] = await Promise.all([
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(eq(leadsTable.status, "new")),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						isNotNull(leadsTable.nextFollowUpAt),
						lt(leadsTable.nextFollowUpAt, endOfToday),
						notInArray(leadsTable.status, CLOSED),
					),
				),
		]);
		return { newCount: fresh?.value ?? 0, dueCount: due?.value ?? 0 };
	},
);

/** Short-lived links to a lead's private customer photos. */
export const getLeadPhotoUrlsFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		await requireAdminSession();
		const row = await getLeadRow(data.id);
		const paths = Array.isArray(row.photos) ? row.photos : [];
		const signed = await signLeadPhotoUrls(paths, 60 * 60);
		return signed.map((p) => p.url);
	});

/** "3 leads on this vehicle (1 open)" on the admin vehicle page (PRD LD-06). */
export const countLeadsForVehicleFn = createServerFn({ method: "GET" })
	.validator(z.object({ vehicleId: z.number().int().positive() }))
	.handler(async ({ data }) => {
		await requireAdminSession();
		const db = getDb();
		const [[total], [open]] = await Promise.all([
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(eq(leadsTable.vehicleId, data.vehicleId)),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.vehicleId, data.vehicleId),
						notInArray(leadsTable.status, CLOSED),
					),
				),
		]);
		return { total: total?.value ?? 0, open: open?.value ?? 0 };
	});

/** Saved reply templates ([] = the UI uses the built-in defaults). */
export const getReplyTemplatesFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<ReplyTemplate[]> => {
		await requireAdminSession();
		const [row] = await getDb()
			.select({ replyTemplates: dealerSettingsTable.replyTemplates })
			.from(dealerSettingsTable)
			.where(eq(dealerSettingsTable.id, "default"))
			.limit(1);
		return Array.isArray(row?.replyTemplates) ? row.replyTemplates : [];
	},
);

export const saveReplyTemplatesFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			templates: z
				.array(
					z.object({
						id: z.string().min(1).max(40),
						name: z
							.string()
							.trim()
							.min(1, "Give each template a name.")
							.max(60),
						body: z
							.string()
							.trim()
							.min(1, "A template can't be empty.")
							.max(1000),
					}),
				)
				.max(20),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const now = new Date();
		await getDb()
			.insert(dealerSettingsTable)
			.values({
				id: "default",
				replyTemplates: data.templates,
				updatedBy: auth.user.email,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: dealerSettingsTable.id,
				set: {
					replyTemplates: data.templates,
					updatedBy: auth.user.email,
					updatedAt: now,
				},
			});
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "crm_templates_updated",
			summary: `CRM reply templates saved (${data.templates.length})`,
		});
		return { ok: true as const };
	});
