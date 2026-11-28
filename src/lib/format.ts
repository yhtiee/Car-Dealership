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
