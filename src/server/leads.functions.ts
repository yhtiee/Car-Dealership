import { createServerFn } from "@tanstack/react-start";
import { and, count, eq, gte, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { leadSchema, MAX_LEAD_PHOTOS } from "#/lib/leads";
import { site } from "#/lib/site";
import { getDb } from "#/server/db";
import {
	adminUsersTable,
	leadPhotoUploadsTable,
	leadsTable,
} from "#/server/db/schema";
import { getServerEnv, hasDatabaseUrl } from "#/server/env";
import { inventory, recordVehicleEvent } from "./inventory-repository";
import {
	type LeadVehicleSnapshot,
	sendCustomerLeadAutoReply,
	sendDealerLeadNotification,
} from "./leads/email";
import {
	deviceTypeFrom,
	requestIpHash,
	requestUserAgent,
} from "./request-meta";
import { createLeadPhotoUpload, signLeadPhotoUrls } from "./storage";

/** Photo uploads: per form draft and per visitor per hour. */
const MAX_PHOTO_UPLOADS_PER_IP_HOUR = 40;
const LEAD_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/** Dealer email photo links stay valid for a week. */
const EMAIL_PHOTO_LINK_SECONDS = 7 * 24 * 3600;

/** Per-visitor limit (PRD §12.3): this many enquiries per window from one IP. */
const MAX_LEADS_PER_WINDOW = 5;
const LEAD_RATE_WINDOW_MS = 10 * 60_000;

function newReference(): string {
	const rand = Math.floor(Math.random() * 36 ** 2)
		.toString(36)
		.padStart(2, "0");
	return `L-${Date.now().toString(36)}${rand}`.toUpperCase();
}

async function leadRecipients(): Promise<string[]> {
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
		if (!hasDatabaseUrl()) {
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
					stock: vehicle.stock,
					vin: vehicle.vin,
					title: vehicle.fullTitle,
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
		if (ipHash) {
			const [recent] = await db
				.select({ value: count() })
				.from(leadsTable)
				.where(
					and(
						eq(leadsTable.ipHash, ipHash),
						gte(
							leadsTable.createdAt,
							new Date(Date.now() - LEAD_RATE_WINDOW_MS),
						),
					),
				);
			if ((recent?.value ?? 0) >= MAX_LEADS_PER_WINDOW) {
				throw new Error(
					"We've received several requests from you in the last few minutes. Please call us or try again shortly.",
				);
			}
		}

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

		const userAgent = requestUserAgent();
		const {
			type,
			name,
			email,
			phone,
			contactPreference,
			message,
			smsConsent,
			attribution,
			consent: _consent,
			website: _website,
			stock: _stock,
			...details
		} = lead;
		if (details.customerVehicle) {
			const { photos: _photos, ...carWithoutPhotos } = details.customerVehicle;
			details.customerVehicle = { ...carWithoutPhotos, photos: [] };
		}

		const [saved] = await db
			.insert(leadsTable)
			.values({
				reference,
				type,
				name,
				email: email.toLowerCase(),
				phone,
				contactPreference,
				message,
				smsConsent,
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
			})
			.returning({ id: leadsTable.id });

		if (photos.length > 0) {
			await db
				.update(leadPhotoUploadsTable)
				.set({ leadId: saved.id })
				.where(inArray(leadPhotoUploadsTable.path, photos));
		}

		if (vehicle) void recordVehicleEvent(vehicle.id, "inquiry");

		// Await the emails: serverless functions can stop as soon as the response is sent.
		const recipients = await leadRecipients();
		const photoLinks =
			photos.length > 0
				? await signLeadPhotoUrls(photos, EMAIL_PHOTO_LINK_SECONDS).catch(
						(err) => {
							console.error("[lead] could not sign photo links", err);
							return [];
						},
					)
				: [];
		const [dealer, customer] = await Promise.all([
			recipients.length > 0
				? sendDealerLeadNotification({
						to: recipients,
						lead,
						reference,
						vehicle: snapshot,
						sourceUrl: attribution?.pageUrl ?? "",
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
		]);

		const errors = [
			dealer.ok ? null : `dealer: ${dealer.error}`,
			customer.ok ? null : `customer: ${customer.error}`,
		].filter(Boolean);
		if (errors.length) console.error("[lead] email problem", reference, errors);
		await db
			.update(leadsTable)
			.set({
				notifiedAt: dealer.ok ? new Date() : null,
				notifyError: errors.length ? errors.join("; ").slice(0, 500) : null,
			})
			.where(eq(leadsTable.id, saved.id));

		return { ok: true as const, reference };
	});
