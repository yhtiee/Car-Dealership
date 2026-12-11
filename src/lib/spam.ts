/** Shared spam-protection types, labels, and settings defaults (safe for client & server). */

export const SPAM_REASONS = [
	"honeypot_filled",
	"turnstile_failed",
	"submitted_too_fast",
	"bot_user_agent",
	"disposable_email",
	"excessive_links",
	"contains_link",
	"spam_keywords",
	"suspicious_text",
	"duplicate_submission",
	"marked_by_admin",
] as const;

export type SpamReason = (typeof SPAM_REASONS)[number];

export const SPAM_REASON_LABELS: Record<SpamReason, string> = {
	honeypot_filled: "Hidden honeypot filled",
	turnstile_failed: "Failed bot check",
	submitted_too_fast: "Submitted too fast",
	bot_user_agent: "Automated browser / bot",
	disposable_email: "Disposable email",
	excessive_links: "Multiple links in message",
	contains_link: "Contains link",
	spam_keywords: "Spam keywords",
	suspicious_text: "Suspicious text",
	duplicate_submission: "Duplicate submission",
	marked_by_admin: "Marked by admin",
};

export function spamReasonLabel(reason: string): string {
	return (SPAM_REASONS as readonly string[]).includes(reason)
		? SPAM_REASON_LABELS[reason as SpamReason]
		: reason.replace(/_/g, " ");
}

export const SPAM_RETENTION_OPTIONS = [14, 30, 60, 90] as const;
export type SpamRetentionDays = (typeof SPAM_RETENTION_OPTIONS)[number];

export interface DealerSpamSettings {
	enabled: boolean;
	flagDisposableEmails: boolean;
	retentionDays: number;
	turnstileConfigured: boolean;
	updatedAt?: string;
}

export const DEFAULT_SPAM_SETTINGS: DealerSpamSettings = {
	enabled: true,
	flagDisposableEmails: true,
	retentionDays: 30,
	turnstileConfigured: false,
};
