import { disclosures } from "#/lib/site";

/**
 * Payment estimates (PRD FIN-02). Standard amortisation:
 *   M = P · r / (1 − (1 + r)^−n),  r = APR / 12
 * Estimates are illustrations, never offers of credit (PRD §12.5 DS-02).
 */
export function monthlyPayment(
	principal: number,
	aprPercent: number,
	months: number,
): number {
	if (principal <= 0 || months <= 0) return 0;
	const r = aprPercent / 100 / 12;
	if (r === 0) return principal / months;
	return (principal * r) / (1 - (1 + r) ** -months);
}

export interface PaymentBreakdown {
	principal: number;
	monthly: number;
	total: number;
	interest: number;
}

export function paymentBreakdown(
	price: number,
	down: number,
	aprPercent: number,
	months: number,
): PaymentBreakdown {
	const principal = Math.max(0, price - Math.min(down, price));
	const monthly = monthlyPayment(principal, aprPercent, months);
	const total = monthly * months;
	return { principal, monthly, total, interest: total - principal };
}

/** Defaults used for the "Est. $X/mo*" hints on cards (must match the footnote copy). */
export const ESTIMATE_DEFAULTS = {
	downPct: 0.1,
	apr: 7.49,
	months: 72,
} as const;

export function estimateMonthly(price: number): number {
	const { downPct, apr, months } = ESTIMATE_DEFAULTS;
	return monthlyPayment(price * (1 - downPct), apr, months);
}

/**
 * Calculation assumptions behind every advertised "Est. $X/mo*" (TILA / Reg Z trigger terms:
 * down payment, number and period of payments, APR). Built from ESTIMATE_DEFAULTS so the
 * copy can never drift from the maths.
 */
export const ESTIMATE_ASSUMPTIONS = `*Estimated monthly payment assumes ${Math.round(ESTIMATE_DEFAULTS.downPct * 100)}% down payment and ${ESTIMATE_DEFAULTS.months} monthly payments at ${ESTIMATE_DEFAULTS.apr.toFixed(2)}% APR on the advertised price. Excludes sales tax, title, registration, licensing and documentary service fees. Subject to credit approval.`;

export const ESTIMATE_FOOTNOTE = `${ESTIMATE_ASSUMPTIONS} ${disclosures.paymentEstimate}`;

/** Loan-term slider (months) shared by the payment calculator and budget finder. */
export const TERM_RANGE = { min: 12, max: 84, step: 6 } as const;

/** APR slider (%) shared by the payment calculator and budget finder. */
export const APR_RANGE = { min: 0, max: 29.99, step: 0.01 } as const;

/** Inverse of monthlyPayment: how much can be borrowed for a given monthly payment. */
export function principalForPayment(
	monthly: number,
	aprPercent: number,
	months: number,
): number {
	if (monthly <= 0 || months <= 0) return 0;
	const r = aprPercent / 100 / 12;
	if (r === 0) return monthly * months;
	return (monthly * (1 - (1 + r) ** -months)) / r;
}

/**
 * Example APRs per self-reported credit band, used only to illustrate the budget finder.
 * Not offers or rate quotes; copy beside them must say so (PRD §12.5 DS-02). Counsel to review.
 */
export const CREDIT_BANDS = [
	{ id: "excellent", label: "Excellent", hint: "720+", apr: 6.49 },
	{ id: "good", label: "Good", hint: "660–719", apr: 8.49 },
	{ id: "fair", label: "Fair", hint: "600–659", apr: 12.99 },
	{ id: "rebuilding", label: "Rebuilding", hint: "Under 600", apr: 17.99 },
] as const;
export type CreditBand = (typeof CREDIT_BANDS)[number]["id"];
