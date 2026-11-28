import { cn } from "cn";
import { motion, useInView, useReducedMotion } from "motion/react";
import type * as React from "react";
import { createContext, useContext, useRef } from "react";

/**
 * Auto Royal financing illustrations: one line-art language (thin neutral strokes,
 * gold accents). Lines draw themselves in once when scrolled into view.
 * Stroked elements use motion pathLength for the draw-in (skipped with reduced motion).
 */
const Draw = createContext<{ on: boolean; delay: number }>({
	on: true,
	delay: 0,
});

function useDraw() {
	const { on, delay } = useContext(Draw);
	return {
		initial: { pathLength: 0, opacity: 0 },
		animate: on ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0 },
		transition: {
			pathLength: {
				duration: 1.2,
				delay: delay / 1000,
				ease: [0.16, 1, 0.3, 1] as const,
			},
			opacity: { duration: 0.01, delay: delay / 1000 },
		},
	};
}
export function P(props: React.ComponentProps<typeof motion.path>) {
	return <motion.path {...useDraw()} {...props} />;
}
export function L(props: React.ComponentProps<typeof motion.line>) {
	return <motion.line {...useDraw()} {...props} />;
}
export function C(props: React.ComponentProps<typeof motion.circle>) {
	return <motion.circle {...useDraw()} {...props} />;
}
export function R(props: React.ComponentProps<typeof motion.rect>) {
	return <motion.rect {...useDraw()} {...props} />;
}

export function Ill({
	children,
	label,
	delay = 0,
	className,
	viewBox = "0 0 160 100",
}: {
	viewBox?: string;
	children: React.ReactNode;
	label: string;
	delay?: number;
	className?: string;
}) {
	const ref = useRef<SVGSVGElement>(null);
	const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
	const reduced = useReducedMotion();
	return (
		<svg
			ref={ref}
			viewBox={viewBox}
			role="img"
			aria-label={label}
			className={cn("ill", className)}
			fill="none"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<Draw.Provider
				value={{ on: inView || !!reduced, delay: reduced ? 0 : delay }}
			>
				{children}
			</Draw.Provider>
		</svg>
	);
}

export const base = "stroke-[var(--ill-line)]";
export const gold = "stroke-[var(--brand)]";
export const goldFill = "fill-[var(--brand)]";

/** 01 · Estimate: a payment gauge. */
export function EstimateIllustration(p: {
	delay?: number;
	className?: string;
}) {
	return (
		<Ill label="Payment gauge" {...p}>
			<P className={base} strokeWidth={1.6} d="M30 78a50 50 0 0 1 100 0" />
			<P className={gold} strokeWidth={3} d="M30 78a50 50 0 0 1 64-48" />
			{[180, 210, 240, 270, 300, 330, 360].map((a) => {
				const r = (a * Math.PI) / 180;
				return (
					<L
						key={a}
						className={base}
						strokeWidth={1.4}
						x1={+(80 + 40 * Math.cos(r)).toFixed(2)}
						y1={+(78 + 40 * Math.sin(r)).toFixed(2)}
						x2={+(80 + 34 * Math.cos(r)).toFixed(2)}
						y2={+(78 + 34 * Math.sin(r)).toFixed(2)}
					/>
				);
			})}
			<L className={gold} strokeWidth={2.4} x1={80} y1={78} x2={104} y2={52} />
			<circle className={goldFill} cx={80} cy={78} r={4} />
			<R
				className={base}
				strokeWidth={1.4}
				x={58}
				y={86}
				width={44}
				height={10}
				rx={5}
			/>
			<L className={gold} strokeWidth={2} x1={66} y1={91} x2={84} y2={91} />
		</Ill>
	);
}

/** 02 · Enquire: a short form with a reply bubble. */
export function EnquireIllustration(p: { delay?: number; className?: string }) {
	return (
		<Ill label="Short enquiry form" {...p}>
			<R
				className={base}
				strokeWidth={1.6}
				x={30}
				y={20}
				width={78}
				height={66}
				rx={9}
			/>
			<L className={base} strokeWidth={1.6} x1={42} y1={36} x2={82} y2={36} />
			<L className={base} strokeWidth={1.6} x1={42} y1={48} x2={96} y2={48} />
			<L className={base} strokeWidth={1.6} x1={42} y1={60} x2={74} y2={60} />
			<R
				className={gold}
				strokeWidth={1.6}
				x={42}
				y={68}
				width={9}
				height={9}
				rx={2.5}
			/>
			<P className={gold} strokeWidth={1.8} d="m44.5 72.5 2 2 3.5-4" />
			<P
				className={gold}
				strokeWidth={1.8}
				d="M104 12h28a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8h-14l-8 7v-7h-6a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8Z"
			/>
			<circle className={goldFill} cx={110} cy={26} r={2} />
			<circle className={goldFill} cx={118} cy={26} r={2} />
			<circle className={goldFill} cx={126} cy={26} r={2} />
		</Ill>
	);
}

/** 03 · Apply securely: an application protected by a shield. */
export function ApplyIllustration(p: { delay?: number; className?: string }) {
	return (
		<Ill label="Protected application" {...p}>
			<P
				className={base}
				strokeWidth={1.6}
				d="M38 14h40l14 14v58a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z"
			/>
			<P className={base} strokeWidth={1.6} d="M78 14v14h14" />
			<L className={base} strokeWidth={1.6} x1={44} y1={40} x2={76} y2={40} />
			<L className={base} strokeWidth={1.6} x1={44} y1={52} x2={70} y2={52} />
			<L className={base} strokeWidth={1.6} x1={44} y1={64} x2={62} y2={64} />
			<P
				className={gold}
				strokeWidth={2}
				d="M112 38l22 8v16c0 14-10 23-22 27-12-4-22-13-22-27V46Z"
			/>
			<P className={gold} strokeWidth={2.2} d="m102 63 7 7 13-14" />
		</Ill>
	);
}

/** 04 · Drive home: the car and its key. */
export function DriveIllustration(p: { delay?: number; className?: string }) {
	return (
		<Ill label="Car and key" {...p}>
			<P
				className={base}
				strokeWidth={1.6}
				d="M18 80v-9c0-5 6-7 16-8l16-2c9-10 18-14 30-14h18c10 0 18 6 26 12l14 2c7 1 10 5 10 9v10"
			/>
			<C className={base} strokeWidth={1.6} cx={46} cy={80} r={8} />
			<C className={base} strokeWidth={1.6} cx={114} cy={80} r={8} />
			<L className={base} strokeWidth={1.2} x1={10} y1={92} x2={150} y2={92} />
			<C className={gold} strokeWidth={2} cx={34} cy={24} r={9} />
			<P className={gold} strokeWidth={2} d="M43 24h26m-8 0v7m-6-7v5" />
			<P className={gold} strokeWidth={1.6} d="M78 30c6-6 14-8 22-6" />
		</Ill>
	);
}

/** Privacy promise: a lock over an envelope that never carries sensitive data. */
export function PrivacyIllustration(p: { delay?: number; className?: string }) {
	return (
		<Ill label="Protected personal details" {...p}>
			<P
				className={gold}
				strokeWidth={2}
				d="M58 10l30 11v22c0 20-13 32-30 38-17-6-30-18-30-38V21Z"
			/>
			<R
				className={gold}
				strokeWidth={2}
				x={46}
				y={40}
				width={24}
				height={18}
				rx={3}
			/>
			<P className={gold} strokeWidth={2} d="M51 40v-5a7 7 0 0 1 14 0v5" />
			<R
				className={base}
				strokeWidth={1.6}
				x={100}
				y={46}
				width={44}
				height={30}
				rx={4}
			/>
			<P className={base} strokeWidth={1.6} d="m100 50 22 15 22-15" />
			<L className={base} strokeWidth={1.6} x1={96} y1={82} x2={148} y2={40} />
		</Ill>
	);
}
