import { cn } from "cn";
import { ESTIMATE_ASSUMPTIONS } from "#/lib/finance";
import { type DisclosureKind, disclosures } from "#/lib/site";

/** One of the dealership's approved disclosures, word for word (see `disclosures` in lib/site.ts). */
export function Disclosure({
	kind,
	label,
	className,
}: {
	kind: DisclosureKind;
	/** Optional bold lead-in, e.g. "Pricing:" */
	label?: string;
	className?: string;
}) {
	return (
		<p
			className={cn(
				"text-[13px] leading-relaxed text-muted-foreground",
				className,
			)}
		>
			{label && <b className="font-semibold text-foreground">{label} </b>}
			{disclosures[kind]}
		</p>
	);
}

/**
 * Footnote for any page that advertises an estimated monthly payment: the calculation
 * assumptions plus the approved payment-estimate disclosure.
 */
export function PaymentAssumptions({ className }: { className?: string }) {
	return (
		<p
			className={cn(
				"text-[13px] leading-relaxed text-muted-foreground",
				className,
			)}
		>
			{ESTIMATE_ASSUMPTIONS} {disclosures.paymentEstimate}
		</p>
	);
}

/** Pricing + payment-estimate footnotes for inventory listings. */
export function ListingDisclosures({ className }: { className?: string }) {
	return (
		<div className={cn("grid max-w-[110ch] gap-2", className)}>
			<Disclosure kind="pricing" />
			<PaymentAssumptions />
		</div>
	);
}
