import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRight, Menu, Moon, Phone, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { OpenStatus } from "#/components/common/open-status";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import { useDealer } from "#/lib/dealer";
import { primaryNav, site } from "#/lib/site";
import { type Theme, useTheme } from "#/lib/theme";

export function Brand({ className }: { className?: string }) {
	const img = "h-8 w-auto sm:h-9";
	return (
		<Link
			to="/"
			className={cn("flex items-center", className)}
			aria-label={`${site.name}, Everett WA, home`}
		>
			{/* Grey wordmark on dark; darkened grey on light so it stays readable. */}
			<img
				src="/brand/logo-on-dark.png"
				alt=""
				width={854}
				height={144}
				className={cn(img, "light:hidden")}
			/>
			<img
				src="/brand/logo-on-light.png"
				alt=""
				width={854}
				height={144}
				className={cn(img, "hidden light:block")}
			/>
		</Link>
	);
}

function useScrolled(threshold = 8) {
	const [scrolled, setScrolled] = useState(false);
	useEffect(() => {
		const on = () => setScrolled(window.scrollY > threshold);
		on();
		window.addEventListener("scroll", on, { passive: true });
		return () => window.removeEventListener("scroll", on);
	}, [threshold]);
	return scrolled;
}

export function ThemeToggle({ className }: { className?: string }) {
	const { theme, toggle } = useTheme();
	return (
		<Button
			variant="ghost"
			size="icon"
			onClick={toggle}
			className={cn("hover:text-brand", className)}
			aria-label={
				theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
			}
		>
			{theme === "dark" ? (
				<Sun className="size-5" />
			) : (
				<Moon className="size-5" />
			)}
		</Button>
	);
}

export function SiteHeader() {
	const dealer = useDealer();
	const scrolled = useScrolled();
	return (
		<header
			className={cn(
				"fixed inset-x-0 top-0 z-50 border-b border-transparent transition-colors duration-200",
				scrolled &&
					"border-border bg-[var(--header-bg)] backdrop-blur-md backdrop-saturate-150",
			)}
		>
			<div className="container-page flex h-hdr items-center justify-between gap-5">
				<Brand />
				<nav
					aria-label="Primary"
					className="hidden gap-0.5 text-sm font-medium xl:flex"
				>
					{primaryNav.map((n) => (
						<Link
							key={n.to}
							to={n.to}
							className="relative rounded-md px-3 py-2.5 text-text-2 transition-colors hover:bg-hover hover:text-foreground 2xl:px-3.5"
							activeProps={{
								className:
									"!text-foreground after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:rounded-full after:bg-brand 2xl:after:inset-x-3.5",
								"aria-current": "page",
							}}
						>
							{n.label}
						</Link>
					))}
				</nav>
				<div className="flex items-center gap-1">
					{dealer.tel && dealer.phone && (
						<a
							href={`tel:${dealer.tel}`}
							className="hidden min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold text-text-2 hover:text-foreground xl:inline-flex"
							aria-label={`Call ${dealer.phone}`}
						>
							<Phone className="size-4" />
							<span className="hidden 2xl:inline">{dealer.phone}</span>
						</a>
					)}
					<ThemeToggle />
					<Button asChild size="sm" className="ml-1.5 hidden xl:inline-flex">
						<Link to="/inventory">View inventory</Link>
					</Button>
					{dealer.tel && dealer.phone && (
						<Button asChild variant="ghost" size="icon" className="xl:hidden">
							<a href={`tel:${dealer.tel}`} aria-label={`Call ${dealer.phone}`}>
								<Phone className="size-5" />
							</a>
						</Button>
					)}
					<MobileMenu />
				</div>
			</div>
		</header>
	);
}

function MobileMenu() {
	const dealer = useDealer();
	const { theme, setTheme } = useTheme();
	return (
		<Sheet>
			<SheetTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className="xl:hidden"
					aria-label="Open menu"
				>
					<Menu className="size-5" />
				</Button>
			</SheetTrigger>
			<SheetContent
				side="right"
				className="w-[min(420px,88vw)] gap-0 bg-[#111] p-0 light:bg-white"
			>
				<div className="flex min-h-16 items-center px-6">
					<SheetTitle asChild>
						<span>
							<Brand />
						</span>
					</SheetTitle>
					<SheetDescription className="sr-only">
						Site navigation
					</SheetDescription>
				</div>
				<nav aria-label="Mobile" className="px-6 pb-4">
					{[{ to: "/", label: "Home" } as const, ...primaryNav].map((n) => (
						<SheetClose asChild key={n.to}>
							<Link
								to={n.to}
								activeOptions={{ exact: n.to === "/" }}
								className="flex items-center justify-between border-b py-3.5 text-[26px] font-semibold tracking-[-0.03em]"
								activeProps={{
									className: "text-brand",
									"aria-current": "page",
								}}
							>
								{n.label}
								<ArrowRight className="size-5 text-brand" />
							</Link>
						</SheetClose>
					))}
				</nav>
				<div className="mt-auto grid gap-2.5 px-6 pt-5 pb-7">
					<div className="flex items-center justify-between gap-3 border-t pt-3 text-[13px] text-muted-foreground">
						<span>Appearance</span>
						<fieldset
							className="grid grid-cols-2 gap-1 rounded-lg border bg-surface-inset p-1"
							aria-label="Appearance"
						>
							{(["dark", "light"] as Theme[]).map((t) => (
								<button
									key={t}
									type="button"
									aria-pressed={theme === t}
									onClick={() => setTheme(t)}
									className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold capitalize aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm"
								>
									{t === "dark" ? (
										<Moon className="size-3.5" />
									) : (
										<Sun className="size-3.5" />
									)}
									{t}
								</button>
							))}
						</fieldset>
					</div>
					<OpenStatus className="my-1" />
					{dealer.tel && dealer.phone ? (
						<>
							<Button asChild>
								<a href={`tel:${dealer.tel}`}>
									<Phone /> Call {dealer.phone}
								</a>
							</Button>
							{dealer.sms && (
								<Button asChild variant="outline">
									<a href={`sms:${dealer.sms}`}>Text us</a>
								</Button>
							)}
						</>
					) : (
						<>
							<SheetClose asChild>
								<Button asChild>
									<Link to="/contact">Contact us</Link>
								</Button>
							</SheetClose>
							<p className="text-center text-xs text-muted-foreground">
								Telephone: Pending
							</p>
						</>
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}
