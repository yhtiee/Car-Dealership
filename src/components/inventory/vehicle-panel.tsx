import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Check,
	ChevronLeft,
	ChevronRight,
	Maximize2,
	Phone,
	Share2,
	X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PaymentCalculator } from "#/components/finance/payment-calculator";
import { LeadForm } from "#/components/leads/lead-form";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "#/components/ui/accordion";
import { Button } from "#/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "#/components/ui/sheet";
import {
	HistoryReportButton,
	KeyFacts,
	LeadActions,
	PriceBlock,
	shareVehicle,
	VehicleDisclosures,
	VehicleFeatures,
	VehicleGallery,
	VehicleHeading,
	VehicleOverview,
	VehicleSpecs,
} from "#/components/vehicle/vehicle-detail";
import { money } from "#/lib/format";
import { LEAD_LABELS, type LeadType } from "#/lib/leads";
import { site } from "#/lib/site";
import type { Vehicle } from "#/types/vehicle";

/**
 * Inventory side panel: the full vehicle story without leaving the list.
 * Wide on desktop (two columns), full screen on phones. ← / → browse the results.
 * Lead forms open inside the panel (no modal-on-modal).
 */
export function VehiclePanel({
	vehicle,
	position,
	total,
	onClose,
	onPrev,
	onNext,
}: {
	vehicle: Vehicle | null;
	/** 1-based position in the loaded results, or null when opened from a shared link. */
	position: number | null;
	total: number;
	onClose: () => void;
	onPrev?: () => void;
	onNext?: () => void;
}) {
	const [lead, setLead] = useState<LeadType | null>(null);
	const [openSections, setOpenSections] = useState<string[]>(["specs"]);
	const scrollRef = useRef<HTMLDivElement>(null);

	// New car: back to details, top of the panel.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when the car changes
	useEffect(() => {
		setLead(null);
		scrollRef.current?.scrollTo({ top: 0 });
	}, [vehicle?.id]);

	// Keyboard browsing (ignored while typing in a form).
	useEffect(() => {
		if (!vehicle) return;
		const onKey = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement;
			if (lead || t.closest("input, textarea, select, [contenteditable]"))
				return;
			if (e.key === "ArrowLeft" && onPrev) onPrev();
			if (e.key === "ArrowRight" && onNext) onNext();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [vehicle, lead, onPrev, onNext]);

	const openPayment = () => {
		setOpenSections((s) => (s.includes("payment") ? s : [...s, "payment"]));
		setTimeout(
			() =>
				document
					.getElementById("panel-payment")
					?.scrollIntoView({ behavior: "smooth", block: "start" }),
			60,
		);
	};

	return (
		<Sheet open={!!vehicle} onOpenChange={(o) => !o && onClose()}>
			<SheetContent
				side="right"
				showCloseButton={false}
				className="w-full gap-0 border-l bg-background p-0 sm:max-w-none md:w-[min(1080px,94vw)] data-[state=open]:duration-300"
			>
				{vehicle && (
					<>
						{/* Top bar */}
						<div className="flex min-h-16 items-center gap-2 border-b px-3 sm:px-5">
							{lead ? (
								<Button
									variant="ghost"
									size="sm"
									onClick={() => setLead(null)}
									className="px-3"
								>
									<ArrowLeft className="size-4" /> Back to car
								</Button>
							) : position === null ? null : (
								<div className="flex items-center gap-1">
									<Button
										variant="ghost"
										size="icon-sm"
										onClick={onPrev}
										disabled={!onPrev}
										aria-label="Previous car"
									>
										<ChevronLeft className="size-5" />
									</Button>
									<span className="min-w-14 text-center text-[13px] text-muted-foreground tabular-nums">
										{position} of {total}
									</span>
									<Button
										variant="ghost"
										size="icon-sm"
										onClick={onNext}
										disabled={!onNext}
										aria-label="Next car"
									>
										<ChevronRight className="size-5" />
									</Button>
								</div>
							)}
							<SheetTitle className="ml-2 hidden min-w-0 flex-1 truncate text-[15px] font-semibold sm:block">
								{lead
									? `${LEAD_LABELS[lead]} · ${vehicle.title}`
									: vehicle.fullTitle}
							</SheetTitle>
							<SheetDescription className="sr-only">
								Details, price and enquiries for the {vehicle.fullTitle},{" "}
								{money(vehicle.price)}
							</SheetDescription>
							<div className="ml-auto flex items-center gap-1">
								<Button
									variant="ghost"
									size="icon-sm"
									onClick={() => shareVehicle(vehicle)}
									aria-label="Share this car"
								>
									<Share2 className="size-[18px]" />
								</Button>
								<Button asChild variant="ghost" size="icon-sm">
									<Link
										to="/vehicle/$slug"
										params={{ slug: vehicle.slug }}
										aria-label="Open full page"
									>
										<Maximize2 className="size-[18px]" />
									</Link>
								</Button>
								<Button
									variant="ghost"
									size="icon-sm"
									onClick={onClose}
									aria-label="Close"
								>
									<X className="size-5" />
								</Button>
							</div>
						</div>

						<div
							ref={scrollRef}
							className="flex-1 overflow-y-auto overscroll-contain"
						>
							{lead ? (
								<div className="mx-auto max-w-[560px] px-5 pt-8 sm:px-8 [--form-bg:var(--background)]">
									<h2 className="mb-6 text-2xl font-semibold tracking-[-0.025em]">
										{LEAD_LABELS[lead]}
									</h2>
									<LeadForm
										key={`${vehicle.id}-${lead}`}
										type={lead}
										vehicle={vehicle}
										onDone={() => setLead(null)}
										placement="sheet"
									/>
								</div>
							) : (
								<div className="grid gap-8 px-5 pt-5 pb-28 sm:px-8 sm:pt-7 md:pb-10 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)] lg:gap-10">
									<div className="min-w-0">
										<VehicleGallery
											vehicle={vehicle}
											sizes="(min-width: 1024px) 620px, 94vw"
										/>
										{/* On narrow screens the buying column comes right after the photos. */}
										<div className="mt-7 grid gap-4.5 lg:hidden">
											<BuyColumn
												vehicle={vehicle}
												onLead={setLead}
												onEstimate={openPayment}
											/>
										</div>
										<div className="mt-9">
											<h3 className="mb-3 text-lg font-semibold tracking-[-0.02em]">
												Overview
											</h3>
											<VehicleOverview vehicle={vehicle} />
										</div>
										<Accordion
											type="multiple"
											value={openSections}
											onValueChange={setOpenSections}
											className="mt-6 border-t"
										>
											<AccordionItem value="specs">
												<AccordionTrigger className="py-5 text-base font-semibold hover:no-underline">
													Specifications
												</AccordionTrigger>
												<AccordionContent>
													<VehicleSpecs vehicle={vehicle} columns={1} />
												</AccordionContent>
											</AccordionItem>
											<AccordionItem value="features">
												<AccordionTrigger className="py-5 text-base font-semibold hover:no-underline">
													Features
												</AccordionTrigger>
												<AccordionContent>
													<VehicleFeatures vehicle={vehicle} />
												</AccordionContent>
											</AccordionItem>
											<AccordionItem
												value="payment"
												id="panel-payment"
												className="scroll-mt-4"
											>
												<AccordionTrigger className="py-5 text-base font-semibold hover:no-underline">
													Estimate your payment
												</AccordionTrigger>
												<AccordionContent>
													<PaymentCalculator
														key={vehicle.id}
														initialPrice={vehicle.price}
													/>
												</AccordionContent>
											</AccordionItem>
											<AccordionItem value="disclosures">
												<AccordionTrigger className="py-5 text-base font-semibold hover:no-underline">
													Disclosures
												</AccordionTrigger>
												<AccordionContent>
													<VehicleDisclosures vehicle={vehicle} />
												</AccordionContent>
											</AccordionItem>
										</Accordion>
									</div>
									<aside
										className="hidden lg:block"
										aria-label="Price and actions"
									>
										<div className="sticky top-0 grid gap-4.5">
											<BuyColumn
												vehicle={vehicle}
												onLead={setLead}
												onEstimate={openPayment}
											/>
										</div>
									</aside>
								</div>
							)}
						</div>

						{/* Phones: thumb-reachable actions inside the panel */}
						{!lead && (
							<div
								className={`grid gap-2 border-t bg-background p-3 md:hidden ${
									site.tel && site.phone
										? "grid-cols-[auto_1fr]"
										: "grid-cols-1"
								}`}
							>
								{site.tel && site.phone && (
									<Button
										asChild
										variant="outline"
										size="icon"
										className="size-[52px]"
									>
										<a
											href={`tel:${site.tel}`}
											aria-label={`Call ${site.phone}`}
										>
											<Phone className="size-5" />
										</a>
									</Button>
								)}
								<Button onClick={() => setLead("availability")}>
									<Check /> Check availability
								</Button>
							</div>
						)}
					</>
				)}
			</SheetContent>
		</Sheet>
	);
}

function BuyColumn({
	vehicle,
	onLead,
	onEstimate,
}: {
	vehicle: Vehicle;
	onLead: (t: LeadType) => void;
	onEstimate: () => void;
}) {
	return (
		<>
			<VehicleHeading vehicle={vehicle} as="h2" />
			<PriceBlock vehicle={vehicle} onEstimate={onEstimate} />
			<KeyFacts vehicle={vehicle} />
			<LeadActions vehicle={vehicle} onLead={onLead} />
			<HistoryReportButton vehicle={vehicle} />
		</>
	);
}
