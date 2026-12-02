import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";
import type * as React from "react";

/** Noir buttons: pill shape, royal gold primary, 52px default touch target. */
const buttonVariants = cva(
	"inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-full font-semibold transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-out-expo outline-none active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
	{
		variants: {
			variant: {
				default:
					"bg-primary text-primary-foreground hover:bg-primary-hover hover:shadow-[0_10px_28px_-10px_color-mix(in_oklab,var(--primary)_60%,transparent)]",
				outline:
					"border border-border-strong bg-hover text-foreground hover:border-foreground hover:bg-chip",
				secondary: "bg-chip text-foreground hover:bg-border-strong",
				white: "bg-white text-[#0a0a0a] hover:bg-[#e5e5e5]",
				ghost: "text-foreground hover:bg-hover",
				link: "rounded-none text-foreground underline-offset-4 hover:text-brand hover:underline",
				destructive:
					"bg-destructive text-destructive-foreground hover:opacity-90",
			},
			size: {
				default: "min-h-[52px] px-[26px] text-[15px]",
				sm: "min-h-[42px] px-[18px] text-sm",
				lg: "min-h-14 px-8 text-base",
				icon: "size-11",
				"icon-sm": "size-9",
				admin: "h-9 rounded-md px-3.5 text-sm font-medium gap-2",
				"admin-sm": "h-8 rounded-md px-2.5 text-xs font-medium gap-1.5",
				"admin-lg": "h-10 rounded-md px-4 text-sm font-medium gap-2",
				"admin-icon": "size-8 rounded-md",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	},
);

function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	...props
}: React.ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
	const Comp = asChild ? Slot.Root : "button";
	return (
		<Comp
			data-slot="button"
			data-variant={variant}
			data-size={size}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
