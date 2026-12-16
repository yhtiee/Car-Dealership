import { cn } from "cn";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { selectTriggerCls } from "#/components/leads/lead-form";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Slider } from "#/components/ui/slider";
import { money } from "#/lib/format";
import type { InventoryFilters } from "#/lib/inventory-search";
import { countInventory } from "#/server/inventory.functions";
import type { InventoryBounds } from "#/server/inventory-repository";
import { BODY_STYLES, bodyLabel, DRIVETRAINS } from "#/types/vehicle";

type ListKey = "body" | "drive" | "fuel" | "gearbox";

/**
 * Filter modal (centred on desktop, bottom sheet on phones). Edits a draft and applies
 * once; the button shows a live count so nobody lands on "no results".
 */
export function FilterDialog({
	open,
	onOpenChange,
	value,
	onApply,
	makes,
	modelsByMake,
	bounds,
}: {
	open: boolean;
	onOpenChange: (o: boolean) => void;
	value: InventoryFilters;
	onApply: (f: InventoryFilters) => void;
	makes: string[];
	modelsByMake: Record<string, string[]>;
	bounds: InventoryBounds;
}) {
	const [draft, setDraft] = useState<InventoryFilters>(value);
	const [count, setCount] = useState<number | null>(null);

	useEffect(() => {
		if (open) setDraft(value);
	}, [open, value]);

	// Live count (debounced server call; returns a number only).
	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		const t = setTimeout(() => {
			countInventory({ data: draft })
				.then((n) => !cancelled && setCount(n))
				.catch(() => !cancelled && setCount(null));
		}, 180);
		return () => {
			cancelled = true;
			clearTimeout(t);
		};
	}, [draft, open]);

	const set = (patch: Partial<InventoryFilters>) =>
		setDraft((d) => ({ ...d, ...patch }));
	const toggle = (key: ListKey, v: string) =>
		setDraft((d) => {
			const cur = (d[key] as string[] | undefined) ?? [];
			const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
			return { ...d, [key]: next.length ? next : undefined };
		});
	const has = (key: ListKey, v: string) =>
		((draft[key] as string[] | undefined) ?? []).includes(v);
	const models = useMemo(
		() =>
			draft.make
				? (modelsByMake[draft.make] ?? [])
				: [...new Set(Object.values(modelsByMake).flat())].sort(),
		[draft.make, modelsByMake],
	);

	const priceLo = draft.price_min ?? bounds.priceMin;
	const priceHi = draft.price_max ?? bounds.priceMax;
	const yearLo = draft.year_min ?? bounds.yearMin;
	const yearHi = draft.year_max ?? bounds.yearMax;
	const milesHi = draft.miles_max ?? bounds.milesMax;

	const clear = () => setDraft({ category: draft.category, q: draft.q });

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				className={cn(
					"flex max-h-[88svh] w-[min(760px,94vw)] max-w-none flex-col gap-0 overflow-hidden rounded-2xl border bg-[#111] p-0 light:bg-white sm:max-w-none",
					// Phones: bottom sheet
					"max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:max-h-[92svh] max-md:w-full max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-b-none max-md:data-[state=open]:slide-in-from-bottom max-md:data-[state=open]:zoom-in-100",
				)}
			>
				<div className="flex items-center justify-between border-b px-6 py-4">
					<DialogTitle className="text-lg font-semibold">Filters</DialogTitle>
					<DialogDescription className="sr-only">
						Narrow the inventory
					</DialogDescription>
					<DialogClose asChild>
						<Button variant="ghost" size="icon-sm" aria-label="Close filters">
							<X className="size-5" />
						</Button>
					</DialogClose>
				</div>

				<div className="grid flex-1 gap-x-10 gap-y-8 overflow-y-auto px-6 py-7 md:grid-cols-2">
					<Group title="Deals" wide>
						<Chips>
							<Chip
								on={Boolean(draft.promo)}
								onClick={() => set({ promo: draft.promo ? undefined : true })}
							>
								On promotion
							</Chip>
						</Chips>
					</Group>

					<Group
						title="Price"
						value={`${money(priceLo)} – ${money(priceHi)}${priceHi >= bounds.priceMax ? "+" : ""}`}
						wide
					>
						<Slider
							min={bounds.priceMin}
							max={bounds.priceMax}
							step={2500}
							value={[priceLo, priceHi]}
							onValueChange={([lo, hi]) =>
								set({
									price_min: lo > bounds.priceMin ? lo : undefined,
									price_max: hi < bounds.priceMax ? hi : undefined,
								})
							}
							aria-label="Price range"
						/>
					</Group>

					<Group title="Year" value={`${yearLo} – ${yearHi}`}>
						<Slider
							min={bounds.yearMin}
							max={bounds.yearMax}
							step={1}
							value={[yearLo, yearHi]}
							onValueChange={([lo, hi]) =>
								set({
									year_min: lo > bounds.yearMin ? lo : undefined,
									year_max: hi < bounds.yearMax ? hi : undefined,
								})
							}
							aria-label="Year range"
						/>
					</Group>

					<Group
						title="Mileage"
						value={
							milesHi >= bounds.milesMax
								? "Any"
								: `Up to ${milesHi.toLocaleString("en-US")} mi`
						}
					>
						<Slider
							min={10000}
							max={bounds.milesMax}
							step={5000}
							value={[milesHi]}
							onValueChange={([hi]) =>
								set({ miles_max: hi < bounds.milesMax ? hi : undefined })
							}
							aria-label="Maximum mileage"
						/>
					</Group>

					<Group title="Make & model" wide>
						<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
							<Select
								value={draft.make ?? "__any__"}
								onValueChange={(val) =>
									set({
										make: val === "__any__" ? undefined : val,
										model: undefined,
									})
								}
							>
								<SelectTrigger aria-label="Make" className={selectTriggerCls}>
									<SelectValue placeholder="Any make" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="__any__">Any make</SelectItem>
									{makes.map((m) => (
										<SelectItem key={m} value={m}>
											{m}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<Select
								value={draft.model ?? "__any__"}
								onValueChange={(val) =>
									set({ model: val === "__any__" ? undefined : val })
								}
							>
								<SelectTrigger aria-label="Model" className={selectTriggerCls}>
									<SelectValue placeholder="Any model" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="__any__">Any model</SelectItem>
									{models.map((m) => (
										<SelectItem key={m} value={m}>
											{m}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</Group>

					<Group title="Body style" wide>
						<Chips>
							{BODY_STYLES.map((b) => (
								<Chip
									key={b}
									on={has("body", b)}
									onClick={() => toggle("body", b)}
								>
									{bodyLabel(b)}
								</Chip>
							))}
						</Chips>
					</Group>

					<Group title="Drivetrain">
						<Chips>
							{DRIVETRAINS.map((d) => (
								<Chip
									key={d}
									on={has("drive", d)}
									onClick={() => toggle("drive", d)}
								>
									{d}
								</Chip>
							))}
						</Chips>
					</Group>

					<Group title="Transmission">
						<Chips>
							{["Automatic", "Manual"].map((g) => (
								<Chip
									key={g}
									on={has("gearbox", g)}
									onClick={() => toggle("gearbox", g)}
								>
									{g}
								</Chip>
							))}
						</Chips>
					</Group>

					<Group title="Fuel">
						<Chips>
							{["Gasoline", "Electric"].map((f) => (
								<Chip
									key={f}
									on={has("fuel", f)}
									onClick={() => toggle("fuel", f)}
								>
									{f}
								</Chip>
							))}
						</Chips>
					</Group>
				</div>

				<div className="flex items-center justify-between gap-3 border-t px-6 py-4">
					<button
						type="button"
						onClick={clear}
						className="text-[15px] font-semibold underline underline-offset-4 hover:text-brand"
					>
						Clear all
					</button>
					<Button
						disabled={count === 0}
						onClick={() => {
							onApply(draft);
							onOpenChange(false);
						}}
						className="min-w-[180px]"
					>
						{count === null
							? "Show cars"
							: count === 0
								? "No matches"
								: `Show ${count} car${count === 1 ? "" : "s"}`}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}

function Group({
	title,
	value,
	wide = false,
	children,
}: {
	title: string;
	value?: string;
	wide?: boolean;
	children: React.ReactNode;
}) {
	return (
		<fieldset className={cn("grid gap-3.5", wide && "md:col-span-2")}>
			<legend className="mb-3.5 flex w-full items-baseline justify-between gap-3">
				<span className="text-[15px] font-semibold">{title}</span>
				{value && (
					<span className="text-sm text-muted-foreground tabular-nums">
						{value}
					</span>
				)}
			</legend>
			{children}
		</fieldset>
	);
}

function Chips({ children }: { children: React.ReactNode }) {
	return <div className="flex flex-wrap gap-2">{children}</div>;
}

function Chip({
	on,
	onClick,
	children,
}: {
	on: boolean;
	onClick: () => void;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			aria-pressed={on}
			onClick={onClick}
			className="inline-flex min-h-10 items-center rounded-md border border-border-strong px-4 text-sm font-medium text-text-2 transition-colors hover:border-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
		>
			{children}
		</button>
	);
}
