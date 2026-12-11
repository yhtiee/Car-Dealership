/**
 * Multi-lender Financing Hub types, adapter catalog, eligibility evaluator and
 * PRD FS-04 compliance checklist (FX-08, FIN-05..07, FS-01..05).
 */

export const FINANCING_ADAPTER_TYPES = [
	"hosted_redirect",
	"embedded_iframe",
	"soft_pull_widget",
	"routeone",
	"dealertrack",
	"700credit",
	"cudl",
	"capital_one",
	"custom",
] as const;
export type FinancingAdapterType = (typeof FINANCING_ADAPTER_TYPES)[number];

export const FINANCING_CATEGORIES = [
	"full_application",
	"soft_pull_prequal",
	"credit_union",
	"specialty_classic",
] as const;
export type FinancingCategory = (typeof FINANCING_CATEGORIES)[number];

export const ADAPTER_LABELS: Record<FinancingAdapterType, string> = {
	hosted_redirect: "Hosted Redirect (Generic)",
	embedded_iframe: "Embedded Iframe (Generic)",
	soft_pull_widget: "Soft-Pull Pre-Qual Widget",
	routeone: "RouteOne",
	dealertrack: "Dealertrack",
	"700credit": "700Credit",
	cudl: "CUDL (Credit Union Direct Lending)",
	capital_one: "Capital One Auto Navigator",
	custom: "Custom Lender Portal",
};

export const FINANCING_CATEGORY_LABELS: Record<FinancingCategory, string> = {
	full_application: "Online Credit Application",
	soft_pull_prequal: "Soft-Pull Pre-Qualification",
	credit_union: "Credit Union Partner",
	specialty_classic: "Classic / Specialty Financing",
};

/** PRD FS-04: all 6 items must be attested before any provider can go live. */
export const FS_04_CHECKLIST = [
	{
		key: "contractSigned",
		label: "Signed provider agreement in place",
		detail:
			"Dealership contract and onboarding with this lender/platform is executed.",
	},
	{
		key: "securityPostureConfirmed",
		label: "Provider security posture confirmed (SOC 2 / PCI)",
		detail:
			"Sensitive financial data is handled solely by the provider's secure portal.",
	},
	{
		key: "privacyPolicyUpdated",
		label: "Privacy policy updated for data sharing",
		detail:
			"Published Privacy Policy discloses sharing with this financing provider.",
	},
	{
		key: "disclosuresCounselApproved",
		label: "Credit & TILA/Reg Z disclosures counsel-approved",
		detail:
			"Required Washington & federal financing disclosures are reviewed and live.",
	},
	{
		key: "ftcSafeguardsReviewed",
		label: "FTC Safeguards Rule (GLBA) programme reviewed",
		detail:
			"Dealership information security programme covers financing referrals.",
	},
	{
		key: "sandboxE2eTested",
		label: "End-to-end sandbox test completed",
		detail:
			"Launch URL, vehicle prefill, and disclosure display verified in test mode.",
	},
] as const;

export type ComplianceCheckKey = (typeof FS_04_CHECKLIST)[number]["key"];

export interface FinancingEligibilityRules {
	locationIds?: string[];
	minPrice?: number | null;
	maxPrice?: number | null;
	minYear?: number | null;
	maxMileage?: number | null;
	allowedCategories?: string[];
	excludedTitleStatuses?: string[];
}

export interface PublicFinancingProvider {
	id: string;
	slug: string;
	displayName: string;
	adapterType: FinancingAdapterType;
	category: FinancingCategory;
	headline: string;
	description: string;
	ctaLabel: string;
	disclosureText: string;
	mode: "redirect" | "iframe";
}

export function isProviderEligibleForContext(
	rules: FinancingEligibilityRules | null | undefined,
	ctx?: {
		locationId?: string | null;
		price?: number;
		year?: number;
		mileage?: number;
		category?: string;
		titleStatus?: string;
	},
): boolean {
	if (!rules || !ctx) return true;
	if (
		rules.locationIds &&
		rules.locationIds.length > 0 &&
		ctx.locationId &&
		!rules.locationIds.includes(ctx.locationId)
	) {
		return false;
	}
	if (
		rules.minPrice != null &&
		ctx.price != null &&
		ctx.price < rules.minPrice
	) {
		return false;
	}
	if (
		rules.maxPrice != null &&
		ctx.price != null &&
		ctx.price > rules.maxPrice
	) {
		return false;
	}
	if (rules.minYear != null && ctx.year != null && ctx.year < rules.minYear) {
		return false;
	}
	if (
		rules.maxMileage != null &&
		ctx.mileage != null &&
		ctx.mileage > rules.maxMileage
	) {
		return false;
	}
	if (
		rules.allowedCategories &&
		rules.allowedCategories.length > 0 &&
		ctx.category &&
		!rules.allowedCategories.includes(ctx.category)
	) {
		return false;
	}
	if (
		rules.excludedTitleStatuses &&
		rules.excludedTitleStatuses.length > 0 &&
		ctx.titleStatus &&
		rules.excludedTitleStatuses.includes(ctx.titleStatus)
	) {
		return false;
	}
	return true;
}

/** Build a prefilled external launch URL using non-sensitive vehicle & handoff metadata only. */
export function buildFinancingLaunchUrl(
	baseUrl: string,
	params: {
		dealerCode?: string;
		handoffToken: string;
		stock?: string;
		vin?: string;
		year?: number;
		make?: string;
		model?: string;
		price?: number;
		downPayment?: number;
		termMonths?: number;
		paramMap?: Record<string, string>;
	},
): string {
	const url = new URL(baseUrl);
	const map = params.paramMap ?? {};
	const setIf = (key: string, val: string | number | undefined) => {
		if (val === undefined || val === "") return;
		url.searchParams.set(map[key] || key, String(val));
	};
	setIf("dealer_id", params.dealerCode);
	setIf("ref", params.handoffToken);
	setIf("stock", params.stock);
	setIf("vin", params.vin);
	setIf("year", params.year);
	setIf("make", params.make);
	setIf("model", params.model);
	setIf("price", params.price);
	setIf("down_payment", params.downPayment);
	setIf("term", params.termMonths);
	return url.toString();
}
