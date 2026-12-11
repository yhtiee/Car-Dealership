import { isDisposableEmail } from "#/lib/disposable-emails";
import type { SpamReason } from "#/lib/spam";
import { isLikelyBot } from "#/server/request-meta";

/**
 * Submissions scoring at or above this threshold are held in the CRM Spam folder
 * instead of alerting the dealership or emailing the sender (PRD §12.3).
 */
export const SPAM_QUARANTINE_THRESHOLD = 60;

/** Minimum plausible time (ms) for a human to fill out and submit a lead form. */
export const MIN_HUMAN_SUBMIT_MS = 2_500;

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;

const SPAM_PHRASE_PATTERNS: RegExp[] = [
	/\b(?:buy|cheap|affordable)\s+(?:backlinks|followers|traffic|seo)\b/i,
	/\b(?:seo|link\s*building|guest\s*post|web\s*design)\s+(?:services?|agency|packages?|offer)\b/i,
	/\b(?:first\s+page\s+of\s+google|rank\s+(?:your|the)\s+(?:site|website)|domain\s+authority)\b/i,
	/\b(?:crypto(?:currency)?|bitcoin|forex|binary\s+options?)\s+(?:investment|trading|profit|signal)\b/i,
	/\b(?:casino|online\s+gambling|slot\s+machine|viagra|cialis)\b/i,
	/\b(?:whatsapp\s+me\s+at|contact\s+me\s+on\s+(?:whatsapp|telegram)|t\.me\/|telegram\s*@)\b/i,
	/\b(?:dear\s+(?:webmaster|site\s+owner)|unsubscribe\s+from\s+this\s+list)\b/i,
];

export interface SpamEvaluationInput {
	name: string;
	email: string;
	message: string;
	website?: string;
	userAgent: string;
	turnstileFailed?: boolean;
	formStartedAt?: number;
	nowMs?: number;
	flagDisposableEmails?: boolean;
	isDuplicate?: boolean;
}

export interface SpamEvaluationResult {
	isSpam: boolean;
	score: number;
	reasons: SpamReason[];
}

function looksSuspiciousText(name: string, message: string): boolean {
	const combined = `${name} ${message}`.trim();
	if (!combined) return false;
	// Long repeated character run (e.g. "aaaaaaaaaa" or "!!!!!!!!!!")
	if (/(.)\1{9,}/.test(combined)) return true;
	// Excessive uppercase shouting in a substantial message
	const letters = message.replace(/[^A-Za-z]/g, "");
	if (letters.length >= 40) {
		const upper = letters.replace(/[^A-Z]/g, "").length;
		if (upper / letters.length >= 0.85) return true;
	}
	return false;
}

/**
 * Pure, deterministic spam scorer for website lead submissions.
 * Combines honeypot, Turnstile result, form timing, User-Agent, disposable email,
 * link density, spam keywords, and duplicate detection.
 */
export function evaluateLeadSpam(
	input: SpamEvaluationInput,
): SpamEvaluationResult {
	const reasons: SpamReason[] = [];
	let score = 0;

	const add = (reason: SpamReason, points: number) => {
		if (reasons.includes(reason)) return;
		reasons.push(reason);
		score += points;
	};

	if (input.website && input.website.trim().length > 0) {
		add("honeypot_filled", 100);
	}

	if (input.turnstileFailed) {
		add("turnstile_failed", 80);
	}

	if (typeof input.formStartedAt === "number" && input.formStartedAt > 0) {
		const now = input.nowMs ?? Date.now();
		const elapsed = now - input.formStartedAt;
		if (elapsed >= 0 && elapsed < MIN_HUMAN_SUBMIT_MS) {
			add("submitted_too_fast", 45);
		}
	}

	if (isLikelyBot(input.userAgent)) {
		add("bot_user_agent", 50);
	}

	if ((input.flagDisposableEmails ?? true) && isDisposableEmail(input.email)) {
		add("disposable_email", 40);
	}

	const urlMatches = input.message.match(URL_PATTERN) ?? [];
	if (urlMatches.length >= 2) {
		add("excessive_links", 45);
	} else if (urlMatches.length === 1) {
		add("contains_link", 20);
	}

	const haystack = `${input.name}\n${input.message}`;
	if (SPAM_PHRASE_PATTERNS.some((re) => re.test(haystack))) {
		add("spam_keywords", 45);
	}

	if (looksSuspiciousText(input.name, input.message)) {
		add("suspicious_text", 20);
	}

	if (input.isDuplicate) {
		add("duplicate_submission", 50);
	}

	return {
		isSpam: score >= SPAM_QUARANTINE_THRESHOLD,
		score,
		reasons,
	};
}
