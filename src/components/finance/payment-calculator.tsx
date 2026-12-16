import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { APR_RANGE, paymentBreakdown, TERM_RANGE } from "#/lib/finance";
import { money, money2 } from "#/lib/format";
import { disclosures } from "#/lib/site";

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/**
 * Payment estimate calculator (PRD FIN-02/03). Pre-fills from a vehicle price when given.
 * Shows Reg Z-style terms next to the payment (PRD §12.5 DS-02).
 */
export function PaymentCalculator({
	initialPrice = 45000,
	maxPrice = 150000,
	className,
}: {
	initialPrice?: number;
	maxPrice?: number;
	className?: string;
}) {
	const id = useId();
	const priceMax = Math.max(maxPrice, Math.ceil(initialPrice / 5000) * 5000);
	const [price, setPrice] = useState(initialPrice);
	const [down, setDown] = useState(roundTo(initialPrice * 0.1, 500));
	const [term, setTerm] = useState<number>(72);
	const [apr, setApr] = useState(7.49);
	const downMax = Math.max(50000, roundTo(priceMax * 0.4, 5000));
	const b = useMemo(
		() => paymentBreakdown(price, down, apr, term),
		[price, down, apr, term],
	);
	const fill = (v: number, min: number, max: number) =>
		({
			"--fill": `${((v - min) / (max - min)) * 100}%`,
		}) as React.CSSProperties;

	return (
		<form
			className={cn("grid gap-6", className)}
			aria-label="Payment estimate calculator"
			onSubmit={(e) => e.preventDefault()}
		>
			<div className="grid gap-[22px] lg:grid-cols-2 lg:gap-7">
				<div>
					<div className="mb-1 flex items-baseline justify-between text-sm text-text-2">
						<label htmlFor={`${id}-price`}>Vehicle price</label>
						<output
							htmlFor={`${id}-price`}
							className="text-lg font-semibold text-foreground tabular-nums"
						>
							{money(price)}
						</output>
					</div>
					<input
						id={`${id}-price`}
						type="range"
						className="range"
						min={5000}
						max={priceMax}
						step={500}
						value={price}
						style={fill(price, 5000, priceMax)}
						onChange={(e) => setPrice(Number(e.target.value))}
					/>
				</div>
				<div>
					<div className="mb-1 flex items-baseline justify-between text-sm text-text-2">
						<label htmlFor={`${id}-down`}>Down payment</label>
						<output
							htmlFor={`${id}-down`}
							className="text-lg font-semibold text-foreground tabular-nums"
						>
							{money(Math.min(down, price))}
						</output>
					</div>
					<input
						id={`${id}-down`}
						type="range"
						className="range"
						min={0}
						max={downMax}
						step={500}
						value={down}
						style={fill(down, 0, downMax)}
						onChange={(e) => setDown(Number(e.target.value))}
					/>
				</div>
				<div>
					<div className="mb-1 flex items-baseline justify-between text-sm text-text-2">
						<label htmlFor={`${id}-term`}>Term</label>
						<output
							htmlFor={`${id}-term`}
							className="text-lg font-semibold text-foreground tabular-nums"
						>
							{term} mo
						</output>
					</div>
					<input
						id={`${id}-term`}
						type="range"
						className="range"
						min={TERM_RANGE.min}
						max={TERM_RANGE.max}
						step={TERM_RANGE.step}
						value={term}
						style={fill(term, TERM_RANGE.min, TERM_RANGE.max)}
						onChange={(e) => setTerm(Number(e.target.value))}
					/>
				</div>
				<div>
					<div className="mb-1 flex items-baseline justify-between text-sm text-text-2">
						<label htmlFor={`${id}-apr`}>Estimated APR</label>
						<output
							htmlFor={`${id}-apr`}
							className="text-lg font-semibold text-foreground tabular-nums"
						>
							{apr.toFixed(2)}%
						</output>
					</div>
					<input
						id={`${id}-apr`}
						type="range"
						className="range"
						min={APR_RANGE.min}
						max={APR_RANGE.max}
						step={APR_RANGE.step}
						value={apr}
						style={fill(apr, APR_RANGE.min, APR_RANGE.max)}
						onChange={(e) => setApr(Number(e.target.value))}
					/>
				</div>
			</div>
			<div
				className="rounded-xl border bg-surface-inset p-6"
				aria-live="polite"
			>
				<p className="text-[13px] text-muted-foreground">
					Estimated monthly payment
				</p>
				<p className="mt-1.5 mb-1 font-semibold leading-none tracking-[-0.05em] text-brand tabular-nums text-[clamp(56px,8vw,96px)]">
					{money(b.monthly)}
					<small className="ml-1 text-xl font-medium tracking-normal text-muted-foreground">
						/mo
					</small>
				</p>
				<div className="mt-4.5 grid grid-cols-2 gap-3 border-t pt-4.5 text-sm text-muted-foreground tabular-nums">
					<div>
						Amount financed
						<b className="block text-[17px] font-semibold text-foreground">
							{money(b.principal)}
						</b>
					</div>
					<div>
						Total interest
						<b className="block text-[17px] font-semibold text-foreground">
							{money(b.interest)}
						</b>
					</div>
				</div>
				<p className="mt-4.5 text-[13px] leading-relaxed text-muted-foreground">
					<strong className="font-semibold text-foreground">
						Example: {money(price)} vehicle price,{" "}
						{money(Math.min(down, price))} down, {term} months at{" "}
						{apr.toFixed(2)}% APR = {term} payments of {money2(b.monthly)}.
					</strong>{" "}
					Excludes sales tax, title, registration, licensing and documentary
					service fees. {disclosures.paymentEstimate} {disclosures.financing}
				</p>
			</div>
		</form>
	);
}
