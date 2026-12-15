import { z } from "zod";

/**
 * Lead capture (PRD §9). One schema for every enquiry type, validated on the client
 * (for instant feedback) and again on the server (source of truth).
 * FS-01: ordinary website forms must never collect SSNs or bank details.
 */
export const LEAD_TYPES = [
	"availability",
	"test_drive",
	"offer",
	"finance",
	"contact",
	"sell",
	"trade",
	"quote",
] as const;
export type LeadType = (typeof LEAD_TYPES)[number];

export const LEAD_LABELS: Record<LeadType, string> = {
	availability: "Check availability",
	test_drive: "Schedule a test drive",
	offer: "Make an offer",
	finance: "Financing inquiry",
	contact: "Send a message",
	sell: "Sell your car",
	trade: "Trade in",
	quote: "Free car quote",
};

/** Customer photo storage paths: leads/<draft uuid>/<random>.jpg|png|webp. */
export const LEAD_PHOTO_PATH =
	/^leads\/[0-9a-f-]{36}\/[0-9a-z-]{8,40}\.(jpg|png|webp)$/;
export const MAX_LEAD_PHOTOS = 15;

/**
 * FS-01 guard: free-text fields must not carry SSNs, bank account / routing numbers or card
 * numbers. Checked on the client for instant feedback and again on the server.
 */
const SSN = /\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/;
const BANK_WORDS =
	/\b(?:routing|aba|account|acct|iban|swift|card)\b(?:\s*(?:number|no\.?|num|#))?\D{0,12}\d{4,}/i;
/** Card-style groups (4-4-4-…) or 12–19 digits in a row look like card / account numbers. */
const LONG_NUMBER = /\b(?:\d{4}[ -]?){3}\d{1,7}\b|\b\d{12,19}\b/;

export function containsSensitiveFinancialInfo(v: string): boolean {
	return SSN.test(v) || BANK_WORDS.test(v) || LONG_NUMBER.test(v);
}

const noSensitive = (v: string) => !containsSensitiveFinancialInfo(v);
export const SENSITIVE_MSG =
	"Please remove anything that looks like a Social Security, bank account, routing or card number. We never collect those on this website.";
const safeText = (max: number) =>
	z.string().trim().max(max).refine(noSensitive, SENSITIVE_MSG);

/**
 * Exact checkbox wording (stored with each lead as proof of consent). Marketing consents are
 * optional, unchecked by default and never a condition of purchase.
 */
export const CONSENT_TEXT = {
	contact:
		"I agree to be contacted by phone, text or email about this inquiry.",
	sms: "Text me about this inquiry. Msg & data rates may apply. Reply STOP to opt out.",
	marketingEmail:
		"Optional: email me offers, new inventory and updates. Not required to buy a vehicle. Unsubscribe anytime.",
	marketingSms:
		"Optional: send me marketing text messages about offers and new inventory. Not required to buy a vehicle. Msg frequency varies; msg & data rates may apply. Reply STOP to opt out.",
} as const;

export const TITLE_STATUS_OPTIONS = [
	"clean",
	"rebuilt",
	"salvage",
	"other",
	"not_sure",
] as const;
export const TITLE_HOLDER_OPTIONS = ["me", "lender", "other"] as const;

export const leadSchema = z.object({
	type: z.enum(LEAD_TYPES),
	name: z.string().trim().min(2, "Please enter your name.").max(80),
	phone: z
		.string()
		.trim()
		.refine(
			(v) => v.replace(/\D/g, "").length >= 10,
			"Enter a 10-digit phone number.",
		),
	email: z.string().trim().email("Enter a valid email."),
	contactPreference: z.enum(["call", "text", "email"]).default("call"),
	message: z
		.string()
		.trim()
		.max(1000)
		.refine(noSensitive, SENSITIVE_MSG)
		.default(""),
	consent: z.literal(true, { error: "Please confirm so we can reply." }),
	smsConsent: z.boolean().default(false),
	marketingEmailConsent: z.boolean().default(false),
	marketingSmsConsent: z.boolean().default(false),
	/** Vehicle context is attached automatically on vehicle pages (PRD LD-01). */
	stock: z.string().max(20).optional(),
	/** Type-specific extras. */
	preferredDate: z.string().max(10).optional(),
	preferredTime: z.string().max(40).optional(),
	offerAmount: z.coerce.number().int().positive().max(5_000_000).optional(),
	creditRange: z
		.enum(["not_sure", "excellent", "good", "fair", "rebuilding"])
		.optional(),
	downPayment: safeText(40).optional(),
	subject: safeText(60).optional(),
	/** Finance / offer context (helps the dealership prepare; never sensitive). */
	monthlyBudget: z.coerce.number().int().positive().max(100_000).optional(),
	hasTrade: z.boolean().optional(),
	needsFinance: z.boolean().optional(),
	/** The customer's own car (sell / trade-in, PRD ST-01..10). Photos go to private storage in Phase 1. */
	customerVehicle: z
		.object({
			vin: z.string().max(17).optional(),
			year: z.coerce.number().int().min(1900).max(2100),
			make: z.string().trim().min(1).max(40),
			model: z.string().trim().min(1).max(60),
			mileage: z.coerce.number().int().min(0).max(1_000_000),
			condition: z.enum(["excellent", "good", "fair", "rough"]),
			flags: z.array(z.string().max(40)).max(10).default([]),
			askingPrice: z.coerce.number().int().positive().max(5_000_000).optional(),
			/** Title and loan details (no account numbers: FS-01). */
			titleStatus: z.enum(TITLE_STATUS_OPTIONS).optional(),
			titleHolder: z.enum(TITLE_HOLDER_OPTIONS).optional(),
			hasLoan: z.boolean().optional(),
			payoffAmount: z.coerce.number().int().min(0).max(5_000_000).optional(),
			lenderName: safeText(80).optional(),
			photoCount: z.number().int().min(0).max(MAX_LEAD_PHOTOS).default(0),
			/** Uploaded photos (private storage paths from createLeadPhotoUploadFn). */
			photos: z
				.array(z.string().regex(LEAD_PHOTO_PATH))
				.max(MAX_LEAD_PHOTOS)
				.default([]),
		})
		.optional(),
	/** "Get a free car quote": the car the customer is looking for. */
	wantedVehicle: z
		.object({
			make: safeText(40).default(""),
			model: safeText(60).default(""),
			yearMin: z.coerce.number().int().min(1900).max(2100).optional(),
			bodyStyle: z.string().max(40).optional(),
			maxBudget: z.string().max(40).optional(),
			maxMileage: z.string().max(40).optional(),
			timeframe: z.string().max(40).optional(),
		})
		.optional(),
	/** Marketing attribution (PRD LD-02), filled in automatically by the browser. */
	attribution: z
		.object({
			pageUrl: z.string().max(500).default(""),
			landingUrl: z.string().max(500).default(""),
			referrer: z.string().max(500).default(""),
			utm: z.record(z.string().max(40), z.string().max(120)).default({}),
		})
		.optional(),
	/** Honeypot (PRD §12.3). Real people never fill this; accepted here so the server can silently quarantine bots. */
	website: z.string().max(200).optional(),
	/** Cloudflare Turnstile single-use token (PRD §12.3). */
	turnstileToken: z.string().max(2048).optional(),
	/** Client mount timestamp (epoch ms) used to detect sub-human instant submissions. */
	formStartedAt: z.number().int().positive().optional(),
});

export type LeadInput = z.input<typeof leadSchema>;
export type Lead = z.output<typeof leadSchema>;
