import {
	bigserial,
	boolean,
	customType,
	doublePrecision,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	serial,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

/** 7 entries (0 = Sunday): [open, close] in 24h local time, null = closed. */
export type LocationHoursJson = ([number, number] | null)[];

/** Dealership lots (PRD FX-02). One row is the primary location. */
export const locationsTable = pgTable("locations", {
	id: uuid("id").defaultRandom().primaryKey(),
	slug: text("slug").notNull().unique(),
	code: text("code").notNull().unique(),
	name: text("name").notNull(),
	legalName: text("legal_name").notNull().default(""),
	isPrimary: boolean("is_primary").notNull().default(false),
	isActive: boolean("is_active").notNull().default(true),
	isPublic: boolean("is_public").notNull().default(true),
	phone: text("phone").notNull().default(""),
	tel: text("tel").notNull().default(""),
	sms: text("sms").notNull().default(""),
	email: text("email").notNull().default(""),
	street: text("street").notNull().default(""),
	suite: text("suite").notNull().default(""),
	city: text("city").notNull().default(""),
	region: text("region").notNull().default(""),
	postalCode: text("postal_code").notNull().default(""),
	country: text("country").notNull().default("US"),
	lat: doublePrecision("lat"),
	lng: doublePrecision("lng"),
	mapsPlaceId: text("maps_place_id").notNull().default(""),
	timeZone: text("time_zone").notNull().default("America/Los_Angeles"),
	hours: jsonb("hours").$type<LocationHoursJson>().notNull(),
	dealerLicence: text("dealer_licence").notNull().default(""),
	docFeeMax: text("doc_fee_max").notNull().default(""),
	leadNotifyEmails: text("lead_notify_emails").array().notNull().default([]),
	seoTitle: text("seo_title").notNull().default(""),
	seoDescription: text("seo_description").notNull().default(""),
	aboutCopy: text("about_copy").notNull().default(""),
	sortOrder: integer("sort_order").notNull().default(0),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Cron / background job history (one row per run). */
export const jobRunsTable = pgTable("job_runs", {
	id: uuid("id").defaultRandom().primaryKey(),
	jobName: text("job_name").notNull(),
	/** running | success | failed | skipped */
	status: text("status").notNull().default("running"),
	trigger: text("trigger").notNull().default("cron"),
	summary: jsonb("summary")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	error: text("error"),
	startedAt: timestamp("started_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const vehiclesTable = pgTable("vehicles", {
	id: serial("id").primaryKey(),
	locationId: uuid("location_id")
		.notNull()
		.references(() => locationsTable.id),
	stock: text("stock").notNull().unique(),
	vin: text("vin").notNull().default(""),
	slug: text("slug").notNull().unique(),
	year: integer("year").notNull(),
	make: text("make").notNull(),
	model: text("model").notNull(),
	trim: text("trim").notNull().default(""),
	title: text("title").notNull(),
	fullTitle: text("full_title").notNull(),
	price: integer("price").notNull().default(0),
	previousPrice: integer("previous_price"),
	callForPrice: boolean("call_for_price").notNull().default(false),
	showPaymentEstimate: boolean("show_payment_estimate").notNull().default(true),
	mileage: integer("mileage").notNull().default(0),
	body: text("body").notNull().default("SUV"),
	category: text("category").notNull().default("suv"),
	drivetrain: text("drivetrain").notNull().default("AWD"),
	transmission: text("transmission").notNull().default("Automatic"),
	gearbox: text("gearbox").notNull().default("Automatic"),
	fuel: text("fuel").notNull().default("Gasoline"),
	engine: text("engine").notNull().default(""),
	economy: text("economy").notNull().default("—"),
	exteriorColor: text("exterior_color").notNull().default("Unspecified"),
	interiorColor: text("interior_color").notNull().default("Unspecified"),
	titleStatus: text("title_status").notNull().default("Clean"),
	status: text("status").notNull().default("available"),
	featuredOrder: integer("featured_order"),
	published: boolean("published").notNull().default(true),
	archived: boolean("archived").notNull().default(false),
	description: text("description").notNull().default(""),
	highlights: jsonb("highlights").$type<string[]>().notNull().default([]),
	disclosures: jsonb("disclosures").$type<string[]>().notNull().default([]),
	customDisclosure: text("custom_disclosure").notNull().default(""),
	historyReportUrl: text("history_report_url").notNull().default(""),
	/** as_is | implied_only | dealer_limited | manufacturer | service_contract (FTC Buyers Guide). */
	warrantyType: text("warranty_type").notNull().default("as_is"),
	warrantyDetails: text("warranty_details").notNull().default(""),
	/** Link to this vehicle's FTC Buyers Guide (PDF), if published. */
	buyersGuideUrl: text("buyers_guide_url").notNull().default(""),
	/** Promotional offer: shown only until promoExpiresAt. */
	promoLabel: text("promo_label").notNull().default(""),
	promoConditions: text("promo_conditions").notNull().default(""),
	promoExpiresAt: timestamp("promo_expires_at", { withTimezone: true }),
	/** amount ($ off) | percent (% off) | other (text-only offer). */
	promoType: text("promo_type").notNull().default("other"),
	/** Dollars (amount) or whole percent (percent); null for "other". */
	promoAmount: integer("promo_amount"),
	/** Promotion goes live at this time; null = as soon as it is saved. */
	promoStartsAt: timestamp("promo_starts_at", { withTimezone: true }),
	/** Show in the homepage Featured row while the promotion is live. */
	promoFeatured: boolean("promo_featured").notNull().default(false),
	features: jsonb("features")
		.$type<Record<string, string[]>>()
		.notNull()
		.default({}),
	classicVinOverride: boolean("classic_vin_override").notNull().default(false),
	decodedFields: jsonb("decoded_fields")
		.$type<string[]>()
		.notNull()
		.default([]),
	decoderRaw: jsonb("decoder_raw").$type<Record<string, unknown> | null>(),
	acquisitionCost: integer("acquisition_cost"),
	acquisitionSource: text("acquisition_source").notNull().default(""),
	internalNotes: text("internal_notes").notNull().default(""),
	listedAt: timestamp("listed_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	soldAt: timestamp("sold_at", { withTimezone: true }),
	soldPrice: integer("sold_price"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const vehicleMediaTable = pgTable("vehicle_media", {
	id: uuid("id").defaultRandom().primaryKey(),
	vehicleId: integer("vehicle_id")
		.notNull()
		.references(() => vehiclesTable.id, { onDelete: "cascade" }),
	kind: text("kind").notNull().default("photo"),
	photoKey: text("photo_key"),
	storagePath: text("storage_path"),
	url: text("url"),
	externalVideoUrl: text("external_video_url"),
	name: text("name").notNull().default(""),
	mimeType: text("mime_type"),
	sizeBytes: integer("size_bytes"),
	width: integer("width"),
	height: integer("height"),
	sortOrder: integer("sort_order").notNull().default(0),
	isCover: boolean("is_cover").notNull().default(false),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const vehiclePriceHistoryTable = pgTable("vehicle_price_history", {
	id: uuid("id").defaultRandom().primaryKey(),
	vehicleId: integer("vehicle_id")
		.notNull()
		.references(() => vehiclesTable.id, { onDelete: "cascade" }),
	previousPrice: integer("previous_price"),
	newPrice: integer("new_price").notNull(),
	changedBy: text("changed_by").notNull(),
	note: text("note").notNull().default(""),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export interface PermissionOverridesJson {
	grant?: string[];
	revoke?: string[];
}

export const adminUsersTable = pgTable("admin_users", {
	id: uuid("id").defaultRandom().primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	/** owner | manager | sales | inventory_photo */
	role: text("role").notNull().default("owner"),
	/** active | suspended */
	status: text("status").notNull().default("active"),
	allLocations: boolean("all_locations").notNull().default(true),
	permissionOverrides: jsonb("permission_overrides")
		.$type<PermissionOverridesJson>()
		.notNull()
		.default({}),
	phone: text("phone").notNull().default(""),
	title: text("title").notNull().default(""),
	deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
	invitedBy: uuid("invited_by"),
	passwordHash: text("password_hash").notNull(),
	twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
	twoFactorEmail: text("two_factor_email").notNull(),
	backupCodeHashes: jsonb("backup_code_hashes")
		.$type<string[]>()
		.notNull()
		.default([]),
	sessionTimeoutMinutes: integer("session_timeout_minutes")
		.notNull()
		.default(30),
	failedAttempts: integer("failed_attempts").notNull().default(0),
	lockedUntil: timestamp("locked_until", { withTimezone: true }),
	lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const adminUserLocationsTable = pgTable(
	"admin_user_locations",
	{
		userId: uuid("user_id")
			.notNull()
			.references(() => adminUsersTable.id, { onDelete: "cascade" }),
		locationId: uuid("location_id")
			.notNull()
			.references(() => locationsTable.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.locationId] })],
);

export const adminInvitationsTable = pgTable("admin_invitations", {
	id: uuid("id").defaultRandom().primaryKey(),
	email: text("email").notNull(),
	name: text("name").notNull(),
	role: text("role").notNull().default("sales"),
	title: text("title").notNull().default(""),
	allLocations: boolean("all_locations").notNull().default(true),
	locationIds: uuid("location_ids").array().notNull().default([]),
	permissionOverrides: jsonb("permission_overrides")
		.$type<PermissionOverridesJson>()
		.notNull()
		.default({}),
	tokenHash: text("token_hash").notNull().unique(),
	invitedBy: uuid("invited_by").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	acceptedAt: timestamp("accepted_at", { withTimezone: true }),
	revokedAt: timestamp("revoked_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const adminSessionsTable = pgTable("admin_sessions", {
	id: uuid("id").defaultRandom().primaryKey(),
	userId: uuid("user_id")
		.notNull()
		.references(() => adminUsersTable.id, { onDelete: "cascade" }),
	tokenHash: text("token_hash").notNull().unique(),
	trustedDevice: boolean("trusted_device").notNull().default(false),
	userAgent: text("user_agent"),
	ipAddress: text("ip_address"),
	lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const adminOtpChallengesTable = pgTable("admin_otp_challenges", {
	id: uuid("id").defaultRandom().primaryKey(),
	userId: uuid("user_id")
		.notNull()
		.references(() => adminUsersTable.id, { onDelete: "cascade" }),
	email: text("email").notNull(),
	purpose: text("purpose").notNull(),
	codeHash: text("code_hash").notNull(),
	trustedDevice: boolean("trusted_device").notNull().default(false),
	attempts: integer("attempts").notNull().default(0),
	expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
	consumedAt: timestamp("consumed_at", { withTimezone: true }),
	stepUpTokenHash: text("step_up_token_hash"),
	stepUpExpiresAt: timestamp("step_up_expires_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const auditLogsTable = pgTable("audit_logs", {
	id: uuid("id").defaultRandom().primaryKey(),
	actorEmail: text("actor_email").notNull(),
	actorUserId: uuid("actor_user_id").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	locationId: uuid("location_id").references(() => locationsTable.id, {
		onDelete: "set null",
	}),
	action: text("action").notNull(),
	vehicleId: integer("vehicle_id").references(() => vehiclesTable.id, {
		onDelete: "set null",
	}),
	vehicleTitle: text("vehicle_title"),
	summary: text("summary").notNull(),
	metadata: jsonb("metadata")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const backupRecordsTable = pgTable("backup_records", {
	id: uuid("id").defaultRandom().primaryKey(),
	type: text("type").notNull(),
	scope: text("scope").notNull(),
	recordCount: integer("record_count").notNull().default(0),
	actorEmail: text("actor_email").notNull(),
	filename: text("filename").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** In-app notices for admins (e.g. a promotion ended), shown on the dashboard until dismissed. */
export const adminNotificationsTable = pgTable("admin_notifications", {
	id: uuid("id").defaultRandom().primaryKey(),
	kind: text("kind").notNull(),
	title: text("title").notNull(),
	body: text("body").notNull().default(""),
	vehicleId: integer("vehicle_id").references(() => vehiclesTable.id, {
		onDelete: "set null",
	}),
	metadata: jsonb("metadata")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
});

export const vehicleEventsTable = pgTable("vehicle_events", {
	id: bigserial("id", { mode: "number" }).primaryKey(),
	vehicleId: integer("vehicle_id")
		.notNull()
		.references(() => vehiclesTable.id, { onDelete: "cascade" }),
	eventType: text("event_type").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const dealerSettingsTable = pgTable("dealer_settings", {
	id: text("id").primaryKey().default("default"),
	/** Per-location override row; null on the global 'default' row. */
	locationId: uuid("location_id")
		.unique()
		.references(() => locationsTable.id, { onDelete: "cascade" }),
	historyReportEnabled: boolean("history_report_enabled")
		.notNull()
		.default(false),
	historyReportProvider: text("history_report_provider")
		.notNull()
		.default("none"),
	historyReportProviderName: text("history_report_provider_name")
		.notNull()
		.default(""),
	historyReportDealerId: text("history_report_dealer_id").notNull().default(""),
	historyReportPartnerCode: text("history_report_partner_code")
		.notNull()
		.default(""),
	historyReportUrlTemplate: text("history_report_url_template")
		.notNull()
		.default(""),
	historyReportApiKey: text("history_report_api_key").notNull().default(""),
	/** CRM reply templates (Admin → CRM → Templates). Empty = use the built-in defaults. */
	replyTemplates: jsonb("reply_templates")
		.$type<{ id: string; name: string; body: string }[]>()
		.notNull()
		.default([]),
	/** Website spam protection settings (PRD §12.3). */
	spamProtectionEnabled: boolean("spam_protection_enabled")
		.notNull()
		.default(true),
	spamFlagDisposableEmails: boolean("spam_flag_disposable_emails")
		.notNull()
		.default(true),
	spamRetentionDays: integer("spam_retention_days").notNull().default(30),
	updatedBy: text("updated_by").notNull().default(""),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Website enquiries (PRD §9). Contact details are personal data: admin-only, never public. */
export const leadsTable = pgTable("leads", {
	id: uuid("id").defaultRandom().primaryKey(),
	reference: text("reference").notNull().unique(),
	/** Dealership lot handling this enquiry (vehicle's lot, or the primary lot). */
	locationId: uuid("location_id").references(() => locationsTable.id, {
		onDelete: "set null",
	}),
	assignedToUserId: uuid("assigned_to_user_id").references(
		() => adminUsersTable.id,
		{ onDelete: "set null" },
	),
	assignedAt: timestamp("assigned_at", { withTimezone: true }),
	type: text("type").notNull(),
	status: text("status").notNull().default("new"),
	name: text("name").notNull(),
	email: text("email").notNull(),
	phone: text("phone").notNull(),
	contactPreference: text("contact_preference").notNull().default("call"),
	message: text("message").notNull().default(""),
	/** Texts about this enquiry (transactional). */
	smsConsent: boolean("sms_consent").notNull().default(false),
	/** Optional, unchecked-by-default marketing consents (never a condition of purchase). */
	marketingEmailConsent: boolean("marketing_email_consent")
		.notNull()
		.default(false),
	marketingSmsConsent: boolean("marketing_sms_consent")
		.notNull()
		.default(false),
	/** Exact checkbox wording the customer saw, keyed by consent (proof of consent). */
	consentText: jsonb("consent_text")
		.$type<Record<string, string>>()
		.notNull()
		.default({}),
	consentCapturedAt: timestamp("consent_captured_at", { withTimezone: true }),
	marketingOptedOutAt: timestamp("marketing_opted_out_at", {
		withTimezone: true,
	}),
	vehicleId: integer("vehicle_id").references(() => vehiclesTable.id, {
		onDelete: "set null",
	}),
	/** Vehicle as it was when the enquiry came in (title, stock, VIN, price, URL). */
	vehicleSnapshot: jsonb("vehicle_snapshot").$type<Record<
		string,
		unknown
	> | null>(),
	/** Type-specific answers: offer amount, test-drive time, trade-in car, etc. */
	details: jsonb("details")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	sourceUrl: text("source_url").notNull().default(""),
	landingUrl: text("landing_url").notNull().default(""),
	referrer: text("referrer").notNull().default(""),
	utm: jsonb("utm").$type<Record<string, string>>().notNull().default({}),
	deviceType: text("device_type").notNull().default("unknown"),
	userAgent: text("user_agent").notNull().default(""),
	ipHash: text("ip_hash").notNull().default(""),
	internalNotes: text("internal_notes").notNull().default(""),
	/** Private storage paths of customer photos (sell / trade-in). */
	photos: jsonb("photos").$type<string[]>().notNull().default([]),
	notifiedAt: timestamp("notified_at", { withTimezone: true }),
	notifyError: text("notify_error"),
	/** Delivered to the CRM webhook and/or ADF inbox (PRD LD-07); null if off or failed. */
	crmSentAt: timestamp("crm_sent_at", { withTimezone: true }),
	/** CRM: next reminder to get back to the customer. */
	nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
	followUpNote: text("follow_up_note").notNull().default(""),
	/** CRM: confirmed test drive / visit (may differ from the requested time). */
	appointmentAt: timestamp("appointment_at", { withTimezone: true }),
	/** "" | scheduled | showed | no_show | cancelled */
	appointmentStatus: text("appointment_status").notNull().default(""),
	/** First logged call / text / email, or the move to Contacted (speed-to-lead). */
	firstContactedAt: timestamp("first_contacted_at", { withTimezone: true }),
	lostReason: text("lost_reason").notNull().default(""),
	soldVehicleId: integer("sold_vehicle_id").references(() => vehiclesTable.id, {
		onDelete: "set null",
	}),
	/** Spam protection quarantine (PRD §12.3): suspected spam is held, never silently deleted. */
	isSpam: boolean("is_spam").notNull().default(false),
	spamScore: integer("spam_score").notNull().default(0),
	spamReasons: jsonb("spam_reasons").$type<string[]>().notNull().default([]),
	spamReviewedAt: timestamp("spam_reviewed_at", { withTimezone: true }),
	spamReviewedBy: text("spam_reviewed_by").notNull().default(""),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Every customer photo upload we issued: rate limits, and proof a submitted path is ours. */
export const leadPhotoUploadsTable = pgTable("lead_photo_uploads", {
	path: text("path").primaryKey(),
	draftId: uuid("draft_id").notNull(),
	ipHash: text("ip_hash").notNull().default(""),
	leadId: uuid("lead_id").references(() => leadsTable.id, {
		onDelete: "set null",
	}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** CRM timeline: what happened on a lead, newest first in the UI. */
export const leadActivitiesTable = pgTable("lead_activities", {
	id: uuid("id").defaultRandom().primaryKey(),
	leadId: uuid("lead_id")
		.notNull()
		.references(() => leadsTable.id, { onDelete: "cascade" }),
	/** note | call | text | email | status | appointment | follow_up | system */
	kind: text("kind").notNull(),
	/** reached | voicemail | no_answer | replied | sent ("" for non-contact kinds) */
	outcome: text("outcome").notNull().default(""),
	body: text("body").notNull().default(""),
	actorEmail: text("actor_email").notNull().default(""),
	actorUserId: uuid("actor_user_id").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Row types for *.functions.ts files: import with `import type` so the schema stays server-side. */
export type LeadRow = typeof leadsTable.$inferSelect;
export type LeadUpdate = Partial<typeof leadsTable.$inferInsert>;
export type LeadActivityRow = typeof leadActivitiesTable.$inferSelect;
export type LeadActivityInsert = typeof leadActivitiesTable.$inferInsert;
export type LocationRow = typeof locationsTable.$inferSelect;

/** Reservation & deposit policy (global 'default' + optional per-location override). */
export const reservationPoliciesTable = pgTable("reservation_policies", {
	id: text("id").primaryKey().default("default"),
	locationId: uuid("location_id")
		.unique()
		.references(() => locationsTable.id, { onDelete: "cascade" }),
	enabled: boolean("enabled").notNull().default(false),
	paymentProvider: text("payment_provider").notNull().default("stripe"),
	depositType: text("deposit_type").notNull().default("fixed"),
	depositAmountCents: integer("deposit_amount_cents").notNull().default(50000),
	depositPercent: doublePrecision("deposit_percent"),
	depositMinCents: integer("deposit_min_cents").notNull().default(25000),
	depositMaxCents: integer("deposit_max_cents").notNull().default(250000),
	captureMode: text("capture_mode").notNull().default("charge"),
	holdDurationHours: integer("hold_duration_hours").notNull().default(48),
	checkoutLockMinutes: integer("checkout_lock_minutes").notNull().default(15),
	refundable: boolean("refundable").notNull().default(true),
	allowCallForPrice: boolean("allow_call_for_price").notNull().default(false),
	excludedCategories: text("excluded_categories").array().notNull().default([]),
	minVehiclePrice: integer("min_vehicle_price").notNull().default(0),
	policySummary: text("policy_summary").notNull().default(""),
	termsMarkdown: text("terms_markdown").notNull().default(""),
	termsVersion: text("terms_version").notNull().default("2026-12-v1"),
	updatedBy: text("updated_by").notNull().default(""),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Online vehicle reservations with partial unique lock in Postgres. */
export const vehicleReservationsTable = pgTable("vehicle_reservations", {
	id: uuid("id").defaultRandom().primaryKey(),
	reference: text("reference").notNull().unique(),
	accessTokenHash: text("access_token_hash").notNull(),
	vehicleId: integer("vehicle_id")
		.notNull()
		.references(() => vehiclesTable.id, { onDelete: "restrict" }),
	locationId: uuid("location_id")
		.notNull()
		.references(() => locationsTable.id, { onDelete: "restrict" }),
	leadId: uuid("lead_id").references(() => leadsTable.id, {
		onDelete: "set null",
	}),
	/** pending_payment | active | converted | refunded | released | expired | failed */
	status: text("status").notNull().default("pending_payment"),
	customerName: text("customer_name").notNull(),
	customerEmail: text("customer_email").notNull(),
	customerPhone: text("customer_phone").notNull(),
	smsConsent: boolean("sms_consent").notNull().default(false),
	provider: text("provider").notNull().default("stripe"),
	providerCheckoutId: text("provider_checkout_id").unique(),
	providerPaymentId: text("provider_payment_id").unique(),
	amountCents: integer("amount_cents").notNull(),
	currency: text("currency").notNull().default("usd"),
	captureMode: text("capture_mode").notNull().default("charge"),
	paidAt: timestamp("paid_at", { withTimezone: true }),
	refundedCents: integer("refunded_cents").notNull().default(0),
	refundedAt: timestamp("refunded_at", { withTimezone: true }),
	refundReason: text("refund_reason").notNull().default(""),
	checkoutExpiresAt: timestamp("checkout_expires_at", {
		withTimezone: true,
	}).notNull(),
	holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
	extendedCount: integer("extended_count").notNull().default(0),
	convertedAt: timestamp("converted_at", { withTimezone: true }),
	releasedAt: timestamp("released_at", { withTimezone: true }),
	termsVersion: text("terms_version").notNull(),
	termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	policySnapshot: jsonb("policy_snapshot")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	vehicleSnapshot: jsonb("vehicle_snapshot")
		.$type<Record<string, unknown>>()
		.notNull()
		.default({}),
	ipHash: text("ip_hash").notNull().default(""),
	managedByUserId: uuid("managed_by_user_id").references(
		() => adminUsersTable.id,
		{ onDelete: "set null" },
	),
	internalNotes: text("internal_notes").notNull().default(""),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const paymentWebhookEventsTable = pgTable(
	"payment_webhook_events",
	{
		provider: text("provider").notNull(),
		providerEventId: text("provider_event_id").notNull(),
		eventType: text("event_type").notNull(),
		processedAt: timestamp("processed_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.provider, t.providerEventId] })],
);

export interface FinancingProviderConfigJson {
	launchUrl?: string;
	dealerCode?: string;
	allowedIframeOrigin?: string;
	sandboxMode?: boolean;
	paramMap?: Record<string, string>;
}

export interface FinancingEligibilityJson {
	locationIds?: string[];
	minPrice?: number | null;
	maxPrice?: number | null;
	minYear?: number | null;
	maxMileage?: number | null;
	allowedCategories?: string[];
	excludedTitleStatuses?: string[];
}

export const financingProvidersTable = pgTable("financing_providers", {
	id: uuid("id").defaultRandom().primaryKey(),
	slug: text("slug").notNull().unique(),
	displayName: text("display_name").notNull(),
	adapterType: text("adapter_type").notNull().default("hosted_redirect"),
	category: text("category").notNull().default("full_application"),
	enabled: boolean("enabled").notNull().default(false),
	priority: integer("priority").notNull().default(100),
	headline: text("headline").notNull().default(""),
	description: text("description").notNull().default(""),
	ctaLabel: text("cta_label").notNull().default("Apply for Financing"),
	disclosureText: text("disclosure_text").notNull().default(""),
	config: jsonb("config")
		.$type<FinancingProviderConfigJson>()
		.notNull()
		.default({}),
	encryptedCredentials: text("encrypted_credentials").notNull().default(""),
	eligibility: jsonb("eligibility")
		.$type<FinancingEligibilityJson>()
		.notNull()
		.default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const financingComplianceSignoffsTable = pgTable(
	"financing_compliance_signoffs",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		providerId: uuid("provider_id")
			.notNull()
			.references(() => financingProvidersTable.id, { onDelete: "cascade" }),
		contractSigned: boolean("contract_signed").notNull().default(false),
		securityPostureConfirmed: boolean("security_posture_confirmed")
			.notNull()
			.default(false),
		privacyPolicyUpdated: boolean("privacy_policy_updated")
			.notNull()
			.default(false),
		disclosuresCounselApproved: boolean("disclosures_counsel_approved")
			.notNull()
			.default(false),
		ftcSafeguardsReviewed: boolean("ftc_safeguards_reviewed")
			.notNull()
			.default(false),
		sandboxE2eTested: boolean("sandbox_e2e_tested").notNull().default(false),
		notes: text("notes").notNull().default(""),
		approvedByUserId: uuid("approved_by_user_id")
			.notNull()
			.references(() => adminUsersTable.id, { onDelete: "restrict" }),
		approvedByEmail: text("approved_by_email").notNull(),
		approvedAt: timestamp("approved_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
		revokedAt: timestamp("revoked_at", { withTimezone: true }),
	},
);

export const financingHandoffsTable = pgTable("financing_handoffs", {
	id: uuid("id").defaultRandom().primaryKey(),
	handoffToken: text("handoff_token").notNull().unique(),
	providerId: uuid("provider_id")
		.notNull()
		.references(() => financingProvidersTable.id, { onDelete: "cascade" }),
	vehicleId: integer("vehicle_id").references(() => vehiclesTable.id, {
		onDelete: "set null",
	}),
	locationId: uuid("location_id").references(() => locationsTable.id, {
		onDelete: "set null",
	}),
	leadId: uuid("lead_id").references(() => leadsTable.id, {
		onDelete: "set null",
	}),
	status: text("status").notNull().default("started"),
	externalReferenceId: text("external_reference_id").notNull().default(""),
	estimatedDownPayment: integer("estimated_down_payment"),
	estimatedTermMonths: integer("estimated_term_months"),
	utm: jsonb("utm").$type<Record<string, string>>().notNull().default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Direct emails sent from Admin -> CRM to customers via Resend (Track 5 §4.5.0). */
export const leadEmailsTable = pgTable("lead_emails", {
	id: uuid("id").defaultRandom().primaryKey(),
	leadId: uuid("lead_id")
		.notNull()
		.references(() => leadsTable.id, { onDelete: "cascade" }),
	locationId: uuid("location_id").references(() => locationsTable.id, {
		onDelete: "set null",
	}),
	sentByUserId: uuid("sent_by_user_id").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	sentByEmail: text("sent_by_email").notNull().default(""),
	toEmail: text("to_email").notNull(),
	replyTo: text("reply_to").notNull().default(""),
	subject: text("subject").notNull(),
	bodyText: text("body_text").notNull(),
	bodyHtml: text("body_html").notNull(),
	resendMessageId: text("resend_message_id").notNull().default(""),
	status: text("status").notNull().default("sent"),
	error: text("error"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export interface MarketplaceFeedRulesJson {
	locationIds?: string[];
	includeStatuses?: string[];
	excludeCallForPrice?: boolean;
	minPhotos?: number;
	requireVin?: boolean;
	utmSource?: string;
	utmMedium?: string;
	utmCampaign?: string;
	dealerChannelId?: string;
}

export const marketplaceFeedsTable = pgTable("marketplace_feeds", {
	id: uuid("id").defaultRandom().primaryKey(),
	slug: text("slug").notNull().unique(),
	name: text("name").notNull(),
	channel: text("channel").notNull(),
	enabled: boolean("enabled").notNull().default(false),
	deliveryMode: text("delivery_mode").notNull().default("pull_url"),
	format: text("format").notNull().default("csv"),
	pullTokenHash: text("pull_token_hash").notNull().default(""),
	rules: jsonb("rules").$type<MarketplaceFeedRulesJson>().notNull().default({}),
	lastGeneratedAt: timestamp("last_generated_at", { withTimezone: true }),
	lastVehicleCount: integer("last_vehicle_count").notNull().default(0),
	lastWarningCount: integer("last_warning_count").notNull().default(0),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const vehicleFeedOverridesTable = pgTable(
	"vehicle_feed_overrides",
	{
		vehicleId: integer("vehicle_id")
			.notNull()
			.references(() => vehiclesTable.id, { onDelete: "cascade" }),
		feedId: uuid("feed_id")
			.notNull()
			.references(() => marketplaceFeedsTable.id, { onDelete: "cascade" }),
		excluded: boolean("excluded").notNull().default(false),
		customPrice: integer("custom_price"),
		customTitle: text("custom_title").notNull().default(""),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(t) => [primaryKey({ columns: [t.vehicleId, t.feedId] })],
);

export const feedRunLogsTable = pgTable("feed_run_logs", {
	id: uuid("id").defaultRandom().primaryKey(),
	feedId: uuid("feed_id")
		.notNull()
		.references(() => marketplaceFeedsTable.id, { onDelete: "cascade" }),
	trigger: text("trigger").notNull().default("pull"),
	status: text("status").notNull().default("success"),
	totalCandidates: integer("total_candidates").notNull().default(0),
	exportedCount: integer("exported_count").notNull().default(0),
	skippedCount: integer("skipped_count").notNull().default(0),
	validationIssues: jsonb("validation_issues")
		.$type<Record<string, unknown>[]>()
		.notNull()
		.default([]),
	durationMs: integer("duration_ms").notNull().default(0),
	errorMessage: text("error_message"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export interface DmsFieldOwnershipJson {
	pricing: "dms_wins" | "ims_wins";
	status: "dms_wins" | "ims_wins";
	merchandising: "dms_wins" | "ims_wins" | "fill_if_empty";
}

export const dmsConnectionsTable = pgTable("dms_connections", {
	id: uuid("id").defaultRandom().primaryKey(),
	name: text("name").notNull(),
	locationId: uuid("location_id").references(() => locationsTable.id, {
		onDelete: "set null",
	}),
	provider: text("provider").notNull().default("csv_upload"),
	enabled: boolean("enabled").notNull().default(false),
	syncIntervalMinutes: integer("sync_interval_minutes").notNull().default(30),
	fieldOwnership: jsonb("field_ownership")
		.$type<DmsFieldOwnershipJson>()
		.notNull()
		.default({
			pricing: "dms_wins",
			status: "dms_wins",
			merchandising: "ims_wins",
		}),
	staleUnitPolicy: text("stale_unit_policy").notNull().default("ignore"),
	autoPublishNew: boolean("auto_publish_new").notNull().default(false),
	columnMapping: jsonb("column_mapping")
		.$type<Record<string, string>>()
		.notNull()
		.default({}),
	config: jsonb("config")
		.$type<{ csvUrl?: string; notes?: string }>()
		.notNull()
		.default({}),
	encryptedCredentials: text("encrypted_credentials").notNull().default(""),
	webhookSecretHash: text("webhook_secret_hash").notNull().default(""),
	lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
	lastSyncStatus: text("last_sync_status").notNull().default(""),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const dmsEntityMappingsTable = pgTable("dms_entity_mappings", {
	id: uuid("id").defaultRandom().primaryKey(),
	connectionId: uuid("connection_id")
		.notNull()
		.references(() => dmsConnectionsTable.id, { onDelete: "cascade" }),
	vehicleId: integer("vehicle_id")
		.notNull()
		.references(() => vehiclesTable.id, { onDelete: "cascade" }),
	externalVehicleId: text("external_vehicle_id").notNull(),
	vin: text("vin").notNull().default(""),
	stock: text("stock").notNull().default(""),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	missedRuns: integer("missed_runs").notNull().default(0),
	lastPayloadHash: text("last_payload_hash").notNull().default(""),
});

export const dmsSyncRunsTable = pgTable("dms_sync_runs", {
	id: uuid("id").defaultRandom().primaryKey(),
	connectionId: uuid("connection_id").references(() => dmsConnectionsTable.id, {
		onDelete: "cascade",
	}),
	mode: text("mode").notNull().default("dry_run"),
	trigger: text("trigger").notNull().default("manual"),
	status: text("status").notNull().default("running"),
	createdCount: integer("created_count").notNull().default(0),
	updatedCount: integer("updated_count").notNull().default(0),
	unchangedCount: integer("unchanged_count").notNull().default(0),
	markedStaleCount: integer("marked_stale_count").notNull().default(0),
	conflictCount: integer("conflict_count").notNull().default(0),
	errorCount: integer("error_count").notNull().default(0),
	diffSummary: jsonb("diff_summary")
		.$type<Record<string, unknown>[]>()
		.notNull()
		.default([]),
	actorEmail: text("actor_email").notNull().default(""),
	startedAt: timestamp("started_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
});

/** Blog posts (public /blog, managed in Admin → Blog). Body is Markdown. */
export const blogPostsTable = pgTable("blog_posts", {
	id: uuid("id").defaultRandom().primaryKey(),
	slug: text("slug").notNull().unique(),
	title: text("title").notNull(),
	excerpt: text("excerpt").notNull().default(""),
	contentMd: text("content_md").notNull().default(""),
	coverImageUrl: text("cover_image_url").notNull().default(""),
	coverImageAlt: text("cover_image_alt").notNull().default(""),
	coverStoragePath: text("cover_storage_path").notNull().default(""),
	seoTitle: text("seo_title").notNull().default(""),
	seoDescription: text("seo_description").notNull().default(""),
	targetKeyword: text("target_keyword").notNull().default(""),
	category: text("category").notNull().default(""),
	tags: text("tags").array().notNull().default([]),
	authorName: text("author_name").notNull().default("Auto Royal Team"),
	/** draft | published (published + future publishedAt = scheduled) */
	status: text("status").notNull().default("draft"),
	publishedAt: timestamp("published_at", { withTimezone: true }),
	readingMinutes: integer("reading_minutes").notNull().default(1),
	createdBy: uuid("created_by").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

/** Images uploaded for blog posts; files live in the public blog-media bucket under blog/. */
export const blogMediaTable = pgTable("blog_media", {
	id: uuid("id").defaultRandom().primaryKey(),
	postId: uuid("post_id").references(() => blogPostsTable.id, {
		onDelete: "set null",
	}),
	storagePath: text("storage_path").notNull().unique(),
	publicUrl: text("public_url").notNull(),
	altText: text("alt_text").notNull().default(""),
	mimeType: text("mime_type").notNull().default(""),
	sizeBytes: integer("size_bytes").notNull().default(0),
	width: integer("width"),
	height: integer("height"),
	uploadedBy: uuid("uploaded_by").references(() => adminUsersTable.id, {
		onDelete: "set null",
	}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export type BlogPostRow = typeof blogPostsTable.$inferSelect;
export type BlogMediaRow = typeof blogMediaTable.$inferSelect;

/** Contacts who unsubscribed from marketing (applies to every lead with that address). */
export const marketingOptOutsTable = pgTable("marketing_opt_outs", {
	id: uuid("id").defaultRandom().primaryKey(),
	/** email | sms */
	channel: text("channel").notNull(),
	/** Lower-cased email or E.164-ish digits. */
	address: text("address").notNull(),
	source: text("source").notNull().default(""),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
	dataType: () => "bytea",
});

/** Automatic daily backups: gzip-compressed JSON (vehicles, leads, locations, settings). */
export const backupSnapshotsTable = pgTable("backup_snapshots", {
	id: uuid("id").defaultRandom().primaryKey(),
	trigger: text("trigger").notNull().default("cron"),
	filename: text("filename").notNull(),
	recordCounts: jsonb("record_counts")
		.$type<Record<string, number>>()
		.notNull()
		.default({}),
	sizeBytes: integer("size_bytes").notNull().default(0),
	payloadGzip: bytea("payload_gzip").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});
