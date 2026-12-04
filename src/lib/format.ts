const usd0 = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 0,
});
const usd2 = new Intl.NumberFormat("en-US", {
	style: "currency",
	currency: "USD",
	minimumFractionDigits: 2,
	maximumFractionDigits: 2,
});
const int = new Intl.NumberFormat("en-US");

/** $45,000 */
export const money = (n: number) => usd0.format(Math.round(n));
/** $692.18 */
export const money2 = (n: number) => usd2.format(n);
/** 12,900 mi */
export const miles = (n: number) => `${int.format(n)} mi`;

export const slugify = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

/** Keep digits only: "48,000 mi" → "48000". */
export const digitsOnly = (s: string) => s.replace(/\D/g, "");

/** Format as the user types: "48000" → "48,000" (empty stays empty). Caps at 9 digits. */
export const groupThousands = (s: string) => {
	const d = digitsOnly(s)
		.replace(/^0+(?=\d)/, "")
		.slice(0, 9);
	return d ? int.format(Number(d)) : "";
};
