import type { LeadDetailRow, LeadDetailSection } from "#/types/lead";

const usd = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 0,
});
const int = new Intl.NumberFormat("en-US");

const CONDITION_LABELS: Record<string, string> = {
	excellent: "Excellent: looks and drives like new",
	good: "Good: normal wear, no problems",
	fair: "Fair: needs some work",
	rough: "Rough: needs a lot of work",
};
const CREDIT_LABELS: Record<string, string> = {
	not_sure: "Not sure",
	excellent: "Excellent",
	good: "Good",
	fair: "Fair",
	rebuilding: "Rebuilding",
};
const TITLE_LABELS: Record<string, string> = {
	clean: "Clean",
	rebuilt: "Rebuilt",
	salvage: "Salvage",
	other: "Other / branded",
	not_sure: "Not sure",
};
const TITLE_HOLDER_LABELS: Record<string, string> = {
	me: "Customer holds the title",
	lender: "Lender holds the title",
	other: "Someone else holds the title",
};
const FIELD_LABELS: Record<string, string> = {
	titleStatus: "Title status",
	titleHolder: "Title held by",
	hasLoan: "Outstanding loan",
	payoffAmount: "Approx. loan payoff",
	lenderName: "Lender",
	vin: "VIN",
	year: "Year",
	make: "Make",
	model: "Model",
	mileage: "Mileage",
	condition: "Condition",
	askingPrice: "Asking price",
	yearMin: "Year from",
	bodyStyle: "Body style",
	maxBudget: "Budget up to",
	maxMileage: "Mileage up to",
	timeframe: "Timeframe",
	preferredDate: "Preferred date",
	preferredTime: "Preferred time",
	offerAmount: "Offer",
	creditRange: "Credit",
	downPayment: "Down payment",
	monthlyBudget: "Monthly budget",
	hasTrade: "Has a trade-in",
	needsFinance: "Needs financing",
	subject: "Subject",
};

/** "monthlyBudget" → "Monthly budget" for keys we haven't named. */
const humanise = (k: string) =>
	FIELD_LABELS[k] ??
	k
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.replace(/_/g, " ")
		.replace(/^\w/, (c) => c.toUpperCase());

function plain(key: string, value: unknown): string {
	if (value === null || value === undefined || value === "") return "";
	if (typeof value === "boolean") return value ? "Yes" : "No";
	if (Array.isArray(value)) return value.map((v) => plain(key, v)).join(", ");
	if (typeof value === "object") return "";
	if (/price|amount|budget/i.test(key) && /^\d+$/.test(String(value)))
		return key === "monthlyBudget"
			? `${usd.format(Number(value))}/mo`
			: usd.format(Number(value));
	if (/mileage/i.test(key) && /^\d+$/.test(String(value)))
		return `${int.format(Number(value))} mi`;
	if (key === "condition")
		return CONDITION_LABELS[String(value)] ?? String(value);
	if (key === "creditRange")
		return CREDIT_LABELS[String(value)] ?? String(value);
	if (key === "titleStatus")
		return TITLE_LABELS[String(value)] ?? String(value);
	if (key === "titleHolder")
		return TITLE_HOLDER_LABELS[String(value)] ?? String(value);
	return String(value);
}

function rowsOf(
	obj: Record<string, unknown>,
	order: string[],
	skip: string[] = [],
): LeadDetailRow[] {
	const keys = [
		...order.filter((k) => k in obj),
		...Object.keys(obj).filter((k) => !order.includes(k)),
	];
	return keys
		.filter((k) => !skip.includes(k))
		.map((k) => ({ label: humanise(k), value: plain(k, obj[k]) }))
		.filter((r) => r.value);
}

/** Turn the stored JSON answers into labelled sections for the admin panel. */
export function detailSections(
	details: Record<string, unknown>,
): LeadDetailSection[] {
	const {
		customerVehicle,
		wantedVehicle,
		attribution: _attribution,
		...rest
	} = details as {
		customerVehicle?: Record<string, unknown>;
		wantedVehicle?: Record<string, unknown>;
		attribution?: unknown;
	} & Record<string, unknown>;
	const sections: LeadDetailSection[] = [];

	if (customerVehicle && typeof customerVehicle === "object") {
		const c = customerVehicle;
		const title = [c.year, c.make, c.model].filter(Boolean).join(" ");
		const flags = Array.isArray(c.flags) ? c.flags.map(String) : [];
		sections.push({
			title: "Customer's car",
			headline: title || undefined,
			rows: rowsOf(
				c,
				[
					"mileage",
					"condition",
					"vin",
					"titleStatus",
					"titleHolder",
					"hasLoan",
					"payoffAmount",
					"lenderName",
					"askingPrice",
				],
				["year", "make", "model", "flags", "photoCount", "photos"],
			),
			tags: flags,
			tagsLabel: "Customer says",
		});
	}
	if (wantedVehicle && typeof wantedVehicle === "object") {
		const w = wantedVehicle;
		sections.push({
			title: "Car they want",
			headline: [w.make, w.model].filter(Boolean).join(" ") || undefined,
			rows: rowsOf(
				w,
				["yearMin", "bodyStyle", "maxBudget", "maxMileage", "timeframe"],
				["make", "model"],
			),
			tags: [],
		});
	}

	const groups: [string, string[]][] = [
		["Appointment", ["preferredDate", "preferredTime"]],
		[
			"Finance",
			[
				"creditRange",
				"downPayment",
				"monthlyBudget",
				"needsFinance",
				"hasTrade",
			],
		],
		["Offer", ["offerAmount"]],
	];
	const used = new Set<string>();
	for (const [title, keys] of groups) {
		const picked = Object.fromEntries(
			keys.filter((k) => k in rest).map((k) => [k, rest[k]]),
		);
		for (const k of keys) used.add(k);
		const rows = rowsOf(picked, keys);
		if (rows.length) sections.push({ title, rows, tags: [] });
	}
	const other = Object.fromEntries(
		Object.entries(rest).filter(
			([k, v]) => !used.has(k) && (typeof v !== "object" || Array.isArray(v)),
		),
	);
	const otherRows = rowsOf(other, []);
	if (otherRows.length)
		sections.push({ title: "Other answers", rows: otherRows, tags: [] });

	return sections.filter((s) => s.headline || s.rows.length || s.tags.length);
}
