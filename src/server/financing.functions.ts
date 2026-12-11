import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
	buildFinancingLaunchUrl,
	FINANCING_ADAPTER_TYPES,
	FINANCING_CATEGORIES,
	type FinancingAdapterType,
	type FinancingCategory,
	isProviderEligibleForContext,
	type PublicFinancingProvider,
} from "#/lib/financing-providers";
import { locationSlug } from "#/lib/locations";
import { generateOpaqueToken } from "#/server/auth/crypto";
import {
	recordAuditLog,
	requirePermission,
	verifySensitiveActionStepUp,
} from "#/server/auth/session";
import { getDb, withDbRetry } from "#/server/db";
import {
	financingComplianceSignoffsTable,
	financingHandoffsTable,
	financingProvidersTable,
	vehiclesTable,
} from "#/server/db/schema";
import { hasDatabaseUrl } from "#/server/env";
import { encryptSecret, secretSummary } from "#/server/security/secrets";

const providerSchema = z.object({
	id: z.string().uuid().optional(),
	displayName: z.string().trim().min(2).max(100),
	slug: z.string().trim().max(64).default(""),
	adapterType: z.enum(FINANCING_ADAPTER_TYPES).default("hosted_redirect"),
	category: z.enum(FINANCING_CATEGORIES).default("full_application"),
	priority: z.number().int().min(1).max(999).default(100),
	headline: z.string().trim().max(140).default(""),
	description: z.string().trim().max(500).default(""),
	ctaLabel: z.string().trim().max(60).default("Apply for Financing"),
	disclosureText: z.string().trim().max(1200).default(""),
	launchUrl: z.string().trim().url("Enter a valid https:// portal URL"),
	dealerCode: z.string().trim().max(80).default(""),
	allowedIframeOrigin: z.string().trim().max(200).default(""),
	sandboxMode: z.boolean().default(true),
	apiSecret: z.string().max(400).optional(),
	eligibility: z
		.object({
			locationIds: z.array(z.string().uuid()).optional(),
			minPrice: z.number().int().min(0).nullable().optional(),
			maxPrice: z.number().int().min(0).nullable().optional(),
			minYear: z.number().int().min(1900).max(2035).nullable().optional(),
			maxMileage: z.number().int().min(0).nullable().optional(),
			allowedCategories: z.array(z.string()).optional(),
			excludedTitleStatuses: z.array(z.string()).optional(),
		})
		.default({}),
});

/** Public: return active, compliance-approved financing providers eligible for a vehicle/page. */
export const getEligibleFinancingProvidersFn = createServerFn({ method: "GET" })
	.validator(
		z
			.object({
				vehicleId: z.number().int().positive().optional(),
				locationId: z.string().uuid().optional(),
			})
			.optional(),
	)
	.handler(async ({ data }): Promise<PublicFinancingProvider[]> => {
		if (!hasDatabaseUrl()) return [];
		const db = getDb();
		const [providers, vehicleRows] = await withDbRetry(() =>
			Promise.all([
				db
					.select()
					.from(financingProvidersTable)
					.where(eq(financingProvidersTable.enabled, true))
					.orderBy(
						asc(financingProvidersTable.priority),
						asc(financingProvidersTable.displayName),
					),
				data?.vehicleId
					? db
							.select()
							.from(vehiclesTable)
							.where(eq(vehiclesTable.id, data.vehicleId))
							.limit(1)
					: Promise.resolve([]),
			]),
		);

		const v = vehicleRows[0];
		const ctx = v
			? {
					locationId: v.locationId,
					price: v.price,
					year: v.year,
					mileage: v.mileage,
					category: v.category,
					titleStatus: v.titleStatus,
				}
			: data?.locationId
				? { locationId: data.locationId }
				: undefined;

		return providers
			.filter(
				(p) =>
					Boolean(p.config?.launchUrl) &&
					isProviderEligibleForContext(p.eligibility, ctx),
			)
			.map((p) => ({
				id: p.id,
				slug: p.slug,
				displayName: p.displayName,
				adapterType: p.adapterType as FinancingAdapterType,
				category: p.category as FinancingCategory,
				headline: p.headline,
				description: p.description,
				ctaLabel: p.ctaLabel || "Apply for Financing",
				disclosureText: p.disclosureText,
				mode:
					p.adapterType === "embedded_iframe" && p.config?.allowedIframeOrigin
						? "iframe"
						: "redirect",
			}));
	});

/** Public: create a zero-PII handoff token and return the provider's prefilled launch URL. */
export const startFinancingHandoffFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			providerId: z.string().uuid(),
			vehicleId: z.number().int().positive().optional(),
			estimatedDownPayment: z.number().int().min(0).max(500_000).optional(),
			estimatedTermMonths: z.number().int().min(12).max(96).optional(),
			utm: z.record(z.string(), z.string()).optional(),
		}),
	)
	.handler(async ({ data }) => {
		const db = getDb();
		const [provider] = await db
			.select()
			.from(financingProvidersTable)
			.where(
				and(
					eq(financingProvidersTable.id, data.providerId),
					eq(financingProvidersTable.enabled, true),
				),
			)
			.limit(1);
		if (!provider || !provider.config?.launchUrl) {
			throw new Error("This financing option is currently unavailable.");
		}

		const [vehicle] = data.vehicleId
			? await db
					.select()
					.from(vehiclesTable)
					.where(eq(vehiclesTable.id, data.vehicleId))
					.limit(1)
			: [undefined];

		const handoffToken = `FIN-${generateOpaqueToken(10).toUpperCase()}`;
		await db.insert(financingHandoffsTable).values({
			handoffToken,
			providerId: provider.id,
			vehicleId: vehicle?.id ?? null,
			locationId: vehicle?.locationId ?? null,
			status: "started",
			estimatedDownPayment: data.estimatedDownPayment ?? null,
			estimatedTermMonths: data.estimatedTermMonths ?? null,
			utm: data.utm ?? {},
		});

		const url = buildFinancingLaunchUrl(provider.config.launchUrl, {
			dealerCode: provider.config.dealerCode,
			handoffToken,
			stock: vehicle?.stock,
			vin: vehicle?.vin,
			year: vehicle?.year,
			make: vehicle?.make,
			model: vehicle?.model,
			price: vehicle?.price,
			downPayment: data.estimatedDownPayment,
			termMonths: data.estimatedTermMonths,
			paramMap: provider.config.paramMap,
		});

		return {
			handoffToken,
			url,
			mode:
				provider.adapterType === "embedded_iframe" &&
				provider.config.allowedIframeOrigin
					? ("iframe" as const)
					: ("redirect" as const),
		};
	});

/** Admin: list all financing providers with compliance sign-off status and handoff counts. */
export const adminListFinancingProvidersFn = createServerFn({
	method: "GET",
}).handler(async () => {
	await requirePermission("integrations.manage");
	const db = getDb();
	const [providers, signoffs, handoffCounts] = await withDbRetry(() =>
		Promise.all([
			db
				.select()
				.from(financingProvidersTable)
				.orderBy(
					asc(financingProvidersTable.priority),
					asc(financingProvidersTable.displayName),
				),
			db
				.select()
				.from(financingComplianceSignoffsTable)
				.where(isNull(financingComplianceSignoffsTable.revokedAt))
				.orderBy(desc(financingComplianceSignoffsTable.approvedAt)),
			db
				.select({
					providerId: financingHandoffsTable.providerId,
					total: sql<number>`count(*)::int`,
				})
				.from(financingHandoffsTable)
				.groupBy(financingHandoffsTable.providerId),
		]),
	);

	const latestSignoff = new Map<
		string,
		typeof financingComplianceSignoffsTable.$inferSelect
	>();
	for (const s of signoffs) {
		if (!latestSignoff.has(s.providerId)) latestSignoff.set(s.providerId, s);
	}
	const countMap = new Map(handoffCounts.map((c) => [c.providerId, c.total]));

	return providers.map((p) => {
		const signoff = latestSignoff.get(p.id);
		const compliant = Boolean(
			signoff &&
				signoff.contractSigned &&
				signoff.securityPostureConfirmed &&
				signoff.privacyPolicyUpdated &&
				signoff.disclosuresCounselApproved &&
				signoff.ftcSafeguardsReviewed &&
				signoff.sandboxE2eTested,
		);
		return {
			id: p.id,
			slug: p.slug,
			displayName: p.displayName,
			adapterType: p.adapterType as FinancingAdapterType,
			category: p.category as FinancingCategory,
			enabled: p.enabled,
			priority: p.priority,
			headline: p.headline,
			description: p.description,
			ctaLabel: p.ctaLabel,
			disclosureText: p.disclosureText,
			config: p.config,
			eligibility: p.eligibility,
			hasCredentials: secretSummary(p.encryptedCredentials).configured,
			compliant,
			signoff: signoff
				? {
						approvedByEmail: signoff.approvedByEmail,
						approvedAt: signoff.approvedAt.toISOString(),
						notes: signoff.notes,
					}
				: null,
			handoffCount: countMap.get(p.id) ?? 0,
		};
	});
});

/** Admin (Owner): create or update a financing provider (starts disabled until FS-04 signed). */
export const adminSaveFinancingProviderFn = createServerFn({ method: "POST" })
	.validator(providerSchema)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const slug = locationSlug(data.slug || data.displayName);
		if (!slug) throw new Error("Enter a valid provider name or slug.");
		const now = new Date();
		const config = {
			launchUrl: data.launchUrl,
			dealerCode: data.dealerCode,
			allowedIframeOrigin: data.allowedIframeOrigin,
			sandboxMode: data.sandboxMode,
		};

		const db = getDb();
		if (data.id) {
			const [existing] = await db
				.select()
				.from(financingProvidersTable)
				.where(eq(financingProvidersTable.id, data.id))
				.limit(1);
			if (!existing) throw new Error("Provider not found.");

			await db
				.update(financingProvidersTable)
				.set({
					slug,
					displayName: data.displayName,
					adapterType: data.adapterType,
					category: data.category,
					priority: data.priority,
					headline: data.headline,
					description: data.description,
					ctaLabel: data.ctaLabel,
					disclosureText: data.disclosureText,
					config,
					eligibility: data.eligibility,
					...(data.apiSecret?.trim()
						? { encryptedCredentials: encryptSecret(data.apiSecret.trim()) }
						: {}),
					updatedAt: now,
				})
				.where(eq(financingProvidersTable.id, existing.id));
		} else {
			await db.insert(financingProvidersTable).values({
				slug,
				displayName: data.displayName,
				adapterType: data.adapterType,
				category: data.category,
				enabled: false,
				priority: data.priority,
				headline: data.headline,
				description: data.description,
				ctaLabel: data.ctaLabel,
				disclosureText: data.disclosureText,
				config,
				encryptedCredentials: data.apiSecret?.trim()
					? encryptSecret(data.apiSecret.trim())
					: "",
				eligibility: data.eligibility,
			});
		}

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "financing_provider_saved",
			summary: `Saved financing provider ${data.displayName} (${data.adapterType})`,
		});
		return { ok: true as const };
	});

/** Admin (Owner): record the mandatory 6-point PRD FS-04 compliance attestation (with step-up MFA). */
export const adminSubmitComplianceSignoffFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			providerId: z.string().uuid(),
			contractSigned: z.literal(true),
			securityPostureConfirmed: z.literal(true),
			privacyPolicyUpdated: z.literal(true),
			disclosuresCounselApproved: z.literal(true),
			ftcSafeguardsReviewed: z.literal(true),
			sandboxE2eTested: z.literal(true),
			notes: z.string().trim().max(1000).default(""),
			enableImmediately: z.boolean().default(true),
			stepUpToken: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		if (!(await verifySensitiveActionStepUp(auth, data.stepUpToken))) {
			throw new Error(
				"Verification required for financing compliance sign-off.",
			);
		}

		const db = getDb();
		const [provider] = await db
			.select()
			.from(financingProvidersTable)
			.where(eq(financingProvidersTable.id, data.providerId))
			.limit(1);
		if (!provider) throw new Error("Financing provider not found.");

		await db.insert(financingComplianceSignoffsTable).values({
			providerId: provider.id,
			contractSigned: true,
			securityPostureConfirmed: true,
			privacyPolicyUpdated: true,
			disclosuresCounselApproved: true,
			ftcSafeguardsReviewed: true,
			sandboxE2eTested: true,
			notes: data.notes,
			approvedByUserId: auth.user.id,
			approvedByEmail: auth.user.email,
		});

		if (data.enableImmediately) {
			await db
				.update(financingProvidersTable)
				.set({ enabled: true, updatedAt: new Date() })
				.where(eq(financingProvidersTable.id, provider.id));
		}

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "financing_compliance_signed",
			summary: `Completed FS-04 compliance sign-off for ${provider.displayName}${data.enableImmediately ? " and enabled live" : ""}`,
		});
		return { ok: true as const };
	});

/** Admin (Owner): enable/disable a financing provider (enforces active FS-04 sign-off before enabling). */
export const adminToggleFinancingProviderFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			providerId: z.string().uuid(),
			enabled: z.boolean(),
		}),
	)
	.handler(async ({ data }) => {
		const auth = await requirePermission("integrations.manage");
		const db = getDb();
		const [provider] = await db
			.select()
			.from(financingProvidersTable)
			.where(eq(financingProvidersTable.id, data.providerId))
			.limit(1);
		if (!provider) throw new Error("Provider not found.");

		if (data.enabled) {
			const [signoff] = await db
				.select()
				.from(financingComplianceSignoffsTable)
				.where(
					and(
						eq(financingComplianceSignoffsTable.providerId, provider.id),
						isNull(financingComplianceSignoffsTable.revokedAt),
					),
				)
				.orderBy(desc(financingComplianceSignoffsTable.approvedAt))
				.limit(1);
			if (
				!signoff ||
				!signoff.contractSigned ||
				!signoff.securityPostureConfirmed ||
				!signoff.privacyPolicyUpdated ||
				!signoff.disclosuresCounselApproved ||
				!signoff.ftcSafeguardsReviewed ||
				!signoff.sandboxE2eTested
			) {
				throw new Error(
					"Complete the 6-point FS-04 compliance checklist before enabling this lender.",
				);
			}
		}

		await db
			.update(financingProvidersTable)
			.set({ enabled: data.enabled, updatedAt: new Date() })
			.where(eq(financingProvidersTable.id, provider.id));

		await recordAuditLog({
			actorEmail: auth.user.email,
			actorUserId: auth.user.id,
			action: "financing_provider_toggled",
			summary: `${data.enabled ? "Enabled" : "Disabled"} financing provider ${provider.displayName}`,
		});
		return { ok: true as const };
	});
