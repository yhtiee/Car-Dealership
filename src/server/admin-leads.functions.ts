import { createServerFn } from "@tanstack/react-start";
import {
	and,
	count,
	desc,
	eq,
	gte,
	inArray,
	isNotNull,
	lt,
	notInArray,
} from "drizzle-orm";
import { z } from "zod";
import { canAccessLocation, hasPermission } from "#/lib/admin/permissions";
import { withCustomerKeys } from "#/lib/crm/customers";
import { dealerDayStart, formatDealerDateTime } from "#/lib/crm/time";
import type { Lead } from "#/lib/leads";
import { toVehicleLocation } from "#/lib/locations";
import { getResend } from "#/server/auth/email";
import {
	recordAuditLog,
	requireAdminSession,
	requirePermission,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import type {
	LeadActivityInsert,
	LeadActivityRow,
	LeadRow,
	LeadUpdate,
} from "#/server/db/schema";
import {
	adminUsersTable,
	dealerSettingsTable,
	leadActivitiesTable,
	leadEmailsTable,
	leadsTable,
} from "#/server/db/schema";
import { getServerEnv } from "#/server/env";
import { recordVehicleEvent } from "#/server/inventory-repository";
import {
	containsBlockedSensitiveData,
	renderDirectLeadEmail,
} from "#/server/leads/direct-email";
import { getLocationById } from "#/server/locations";
import { deleteLeadPhotos, signLeadPhotoUrls } from "#/server/storage";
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
import type { LeadVehicleSnapshot } from "./leads/adf";
import { deliverLeadToCrm } from "./leads/crm";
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
function toAdminLead(r: LeadRow, staffNames?: Map<string, string>): AdminLead {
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
		marketingEmailConsent: r.marketingEmailConsent,
		marketingSmsConsent: r.marketingSmsConsent,
		marketingOptedOutAt: r.marketingOptedOutAt
			? r.marketingOptedOutAt.toISOString()
			: null,
		vehicleId: r.vehicleId,
		locationId: r.locationId,
		assignedToUserId: r.assignedToUserId,
		assignedToName: r.assignedToUserId
			? (staffNames?.get(r.assignedToUserId) ?? "")
			: "",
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
		isSpam: Boolean(r.isSpam),
		spamScore: r.spamScore ?? 0,
		spamReasons: Array.isArray(r.spamReasons) ? r.spamReasons : [],
		spamReviewedAt: iso(r.spamReviewedAt),
		spamReviewedBy: r.spamReviewedBy ?? "",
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

/** All active (non-spam) leads, newest first, grouped into customers. */
export const listAdminLeadsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminLead[]> => {
		const auth = await requirePermission("leads.read_all");
		const db = getDb();
		const [rows, staff] = await withDbRetry(() =>
			Promise.all([
				db
					.select()
					.from(leadsTable)
					.where(eq(leadsTable.isSpam, false))
					.orderBy(desc(leadsTable.createdAt))
					.limit(1000),
				db
					.select({ id: adminUsersTable.id, name: adminUsersTable.name })
					.from(adminUsersTable),
			]),
		);
		const staffNames = new Map(staff.map((s) => [s.id, s.name]));
		const visible = rows.filter((r) =>
			canAccessLocation(auth.user, r.locationId),
		);
		return withCustomerKeys(visible.map((r) => toAdminLead(r, staffNames)));
	},
);

/** Quarantined spam submissions (PRD §12.3), newest first. */
export const listSpamLeadsFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<AdminLead[]> => {
		const auth = await requirePermission("leads.spam_manage");
		const db = getDb();
		const rows = await withDbRetry(() =>
			db
				.select()
				.from(leadsTable)
				.where(eq(leadsTable.isSpam, true))
				.orderBy(desc(leadsTable.createdAt))
				.limit(500),
		);
		const visible = rows.filter((r) =>
			canAccessLocation(auth.user, r.locationId),
		);
		return visible.map((r) => toAdminLead(r));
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

/** Counts for the CRM nav badge: new leads + follow-ups due today or earlier (excludes spam). */
export const crmBadgeFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requireAdminSession();
		const db = getDb();
		const endOfToday = dealerDayStart(new Date(), 1);
		const [[fresh], [due], [spam]] = await Promise.all([
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(and(eq(leadsTable.isSpam, false), eq(leadsTable.status, "new"))),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.isSpam, false),
						isNotNull(leadsTable.nextFollowUpAt),
						lt(leadsTable.nextFollowUpAt, endOfToday),
						notInArray(leadsTable.status, CLOSED),
					),
				),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(eq(leadsTable.isSpam, true)),
		]);
		return {
			newCount: fresh?.value ?? 0,
			dueCount: due?.value ?? 0,
			spamCount: spam?.value ?? 0,
		};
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
				.where(
					and(
						eq(leadsTable.isSpam, false),
						eq(leadsTable.vehicleId, data.vehicleId),
					),
				),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.isSpam, false),
						eq(leadsTable.vehicleId, data.vehicleId),
						notInArray(leadsTable.status, CLOSED),
					),
				),
		]);
		return { total: total?.value ?? 0, open: open?.value ?? 0 };
	});

/**
 * Release a false-positive lead from the Spam folder back into Active Leads (PRD §12.3).
 * Optionally forwards it to the configured CRM webhook / ADF inbox.
 */
export const releaseSpamLeadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			id: z.string().uuid(),
			sendToCrm: z.boolean().default(true),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.id);
		const now = new Date();
		const [updated] = await getDb()
			.update(leadsTable)
			.set({
				isSpam: false,
				spamReviewedAt: now,
				spamReviewedBy: auth.user.email,
				updatedAt: now,
			})
			.where(eq(leadsTable.id, row.id))
			.returning();

		if (row.isSpam && row.vehicleId) {
			void recordVehicleEvent(row.vehicleId, "inquiry");
		}

		let finalRow = updated;
		if (data.sendToCrm && !row.crmSentAt) {
			const details = (row.details ?? {}) as Record<string, unknown>;
			const leadPayload = {
				...details,
				type: row.type,
				name: row.name,
				email: row.email,
				phone: row.phone,
				contactPreference: row.contactPreference,
				message: row.message,
				consent: true as const,
				smsConsent: row.smsConsent,
				marketingEmailConsent: row.marketingEmailConsent,
				marketingSmsConsent: row.marketingSmsConsent,
			} as Lead;
			const crm = await deliverLeadToCrm({
				lead: leadPayload,
				reference: row.reference,
				createdAt: row.createdAt,
				vehicle: (row.vehicleSnapshot as LeadVehicleSnapshot | null) ?? null,
				attribution: {
					pageUrl: row.sourceUrl,
					landingUrl: row.landingUrl,
					referrer: row.referrer,
					utm: row.utm ?? {},
				},
			});
			if (crm.sent || crm.errors.length > 0) {
				[finalRow] = await getDb()
					.update(leadsTable)
					.set({
						crmSentAt: crm.sent ? now : null,
						notifyError: crm.errors.length
							? crm.errors
									.map((e) => `crm ${e}`)
									.join("; ")
									.slice(0, 500)
							: row.notifyError,
					})
					.where(eq(leadsTable.id, row.id))
					.returning();
			}
		}

		const activity = await logActivity({
			leadId: row.id,
			kind: "system",
			body: "Released from Spam (marked as legitimate)",
			actorEmail: auth.user.email,
		});
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "lead_released_from_spam",
			vehicleId: row.vehicleId ?? undefined,
			summary: `Released lead ${row.reference} (${row.email}) from Spam`,
		});
		return { lead: toAdminLead(finalRow), activities: [activity] };
	});

/** Move an active lead into the Spam folder (non-destructive; can be reversed). */
export const markLeadAsSpamFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.id);
		const now = new Date();
		const existingReasons = Array.isArray(row.spamReasons)
			? row.spamReasons
			: [];
		const nextReasons = existingReasons.includes("marked_by_admin")
			? existingReasons
			: [...existingReasons, "marked_by_admin"];
		const [updated] = await getDb()
			.update(leadsTable)
			.set({
				isSpam: true,
				spamScore: Math.max(row.spamScore ?? 0, 100),
				spamReasons: nextReasons,
				spamReviewedAt: now,
				spamReviewedBy: auth.user.email,
				nextFollowUpAt: null,
				followUpNote: "",
				updatedAt: now,
			})
			.where(eq(leadsTable.id, row.id))
			.returning();

		const activity = await logActivity({
			leadId: row.id,
			kind: "system",
			body: "Moved to Spam",
			actorEmail: auth.user.email,
		});
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "lead_marked_spam",
			vehicleId: row.vehicleId ?? undefined,
			summary: `Marked lead ${row.reference} (${row.email}) as spam`,
		});
		return { lead: toAdminLead(updated), activities: [activity] };
	});

/** Permanently delete one quarantined spam lead and any attached customer photos. */
export const deleteSpamLeadFn = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string().uuid() }))
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const row = await getLeadRow(data.id);
		if (!row.isSpam) {
			throw new Error("Only leads in the Spam folder can be deleted.");
		}
		const photos = Array.isArray(row.photos) ? row.photos : [];
		if (photos.length > 0) {
			await deleteLeadPhotos(photos);
		}
		await getDb().delete(leadsTable).where(eq(leadsTable.id, row.id));
		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "spam_lead_deleted",
			summary: `Deleted spam lead ${row.reference} (${row.email})`,
		});
		return { ok: true as const, id: row.id };
	});

/** Bulk delete spam leads (all, or older than N days) and clean up attached photos. */
export const purgeSpamLeadsFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			olderThanDays: z.number().int().min(1).max(365).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requireAdminSession();
		const db = getDb();
		const condition = data.olderThanDays
			? and(
					eq(leadsTable.isSpam, true),
					lt(
						leadsTable.createdAt,
						new Date(Date.now() - data.olderThanDays * 86_400_000),
					),
				)
			: eq(leadsTable.isSpam, true);

		const victims = await db
			.select({ id: leadsTable.id, photos: leadsTable.photos })
			.from(leadsTable)
			.where(condition);

		if (victims.length === 0) {
			return { ok: true as const, deletedCount: 0 };
		}

		const allPhotos = victims.flatMap((v) =>
			Array.isArray(v.photos) ? v.photos : [],
		);
		if (allPhotos.length > 0) {
			await deleteLeadPhotos(allPhotos);
		}
		await db.delete(leadsTable).where(
			inArray(
				leadsTable.id,
				victims.map((v) => v.id),
			),
		);

		await recordAuditLog({
			actorEmail: auth.user.email,
			action: "spam_leads_purged",
			summary: data.olderThanDays
				? `Purged ${victims.length} spam lead(s) older than ${data.olderThanDays} days`
				: `Emptied Spam folder (${victims.length} lead(s))`,
		});
		return { ok: true as const, deletedCount: victims.length };
	});

/** 30-day spam share metrics for the CRM Spam folder & Settings KPI card (PRD target < 5%). */
export const getSpamMetricsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		await requireAdminSession();
		const db = getDb();
		const since = new Date(Date.now() - 30 * 86_400_000);
		const [[totalRow], [spamRow]] = await Promise.all([
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(gte(leadsTable.createdAt, since)),
			db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(eq(leadsTable.isSpam, true), gte(leadsTable.createdAt, since)),
				),
		]);
		const totalLast30d = totalRow?.value ?? 0;
		const spamLast30d = spamRow?.value ?? 0;
		const spamSharePct =
			totalLast30d > 0
				? Number(((spamLast30d / totalLast30d) * 100).toFixed(1))
				: 0;
		return { totalLast30d, spamLast30d, spamSharePct };
	},
);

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
			actorUserId: auth.user.id,
			action: "crm_templates_updated",
			summary: `CRM reply templates saved (${data.templates.length})`,
		});
		return { ok: true as const };
	});

/** Assign or unassign a lead to a staff member (Managers/Owners, or Sales claiming for themselves). */
export const assignLeadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			leadId: z.string().uuid(),
			assignedToUserId: z.string().uuid().nullable(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("leads.write");
		const canAssignAnyone = hasPermission(auth.user, "leads.assign");
		if (
			!canAssignAnyone &&
			data.assignedToUserId !== auth.user.id &&
			data.assignedToUserId !== null
		) {
			throw new Error("You can only claim leads for yourself.");
		}

		const db = getDb();
		const [lead] = await db
			.select({
				id: leadsTable.id,
				reference: leadsTable.reference,
				locationId: leadsTable.locationId,
			})
			.from(leadsTable)
			.where(eq(leadsTable.id, data.leadId))
			.limit(1);
		if (!lead) throw new Error("Lead not found.");
		if (!canAccessLocation(auth.user, lead.locationId)) {
			throw new Error("Forbidden: no access to this lead's location.");
		}

		let assigneeName = "Unassigned";
		if (data.assignedToUserId) {
			const [staff] = await db
				.select({
					id: adminUsersTable.id,
					name: adminUsersTable.name,
					status: adminUsersTable.status,
				})
				.from(adminUsersTable)
				.where(eq(adminUsersTable.id, data.assignedToUserId))
				.limit(1);
			if (!staff || staff.status !== "active") {
				throw new Error("Selected staff member is not active.");
			}
			assigneeName = staff.name;
		}

		const now = new Date();
		await db
			.update(leadsTable)
			.set({
				assignedToUserId: data.assignedToUserId,
				assignedAt: data.assignedToUserId ? now : null,
				updatedAt: now,
			})
			.where(eq(leadsTable.id, lead.id));

		await db.insert(leadActivitiesTable).values({
			leadId: lead.id,
			kind: "system",
			body: data.assignedToUserId
				? `Assigned to ${assigneeName}`
				: "Unassigned lead",
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
		});

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			locationId: lead.locationId ?? undefined,
			action: "lead_assigned",
			summary: `Lead ${lead.reference} → ${assigneeName}`,
		});

		return {
			ok: true as const,
			assignedToName: data.assignedToUserId ? assigneeName : "",
		};
	});

const MAX_DIRECT_EMAILS_PER_USER_HOUR = 60;

/** Send a branded email directly to a customer from Admin -> CRM via Resend (Track 5 §4.5.0). */
export const sendLeadEmailFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			leadId: z.string().uuid(),
			subject: z.string().trim().min(2, "Enter an email subject").max(160),
			body: z.string().trim().min(2, "Enter a message").max(6000),
			includeVehicleCard: z.boolean().default(true),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("leads.write");
		if (
			containsBlockedSensitiveData(data.subject) ||
			containsBlockedSensitiveData(data.body)
		) {
			throw new Error(
				"For security (PRD FS-01), do not send Social Security numbers or sensitive financial IDs by email.",
			);
		}

		const db = getDb();
		const [lead] = await db
			.select()
			.from(leadsTable)
			.where(eq(leadsTable.id, data.leadId))
			.limit(1);
		if (!lead) throw new Error("Lead not found.");
		if (!canAccessLocation(auth.user, lead.locationId)) {
			throw new Error("Forbidden: no access to this lead's location.");
		}
		if (!lead.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) {
			throw new Error("This lead does not have a valid email address.");
		}

		const [sentRecently] = await db
			.select({ value: count() })
			.from(leadEmailsTable)
			.where(
				and(
					eq(leadEmailsTable.sentByUserId, auth.user.id),
					gte(leadEmailsTable.createdAt, new Date(Date.now() - 3600_000)),
				),
			);
		if ((sentRecently?.value ?? 0) >= MAX_DIRECT_EMAILS_PER_USER_HOUR) {
			throw new Error(
				"Hourly email limit reached (60/hour). Please try again shortly.",
			);
		}

		const loc = await getLocationById(lead.locationId);
		const snap = lead.vehicleSnapshot as LeadVehicleSnapshot | null;
		const rendered = renderDirectLeadEmail({
			subject: data.subject,
			body: data.body,
			staffName: auth.user.name,
			includeVehicleCard: data.includeVehicleCard,
			vehicle: snap
				? {
						title: snap.title,
						stock: snap.stock,
						price: snap.price,
						url: snap.url,
					}
				: null,
			location: loc ? toVehicleLocation(loc) : null,
		});

		const { RESEND_FROM } = getServerEnv();
		const replyTo = auth.user.email || loc?.email || undefined;
		const { data: resendData, error: resendErr } =
			await getResend().emails.send({
				from: RESEND_FROM,
				to: [lead.email],
				replyTo,
				subject: rendered.subject,
				html: rendered.html,
				text: rendered.text,
			});

		const now = new Date();
		await db.insert(leadEmailsTable).values({
			leadId: lead.id,
			locationId: lead.locationId,
			sentByUserId: auth.user.id,
			sentByEmail: auth.user.email,
			toEmail: lead.email,
			replyTo: replyTo ?? "",
			subject: rendered.subject,
			bodyText: rendered.text,
			bodyHtml: rendered.html,
			resendMessageId: resendData?.id ?? "",
			status: resendErr ? "failed" : "sent",
			error: resendErr ? resendErr.message : null,
		});

		if (resendErr) {
			throw new Error(
				resendErr.message || "Resend could not deliver this email.",
			);
		}

		const leadPatch: LeadUpdate = {
			updatedAt: now,
			...(lead.firstContactedAt ? {} : { firstContactedAt: now }),
			...(lead.status === "new" ? { status: "contacted" } : {}),
		};
		const [updatedLead] = await db
			.update(leadsTable)
			.set(leadPatch)
			.where(eq(leadsTable.id, lead.id))
			.returning();

		const [activity] = await db
			.insert(leadActivitiesTable)
			.values({
				leadId: lead.id,
				kind: "email",
				outcome: "sent",
				body: `Subject: ${rendered.subject}\n\n${data.body.trim()}`,
				actorEmail: auth.user.email,
				actorUserId: auth.user.id,
			})
			.returning();

		return {
			lead: toAdminLead(updatedLead),
			activities: [toActivity(activity)],
		};
	});
