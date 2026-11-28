import { cn } from "cn";
import { Slider as SliderPrimitive } from "radix-ui";
import type * as React from "react";

const THUMB_KEYS = ["lo", "hi", "x", "y"];

/** Noir range slider: 3px track, cobalt range, ringed thumbs (matches the payment calculator). */
function Slider({
	className,
	defaultValue,
	value,
	min = 0,
	max = 100,
	...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) {
	const count = (
		Array.isArray(value)
			? value
			: Array.isArray(defaultValue)
				? defaultValue
				: [min, max]
	).length;
	return (
		<SliderPrimitive.Root
			data-slot="slider"
			defaultValue={defaultValue}
			value={value}
			min={min}
			max={max}
			className={cn(
				"relative flex h-7 w-full touch-none items-center select-none data-[disabled]:opacity-50",
				className,
			)}
			{...props}
		>
			<SliderPrimitive.Track className="relative h-[3px] grow overflow-hidden rounded-full bg-[var(--range-track)]">
				<SliderPrimitive.Range className="absolute h-full bg-primary" />
			</SliderPrimitive.Track>
			{THUMB_KEYS.slice(0, count).map((k) => (
				<SliderPrimitive.Thumb
					key={k}
					className="block size-[22px] rounded-full border-[3px] border-background bg-primary shadow-[0_0_0_1px_var(--primary)] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-110"
				/>
			))}
		</SliderPrimitive.Root>
	);
}

export { Slider };
