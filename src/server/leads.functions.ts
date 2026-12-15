import { createServerFn } from "@tanstack/react-start";
import { and, count, eq, gte, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { CONSENT_TEXT, leadSchema, MAX_LEAD_PHOTOS } from "#/lib/leads";
import { toVehicleLocation } from "#/lib/locations";
import { site } from "#/lib/site";
import { spamReasonLabel } from "#/lib/spam";
import { getDb } from "#/server/db";
import {
	adminUsersTable,
	leadActivitiesTable,
	leadPhotoUploadsTable,
	leadsTable,
} from "#/server/db/schema";
import { getDealerSpamSettings } from "#/server/dealer-settings";
import { getServerEnv, hasDatabaseUrl } from "#/server/env";
import { getLocationRowById, getPrimaryLocation } from "#/server/locations";
import { inventory, recordVehicleEvent } from "./inventory-repository";
import type { LeadVehicleSnapshot } from "./leads/adf";
import { deliverLeadToCrm } from "./leads/crm";
import {
	sendCustomerLeadAutoReply,
	sendDealerLeadNotification,
} from "./leads/email";
import { evaluateLeadSpam } from "./leads/spam";
import { verifyTurnstileToken } from "./leads/turnstile";
import {
	deviceTypeFrom,
	isLikelyBot,
	requestIpHash,
	requestRawIp,
	requestUserAgent,
} from "./request-meta";
import { createLeadPhotoUpload, signLeadPhotoUrls } from "./storage";

/** Photo uploads: per form draft and per visitor per hour. */
const MAX_PHOTO_UPLOADS_PER_IP_HOUR = 40;
const LEAD_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/** Dealer email photo links stay valid for a week. */
const EMAIL_PHOTO_LINK_SECONDS = 7 * 24 * 3600;

/** Per-visitor limit (PRD §12.3): short burst window + daily ceiling per IP. */
const MAX_LEADS_PER_WINDOW = 5;
const LEAD_RATE_WINDOW_MS = 10 * 60_000;
const MAX_LEADS_PER_DAY = 20;
const LEAD_DAILY_WINDOW_MS = 24 * 60 * 60_000;
const DUPLICATE_WINDOW_MS = 15 * 60_000;

function newReference(): string {
	const rand = Math.floor(Math.random() * 36 ** 2)
		.toString(36)
		.padStart(2, "0");
	return `L-${Date.now().toString(36)}${rand}`.toUpperCase();
}

async function leadRecipients(locationId?: string | null): Promise<string[]> {
	if (locationId) {
		const loc = await getLocationRowById(locationId);
		const perLoc = (loc?.leadNotifyEmails ?? [])
			.map((e) => e.trim())
			.filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
		if (perLoc.length > 0) return perLoc;
	}
	const configured = getServerEnv()
		.LEAD_NOTIFY_EMAILS.split(",")
		.map((e) => e.trim())
		.filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
	if (configured.length > 0) return configured;
	const owners = await getDb()
		.select({ email: adminUsersTable.email })
		.from(adminUsersTable);
	return owners.map((o) => o.email);
}

/** Call/text taps per visitor per window (best effort, per server instance). */
const MAX_CLICKS_PER_WINDOW = 30;
const CLICK_WINDOW_MS = 10 * 60_000;
const clickLog = new Map<string, number[]>();

function allowClick(key: string): boolean {
	const now = Date.now();
	const recent = (clickLog.get(key) ?? []).filter(
		(t) => now - t < CLICK_WINDOW_MS,
	);
	if (recent.length >= MAX_CLICKS_PER_WINDOW) return false;
	recent.push(now);
	clickLog.set(key, recent);
	if (clickLog.size > 5000) clickLog.clear();
	return true;
}

/**
 * Public: a visitor tapped Call or Text about a vehicle (PRD §9.1).
 * Counted as a vehicle analytics event, not a form lead. Never throws.
 */
export const trackContactClickFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			kind: z.enum(["call", "text"]),
			stock: z.string().max(20).optional(),
		}),
	)
	.handler(async ({ data }) => {
		if (!data.stock || isLikelyBot()) return { ok: true as const };
		if (!allowClick(requestIpHash() || "anon")) return { ok: true as const };
		const vehicle = await inventory.byStock(data.stock).catch(() => null);
		if (vehicle) await recordVehicleEvent(vehicle.id, data.kind);
		return { ok: true as const };
	});

/**
 * Public: signed upload URL for one customer photo (sell / trade-in form).
 * Photos go to a private bucket; the browser shrinks them before uploading.
 */
export const createLeadPhotoUploadFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			draftId: z.string().uuid(),
			mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
			sizeBytes: z.number().int().positive().max(LEAD_PHOTO_MAX_BYTES),
		}),
	)
	.handler(async ({ data }) => {
		if (!hasDatabaseUrl() || isLikelyBot()) {
			throw new Error("Photo upload is unavailable right now.");
		}
		const db = getDb();
		const draftId = data.draftId.toLowerCase();
		const ipHash = requestIpHash();

		const [perDraft] = await db
			.select({ value: count() })
			.from(leadPhotoUploadsTable)
			.where(eq(leadPhotoUploadsTable.draftId, draftId));
		if ((perDraft?.value ?? 0) >= MAX_LEAD_PHOTOS + 10) {
			throw new Error(`You can add up to ${MAX_LEAD_PHOTOS} photos.`);
		}
		if (ipHash) {
			const [perIp] = await db
				.select({ value: count() })
				.from(leadPhotoUploadsTable)
				.where(
					and(
						eq(leadPhotoUploadsTable.ipHash, ipHash),
						gte(
							leadPhotoUploadsTable.createdAt,
							new Date(Date.now() - 60 * 60_000),
						),
					),
				);
			if ((perIp?.value ?? 0) >= MAX_PHOTO_UPLOADS_PER_IP_HOUR) {
				throw new Error(
					"Too many photos uploaded. Please wait a while or send your details without photos.",
				);
			}
		}

		const upload = await createLeadPhotoUpload({
			draftId,
			mimeType: data.mimeType,
		});
		await db.insert(leadPhotoUploadsTable).values({
			path: upload.path,
			draftId,
			ipHash,
		});
		return upload;
	});

/**
 * Receives every website enquiry (PRD §9.2): saves it with its vehicle and attribution,
 * alerts the dealership by email and sends the customer a confirmation.
 * The lead is saved before any email is sent, so a mail outage never loses it.
 */
export const submitLead = createServerFn({ method: "POST" })
	.validator(leadSchema)
	.handler(async ({ data }) => {
		const reference = newReference();
		const vehicle = data.stock ? await inventory.byStock(data.stock) : null;
		const snapshot: LeadVehicleSnapshot | null = vehicle
			? {
					id: vehicle.id,
					stock: vehicle.stock,
					vin: vehicle.vin,
					title: vehicle.fullTitle,
					year: vehicle.year,
					make: vehicle.make,
					model: vehicle.model,
					trim: vehicle.trim || undefined,
					price: vehicle.price,
					url: `${site.url}/vehicle/${vehicle.slug}`,
				}
			: null;

		if (!hasDatabaseUrl()) {
			// Offline/demo mode without a database: nowhere to store it.
			console.info("[lead] (no database)", data.type, reference);
			return { ok: true as const, reference };
		}

		const db = getDb();
		const ipHash = requestIpHash();
		const now = Date.now();
		if (ipHash) {
			const [[recent], [daily]] = await Promise.all([
				db
					.select({ value: count() })
					.from(leadsTable)
					.where(
						and(
							eq(leadsTable.ipHash, ipHash),
							gte(leadsTable.createdAt, new Date(now - LEAD_RATE_WINDOW_MS)),
						),
					),
				db
					.select({ value: count() })
					.from(leadsTable)
					.where(
						and(
							eq(leadsTable.ipHash, ipHash),
							gte(leadsTable.createdAt, new Date(now - LEAD_DAILY_WINDOW_MS)),
						),
					),
			]);
			if (
				(recent?.value ?? 0) >= MAX_LEADS_PER_WINDOW ||
				(daily?.value ?? 0) >= MAX_LEADS_PER_DAY
			) {
				throw new Error(
					"We've received several requests from you recently. Please call us or try again shortly.",
				);
			}
		}

		// Spam protection (PRD §12.3): Turnstile check + server-side scoring.
		const userAgent = requestUserAgent();
		const spamSettings = await getDealerSpamSettings();
		const honeypotFilled = Boolean(data.website?.trim());
		let turnstileFailed = false;
		if (spamSettings.enabled && !honeypotFilled) {
			const turnstile = await verifyTurnstileToken({
				token: data.turnstileToken,
				remoteIp: requestRawIp(),
				expectedAction: `lead_${data.type}`,
			});
			if (turnstile.status === "retry_required") {
				throw new Error("Please complete the security check and try again.");
			}
			if (turnstile.status === "failed") {
				turnstileFailed = true;
			}
		}

		const cleanEmail = data.email.toLowerCase();
		let isDuplicate = false;
		if (spamSettings.enabled && data.message.trim().length >= 8) {
			const [dup] = await db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.email, cleanEmail),
						eq(leadsTable.message, data.message),
						gte(leadsTable.createdAt, new Date(now - DUPLICATE_WINDOW_MS)),
					),
				);
			isDuplicate = (dup?.value ?? 0) > 0;
		}

		const spam = spamSettings.enabled
			? evaluateLeadSpam({
					name: data.name,
					email: cleanEmail,
					message: data.message,
					website: data.website,
					userAgent,
					turnstileFailed,
					formStartedAt: data.formStartedAt,
					nowMs: now,
					flagDisposableEmails: spamSettings.flagDisposableEmails,
					isDuplicate,
				})
			: { isSpam: false, score: 0, reasons: [] };

		// Only keep photos we issued upload URLs for and that no other lead has claimed.
		const requestedPhotos = [
			...new Set(data.customerVehicle?.photos ?? []),
		].slice(0, MAX_LEAD_PHOTOS);
		const photos =
			requestedPhotos.length > 0
				? (
						await db
							.select({ path: leadPhotoUploadsTable.path })
							.from(leadPhotoUploadsTable)
							.where(
								and(
									inArray(leadPhotoUploadsTable.path, requestedPhotos),
									isNull(leadPhotoUploadsTable.leadId),
								),
							)
					)
						.map((r) => r.path)
						.sort(
							(a, b) => requestedPhotos.indexOf(a) - requestedPhotos.indexOf(b),
						)
				: [];
		const lead = data.customerVehicle
			? {
					...data,
					customerVehicle: {
						...data.customerVehicle,
						photos,
						photoCount: photos.length,
					},
				}
			: data;

		const {
			type,
			name,
			email,
			phone,
			contactPreference,
			message,
			smsConsent,
			marketingEmailConsent,
			marketingSmsConsent,
			attribution,
			consent: _consent,
			website: _website,
			turnstileToken: _turnstileToken,
			formStartedAt: _formStartedAt,
			stock: _stock,
			...details
		} = lead;
		if (details.customerVehicle) {
			const { photos: _photos, ...carWithoutPhotos } = details.customerVehicle;
			details.customerVehicle = { ...carWithoutPhotos, photos: [] };
		}

		const primaryLocation = await getPrimaryLocation();
		const resolvedLocation =
			vehicle?.location ?? toVehicleLocation(primaryLocation);
		const resolvedLocationId = vehicle?.locationId ?? primaryLocation.id;

		const [saved] = await db
			.insert(leadsTable)
			.values({
				reference,
				locationId: resolvedLocationId,
				type,
				name,
				email: email.toLowerCase(),
				phone,
				contactPreference,
				message,
				smsConsent,
				marketingEmailConsent,
				marketingSmsConsent,
				consentText: {
					contact: CONSENT_TEXT.contact,
					...(smsConsent ? { sms: CONSENT_TEXT.sms } : {}),
					...(marketingEmailConsent
						? { marketingEmail: CONSENT_TEXT.marketingEmail }
						: {}),
					...(marketingSmsConsent
						? { marketingSms: CONSENT_TEXT.marketingSms }
						: {}),
				},
				consentCapturedAt: new Date(),
				vehicleId: vehicle?.id ?? null,
				vehicleSnapshot: snapshot ? { ...snapshot } : null,
				details: JSON.parse(JSON.stringify(details)) as Record<string, unknown>,
				sourceUrl: attribution?.pageUrl ?? "",
				landingUrl: attribution?.landingUrl ?? "",
				referrer: attribution?.referrer ?? "",
				utm: attribution?.utm ?? {},
				deviceType: deviceTypeFrom(userAgent),
				userAgent,
				ipHash,
				photos,
				isSpam: spam.isSpam,
				spamScore: spam.score,
				spamReasons: spam.reasons,
			})
			.returning({ id: leadsTable.id, createdAt: leadsTable.createdAt });

		if (photos.length > 0) {
			await db
				.update(leadPhotoUploadsTable)
				.set({ leadId: saved.id })
				.where(inArray(leadPhotoUploadsTable.path, photos));
		}

		if (spam.isSpam) {
			// Zero side effects on quarantine: no dealer alert, no auto-reply (no backscatter),
			// no CRM webhook/ADF, and no vehicle inquiry analytics inflation.
			const reasonSummary = spam.reasons.map(spamReasonLabel).join(", ");
			await db
				.insert(leadActivitiesTable)
				.values({
					leadId: saved.id,
					kind: "system",
					body: `Held in Spam (score ${spam.score}${reasonSummary ? `: ${reasonSummary}` : ""})`,
				})
				.catch((err) =>
					console.error("[lead] spam activity insert failed", err),
				);
			return { ok: true as const, reference };
		}

		if (vehicle) void recordVehicleEvent(vehicle.id, "inquiry");
		// CRM timeline starts at the enquiry. Best effort: never fail the submission.
		await db
			.insert(leadActivitiesTable)
			.values({ leadId: saved.id, kind: "system", body: "Enquiry received" })
			.catch((err) => console.error("[lead] activity insert failed", err));

		// Await the emails: serverless functions can stop as soon as the response is sent.
		const recipients = await leadRecipients(resolvedLocationId);
		const photoLinks =
			photos.length > 0
				? await signLeadPhotoUrls(photos, EMAIL_PHOTO_LINK_SECONDS).catch(
						(err) => {
							console.error("[lead] could not sign photo links", err);
							return [];
						},
					)
				: [];
		const [dealer, customer, crm] = await Promise.all([
			recipients.length > 0
				? sendDealerLeadNotification({
						to: recipients,
						lead,
						reference,
						vehicle: snapshot,
						sourceUrl: attribution?.pageUrl ?? "",
						leadId: saved.id,
						photoLinks: photoLinks.map((p) => p.url),
						photoCount: photos.length,
					})
				: Promise.resolve({
						ok: false as const,
						error: "No lead recipients configured",
					}),
			sendCustomerLeadAutoReply({
				lead,
				reference,
				vehicle: snapshot,
				replyTo: recipients[0],
			}),
			deliverLeadToCrm({
				lead,
				reference,
				createdAt: saved.createdAt,
				vehicle: snapshot,
				location: resolvedLocation,
				attribution,
			}),
		]);

		const errors = [
			dealer.ok ? null : `dealer: ${dealer.error}`,
			customer.ok ? null : `customer: ${customer.error}`,
			...crm.errors.map((e) => `crm ${e}`),
		].filter(Boolean);
		if (errors.length) console.error("[lead] email problem", reference, errors);
		await db
			.update(leadsTable)
			.set({
				notifiedAt: dealer.ok ? new Date() : null,
				crmSentAt: crm.sent ? new Date() : null,
				notifyError: errors.length ? errors.join("; ").slice(0, 500) : null,
			})
			.where(eq(leadsTable.id, saved.id));

		return { ok: true as const, reference };
	});
