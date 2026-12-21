import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	Check,
	ChevronLeft,
	ChevronRight,
	ExternalLink,
	MessageSquare,
	Phone,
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
import { ReserveVehicleAction } from "#/components/vehicle/reserve-vehicle-dialog";
import {
	HistoryReportButton,
	KeyFacts,
	LeadActions,
	PriceBlock,
	ShareButton,
	VehicleDisclosures,
	VehicleFeatures,
	VehicleGallery,
	VehicleHeading,
	VehicleOverview,
	VehicleSpecs,
	VehicleWalkaround,
	vehicleUrl,
} from "#/components/vehicle/vehicle-detail";
import { smsHref, trackContact, vehicleSmsMessage } from "#/lib/contact-links";
import { useDealer } from "#/lib/dealer";
import { money } from "#/lib/format";
import { LEAD_LABELS, type LeadType } from "#/lib/leads";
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
	const dealer = useDealer();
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
				className="h-[100dvh] w-full max-w-full gap-0 overflow-hidden border-l bg-background p-0 sm:max-w-none md:w-[min(1240px,96vw)] xl:w-[min(1340px,94vw)] data-[state=open]:duration-300"
			>
				{vehicle && (
					<>
						{/* Top bar */}
						<div className="flex min-h-16 shrink-0 items-center gap-2 border-b px-3 sm:px-6">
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
							<div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
								<ShareButton vehicle={vehicle} variant="icon" />
								<Button
									asChild
									variant="outline"
									size="sm"
									className="h-9 gap-1.5 px-2.5 text-xs font-semibold sm:px-3"
								>
									<Link to="/vehicle/$slug" params={{ slug: vehicle.slug }}>
										<span className="sm:hidden">Full page</span>
										<span className="hidden sm:inline">Open full page</span>
										<ExternalLink className="size-3.5" />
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
							className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
						>
							{lead ? (
								<div className="mx-auto max-w-[560px] px-4 pt-6 pb-10 sm:px-8 sm:pt-8 [--form-bg:var(--background)]">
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
								<div className="grid gap-8 px-4 pt-5 pb-28 sm:px-6 sm:pt-7 md:px-8 md:pb-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)] lg:gap-10 xl:grid-cols-[minmax(0,1.45fr)_minmax(400px,1fr)]">
									<div className="min-w-0">
										<VehicleGallery
											vehicle={vehicle}
											sizes="(min-width: 1280px) 720px, (min-width: 1024px) 620px, 96vw"
										/>
										{/* On narrow screens the buying column comes right after the photos. */}
										<div className="mt-7 flex min-w-0 flex-col gap-4.5 lg:hidden">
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
										<div className="mt-8">
											<h3 className="mb-3 text-lg font-semibold tracking-[-0.02em]">
												Video walkaround
											</h3>
											<VehicleWalkaround
												vehicle={vehicle}
												onRequestVideo={() => setLead("availability")}
											/>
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
											{!vehicle.callForPrice &&
												vehicle.showPaymentEstimate !== false &&
												vehicle.price > 0 && (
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
												)}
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
										className="hidden min-w-0 lg:block"
										aria-label="Price and actions"
									>
										<div className="sticky top-0 flex min-w-0 flex-col gap-4.5">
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
								className={`grid shrink-0 gap-2 border-t bg-background p-3 md:hidden ${
									dealer.tel && dealer.phone
										? dealer.sms
											? "grid-cols-[auto_auto_1fr]"
											: "grid-cols-[auto_1fr]"
										: "grid-cols-1"
								}`}
							>
								{dealer.tel && dealer.phone && (
									<Button
										asChild
										variant="outline"
										size="icon"
										className="size-[52px]"
									>
										<a
											href={`tel:${dealer.tel}`}
											aria-label={`Call ${dealer.phone}`}
											onClick={() => trackContact("call", vehicle.stock)}
										>
											<Phone className="size-5" />
										</a>
									</Button>
								)}
								{dealer.tel && dealer.phone && dealer.sms && (
									<Button
										asChild
										variant="outline"
										size="icon"
										className="size-[52px]"
									>
										<a
											href={smsHref(
												vehicleSmsMessage(vehicle, vehicleUrl(vehicle)),
												dealer.sms,
											)}
											aria-label={`Text us about the ${vehicle.fullTitle}`}
											onClick={() => trackContact("text", vehicle.stock)}
										>
											<MessageSquare className="size-5" />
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
			<ReserveVehicleAction vehicle={vehicle} />
			<HistoryReportButton
				vehicle={vehicle}
				onRequestFullReport={() => onLead("availability")}
			/>
			<div className="flex flex-wrap items-center justify-between gap-2 pt-1">
				<ShareButton vehicle={vehicle} />
				<Link
					to="/vehicle/$slug"
					params={{ slug: vehicle.slug }}
					className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
				>
					Open full page
					<ExternalLink className="size-3.5" />
				</Link>
			</div>
		</>
	);
}
