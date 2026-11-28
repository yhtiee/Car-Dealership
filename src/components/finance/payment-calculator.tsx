import { cn } from "cn";
import { useId, useMemo, useState } from "react";
import { paymentBreakdown, TERMS } from "#/lib/finance";
import { money, money2 } from "#/lib/format";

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
				<fieldset className="lg:col-span-2">
					<legend className="mb-1 text-sm text-text-2">Term (months)</legend>
					<div className="grid grid-cols-5 gap-1 rounded-full border bg-surface-inset p-1">
						{TERMS.map((t) => (
							<label
								key={t}
								className="relative grid min-h-[42px] cursor-pointer place-items-center rounded-full text-[15px] font-semibold text-muted-foreground transition-colors has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
							>
								<input
									type="radio"
									name={`${id}-term`}
									value={t}
									checked={term === t}
									onChange={() => setTerm(t)}
									className="absolute inset-0 cursor-pointer opacity-0"
								/>
								{t}
							</label>
						))}
					</div>
				</fieldset>
				<div className="lg:col-span-2">
					<label
						htmlFor={`${id}-apr`}
						className="mb-1 block text-sm text-text-2"
					>
						Estimated APR
					</label>
					<div className="flex min-h-12 items-center gap-2 rounded-xl border border-input bg-surface-inset px-4">
						<input
							id={`${id}-apr`}
							type="number"
							inputMode="decimal"
							min={0}
							max={29.99}
							step={0.01}
							value={apr}
							onChange={(e) =>
								setApr(
									Math.min(29.99, Math.max(0, Number(e.target.value) || 0)),
								)
							}
							className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
						/>
						<span aria-hidden>%</span>
					</div>
				</div>
			</div>
			<div
				className="rounded-[20px] border bg-surface-inset p-6"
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
					Estimate for illustration only; not an offer of credit. Actual terms
					depend on credit approval, lender, taxes and fees. Excludes sales tax,
					title, licence and documentary service fee.
				</p>
			</div>
		</form>
	);
}
