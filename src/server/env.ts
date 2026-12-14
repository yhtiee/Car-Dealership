import dotenv from "dotenv";
import { z } from "zod";

const serverEnvSchema = z.object({
	DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
	AUTH_SECRET: z.string().min(1, "AUTH_SECRET is required"),
	SUPABASE_URL: z.string().url("SUPABASE_URL must be a valid URL"),
	SUPABASE_PUBLISHABLE_KEY: z
		.string()
		.min(1, "SUPABASE_PUBLISHABLE_KEY is required"),
	SUPABASE_BUCKET: z.string().min(1, "SUPABASE_BUCKET is required"),
	RESEND_API_KEY: z.string().min(1, "RESEND_API_KEY is required"),
	RESEND_FROM: z
		.string()
		.optional()
		.default("Auto Royal <support@autoroyal.com>"),
	/** Comma-separated addresses for new-lead alerts. Defaults to the admin owner's email. */
	LEAD_NOTIFY_EMAILS: z.string().optional().default(""),
	/** Private bucket for customer photos from sell / trade-in forms. */
	LEAD_PHOTOS_BUCKET: z.string().optional().default("lead-photos"),
	/** Public bucket for blog images (covers and in-article photos). */
	BLOG_MEDIA_BUCKET: z.string().optional().default("blog-media"),
	/** CRM hand-off (PRD LD-07). Each is off while empty. */
	LEAD_WEBHOOK_URL: z.string().optional().default(""),
	/** Signs webhook bodies: X-AutoRoyal-Signature: sha256=<hex hmac>. */
	LEAD_WEBHOOK_SECRET: z.string().optional().default(""),
	/** Comma-separated CRM lead inboxes that read ADF/XML (VinSolutions, DealerSocket, Elead…). */
	LEAD_ADF_EMAILS: z.string().optional().default(""),
	/** Cloudflare Turnstile secret key (PRD §12.3). When empty, Turnstile check is bypassed (dev/offline). */
	TURNSTILE_SECRET_KEY: z.string().optional().default(""),
	/** Optional 32-byte base64 key for encrypting DB-stored integration credentials (falls back to HKDF from AUTH_SECRET). */
	INTEGRATIONS_ENCRYPTION_KEY: z.string().optional().default(""),
	/** Shared secret checked on /api/cron/* routes (Authorization: Bearer <CRON_SECRET>). */
	CRON_SECRET: z.string().optional().default(""),
	/** Stripe API keys for online vehicle reservation deposits (PRD FX-07). */
	STRIPE_SECRET_KEY: z.string().optional().default(""),
	STRIPE_WEBHOOK_SECRET: z.string().optional().default(""),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let envFileLoaded = false;
let cachedEnv: ServerEnv | null = null;

function ensureEnvLoaded(): void {
	if (envFileLoaded) return;
	envFileLoaded = true;
	if (!process.env.DATABASE_URL) {
		dotenv.config({ path: ".env.local", quiet: true });
		dotenv.config({ path: ".env", quiet: true });
	}
}

export function getServerEnv(): ServerEnv {
	ensureEnvLoaded();
	if (cachedEnv) return cachedEnv;
	const parsed = serverEnvSchema.safeParse({
		DATABASE_URL: process.env.DATABASE_URL,
		AUTH_SECRET: process.env.AUTH_SECRET,
		SUPABASE_URL: process.env.SUPABASE_URL,
		SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
		SUPABASE_BUCKET: process.env.SUPABASE_BUCKET,
		RESEND_API_KEY: process.env.RESEND_API_KEY,
		RESEND_FROM: process.env.RESEND_FROM || undefined,
		LEAD_NOTIFY_EMAILS: process.env.LEAD_NOTIFY_EMAILS || undefined,
		LEAD_PHOTOS_BUCKET: process.env.LEAD_PHOTOS_BUCKET || undefined,
		BLOG_MEDIA_BUCKET: process.env.BLOG_MEDIA_BUCKET || undefined,
		LEAD_WEBHOOK_URL: process.env.LEAD_WEBHOOK_URL || undefined,
		LEAD_WEBHOOK_SECRET: process.env.LEAD_WEBHOOK_SECRET || undefined,
		LEAD_ADF_EMAILS: process.env.LEAD_ADF_EMAILS || undefined,
		TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY || undefined,
		INTEGRATIONS_ENCRYPTION_KEY:
			process.env.INTEGRATIONS_ENCRYPTION_KEY || undefined,
		CRON_SECRET: process.env.CRON_SECRET || undefined,
		STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || undefined,
		STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || undefined,
	});
	if (!parsed.success) {
		const issues = parsed.error.issues
			.map((i) => `${i.path.join(".")}: ${i.message}`)
			.join("; ");
		throw new Error(`Invalid server environment configuration: ${issues}`);
	}
	cachedEnv = parsed.data;
	return cachedEnv;
}

export function hasDatabaseUrl(): boolean {
	ensureEnvLoaded();
	return Boolean(process.env.DATABASE_URL?.trim());
}
