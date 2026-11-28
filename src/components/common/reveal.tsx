import { motion } from "motion/react";
import type * as React from "react";

/**
 * Fade-up on scroll into view. 240ms, expo-out, once. Respects reduced motion via
 * <MotionConfig reducedMotion="user"> in the root (PRD AC-07, client brief: restrained motion).
 */
export function Reveal({
	children,
	delay = 0,
	className,
	as = "div",
}: {
	children: React.ReactNode;
	delay?: number;
	className?: string;
	as?: "div" | "section" | "li" | "p";
}) {
	const Comp = motion[as];
	return (
		<Comp
			className={className}
			initial={{ opacity: 0, y: 12 }}
			whileInView={{ opacity: 1, y: 0 }}
			viewport={{ once: true, margin: "0px 0px -8% 0px" }}
			transition={{
				duration: 0.24,
				delay: delay / 1000,
				ease: [0.16, 1, 0.3, 1],
			}}
		>
			{children}
		</Comp>
	);
}
