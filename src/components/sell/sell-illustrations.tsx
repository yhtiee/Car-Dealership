import {
	base,
	C,
	gold,
	goldFill,
	Ill,
	L,
	P,
	R,
} from "#/components/finance/finance-illustrations";

/** Side-view car outline in the shared line-art language. ox/oy offset, s scale. */
function Car({
	ox = 0,
	oy = 0,
	s = 1,
	cls,
}: {
	ox?: number;
	oy?: number;
	s?: number;
	cls: string;
}) {
	return (
		<g transform={`translate(${ox} ${oy}) scale(${s})`}>
			<P
				className={cls}
				strokeWidth={1.6 / s}
				d="M4 60v-9c0-5 6-7 16-8l16-2c9-10 18-14 30-14h18c10 0 18 6 26 12l14 2c7 1 10 5 10 9v10h-12M100 60H48M24 60H4"
			/>
			<C className={cls} strokeWidth={1.6 / s} cx={36} cy={60} r={9} />
			<C className={cls} strokeWidth={1.6 / s} cx={112} cy={60} r={9} />
			<P className={cls} strokeWidth={1.2 / s} d="M52 30v13M30 43h96" />
		</g>
	);
}

/** Sell: your car becomes payment (car → handover → paid). */
export function SellArt({ className }: { className?: string }) {
	return (
		<Ill
			label="Your car turning into payment"
			viewBox="0 0 320 150"
			className={className}
		>
			<Car ox={8} oy={40} cls={base} />
			<L className={base} strokeWidth={1} x1={8} y1={118} x2={150} y2={118} />
			<P className={gold} strokeWidth={1.6} d="M166 84h42" />
			<P className={gold} strokeWidth={1.8} d="m202 78 8 6-8 6" />
			{/* two stacked notes */}
			<R
				className={base}
				strokeWidth={1.6}
				x={232}
				y={62}
				width={76}
				height={44}
				rx={6}
			/>
			<R
				className={gold}
				strokeWidth={2}
				x={222}
				y={52}
				width={76}
				height={44}
				rx={6}
			/>
			<C className={gold} strokeWidth={2} cx={260} cy={74} r={11} />
			<P
				className={gold}
				strokeWidth={1.8}
				d="M263 69c-1-2-3-3-5-2-3 1-3 4 0 5s4 4 1 6c-2 1-5 0-6-2M260 63v3m0 14v3"
			/>
			<L className={gold} strokeWidth={1.6} x1={230} y1={60} x2={238} y2={60} />
			<L className={gold} strokeWidth={1.6} x1={282} y1={88} x2={290} y2={88} />
			<circle className={goldFill} cx={260} cy={124} r={2.5} />
			<circle className={goldFill} cx={248} cy={124} r={2} opacity={0.6} />
			<circle className={goldFill} cx={272} cy={124} r={2} opacity={0.6} />
		</Ill>
	);
}

/** Trade: your car swaps for your next one (two cars, exchange arrows). */
export function TradeArt({ className }: { className?: string }) {
	return (
		<Ill
			label="Your car swapping for your next car"
			viewBox="0 0 320 150"
			className={className}
		>
			<Car ox={2} oy={52} s={0.9} cls={base} />
			<Car ox={176} oy={52} s={0.9} cls={gold} />
			<L className={base} strokeWidth={1} x1={2} y1={118} x2={318} y2={118} />
			<P className={gold} strokeWidth={1.8} d="M118 34c24-22 60-22 84 0" />
			<P className={gold} strokeWidth={1.8} d="m196 26 6 8-10 2" />
			<P className={base} strokeWidth={1.6} d="M202 48c-24 18-60 18-84 0" />
			<P className={base} strokeWidth={1.6} d="m124 56-6-8 10-1" />
		</Ill>
	);
}

/* ---------- Step illustrations (64×48, same line language) ---------- */
type StepArt = { className?: string; delay?: number };
const VB = "0 0 64 48";

/** Sell 01 · Describe it: a spec card with a mini car and lines. */
export function DescribeArt(p: StepArt) {
	return (
		<Ill label="Describe your car" viewBox={VB} {...p}>
			<R
				className={base}
				strokeWidth={1.4}
				x={10}
				y={6}
				width={44}
				height={36}
				rx={5}
			/>
			<P
				className={gold}
				strokeWidth={1.6}
				d="M16 22v-3c0-1 2-2 4-2l4-1c2-3 5-4 8-4h4c3 0 5 2 7 4l4 1c2 0 3 1 3 3v2"
			/>
			<C className={gold} strokeWidth={1.6} cx={23} cy={22} r={2.5} />
			<C className={gold} strokeWidth={1.6} cx={41} cy={22} r={2.5} />
			<L className={base} strokeWidth={1.4} x1={16} y1={31} x2={40} y2={31} />
			<L className={base} strokeWidth={1.4} x1={16} y1={36} x2={30} y2={36} />
		</Ill>
	);
}

/** Sell 02 · Offer in 1 day: a price tag with a small clock. */
export function OfferArt(p: StepArt) {
	return (
		<Ill label="Offer within a day" viewBox={VB} {...p}>
			<P className={base} strokeWidth={1.4} d="M8 22 26 6h18l4 4v18L30 44Z" />
			<C className={base} strokeWidth={1.4} cx={40} cy={14} r={2.5} />
			<P
				className={gold}
				strokeWidth={1.6}
				d="M30 22c-1-2-3-2-4-1-2 1-1 3 1 3s3 2 1 3c-1 1-3 0-4-1M27 18v2m0 8v2"
			/>
			<C className={gold} strokeWidth={1.6} cx={50} cy={36} r={8} />
			<P className={gold} strokeWidth={1.6} d="M50 32v4l3 2" />
		</Ill>
	);
}

/** Sell 03 · Paid same day: a hand receiving a banknote. */
export function PaidArt(p: StepArt) {
	return (
		<Ill label="Paid the same day" viewBox={VB} {...p}>
			<R
				className={gold}
				strokeWidth={1.6}
				x={18}
				y={6}
				width={32}
				height={18}
				rx={3}
			/>
			<C className={gold} strokeWidth={1.6} cx={34} cy={15} r={4} />
			<P
				className={base}
				strokeWidth={1.4}
				d="M6 34h8l8-4c2-1 5-1 7 0l7 3c2 1 2 4 0 4h-9"
			/>
			<P
				className={base}
				strokeWidth={1.4}
				d="M14 42h16c3 0 5-1 7-2l15-8c2-1 2-4-1-4l-12 4"
			/>
			<L className={base} strokeWidth={1.4} x1={6} y1={32} x2={6} y2={44} />
		</Ill>
	);
}

/** Trade 01 · Pick your next car: a car with a selection check. */
export function PickArt(p: StepArt) {
	return (
		<Ill label="Pick your next car" viewBox={VB} {...p}>
			<P
				className={base}
				strokeWidth={1.4}
				d="M4 36v-4c0-2 2-3 6-3l6-1c4-5 8-7 13-7h6c5 0 8 3 12 6l6 1c3 0 5 2 5 4v4"
			/>
			<C className={base} strokeWidth={1.4} cx={16} cy={36} r={4} />
			<C className={base} strokeWidth={1.4} cx={46} cy={36} r={4} />
			<L className={base} strokeWidth={1} x1={2} y1={44} x2={62} y2={44} />
			<C className={gold} strokeWidth={1.6} cx={50} cy={11} r={8} />
			<P className={gold} strokeWidth={1.8} d="m46 11 3 3 5-6" />
		</Ill>
	);
}

/** Trade 02 · We value yours: a gauge reading a value. */
export function ValueArt(p: StepArt) {
	return (
		<Ill label="We value your car" viewBox={VB} {...p}>
			<P className={base} strokeWidth={1.4} d="M10 36a22 22 0 0 1 44 0" />
			<P className={gold} strokeWidth={2.4} d="M10 36a22 22 0 0 1 34-18" />
			<L className={gold} strokeWidth={2} x1={32} y1={36} x2={43} y2={23} />
			<C className={gold} strokeWidth={1.6} cx={32} cy={36} r={2.5} />
			<L className={base} strokeWidth={1.4} x1={22} y1={44} x2={42} y2={44} />
		</Ill>
	);
}

/** Trade 03 · Drive home: car on a road heading to a house. */
export function HomeArt(p: StepArt) {
	return (
		<Ill label="Drive home" viewBox={VB} {...p}>
			<P className={gold} strokeWidth={1.6} d="M40 20 50 11l10 9v12H40Z" />
			<P className={gold} strokeWidth={1.6} d="M47 32v-6h6v6" />
			<P
				className={base}
				strokeWidth={1.4}
				d="M4 38v-3c0-1 1-2 4-2l4-1c3-3 5-4 9-4h3c3 0 5 2 7 4l4 1c2 0 3 1 3 3v2"
			/>
			<C className={base} strokeWidth={1.4} cx={12} cy={38} r={3} />
			<C className={base} strokeWidth={1.4} cx={31} cy={38} r={3} />
			<P className={base} strokeWidth={1} d="M2 44h60" />
		</Ill>
	);
}
