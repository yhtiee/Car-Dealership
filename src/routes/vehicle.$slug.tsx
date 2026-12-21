import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Carousel } from "#/components/carousel/carousel";
import { PaymentCalculator } from "#/components/finance/payment-calculator";
import {
	MobileActionBar,
	mobileBarPrimaryClass,
} from "#/components/layout/mobile-action-bar";
import { Breadcrumbs } from "#/components/layout/page-header";
import { LeadForm } from "#/components/leads/lead-form";
import { QuoteDialog } from "#/components/leads/quote-dialog";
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
	primaryVehicleImageUrl,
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
import { VehicleSlide } from "#/components/vehicle/vehicle-slide";
import { vehicleSmsMessage } from "#/lib/contact-links";
import { miles, money } from "#/lib/format";
import { LEAD_LABELS, type LeadType } from "#/lib/leads";
import { locationCityLabel } from "#/lib/locations";
import { jsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getVehicle } from "#/server/inventory.functions";
import { CATEGORY_META } from "#/types/vehicle";

/**
 * Canonical vehicle page: what search engines index and what shared links open.
 * Shoppers browsing /inventory see the same content in a side panel instead.
 */
const HASH_TO_LEAD: Record<string, LeadType> = {
	availability: "availability",
	"test-drive": "test_drive",
	offer: "offer",
	finance: "finance",
};

export const Route = createFileRoute("/vehicle/$slug")({
	loader: ({ params }) => getVehicle({ data: { slug: params.slug } }),
	staticData: { customMobileBar: true },
	head: ({ loaderData, params }) => {
		if (!loaderData) return {};
		const v = loaderData.vehicle;
		const heroImage = primaryVehicleImageUrl(v);
		const priceDesc = v.callForPrice ? "Call for Price" : money(v.price);
		const cityLabel = v.location
			? locationCityLabel(v.location) || "Everett, WA"
			: "Everett, WA";
		const s = seo({
			title: `Used ${v.fullTitle} for Sale in ${cityLabel} · ${v.stock}`,
			description: `${v.fullTitle}, ${miles(v.mileage)}, ${v.drivetrain}, ${v.exteriorColor}. ${priceDesc}. Vehicle history report available. Test drives in ${cityLabel}.`,
			path: `/vehicle/${params.slug}`,
			image: heroImage,
			type: "product",
		});
		const sold = v.status === "sold";
		return {
			...s,
			// Sold pages stay up for shared links but drop out of search results.
			meta: sold
				? [...(s.meta ?? []), { name: "robots", content: "noindex, follow" }]
				: s.meta,
			scripts: [
				jsonLd({
					"@context": "https://schema.org",
					"@type": "Car",
					name: v.fullTitle,
					vehicleIdentificationNumber: v.vin,
					brand: { "@type": "Brand", name: v.make },
					model: v.model,
					vehicleModelDate: String(v.year),
					mileageFromOdometer: {
						"@type": "QuantitativeValue",
						value: v.mileage,
						unitCode: "SMI",
					},
					color: v.exteriorColor,
					fuelType: v.fuel,
					driveWheelConfiguration: v.drivetrain,
					vehicleTransmission: v.transmission,
					bodyType: v.body,
					image: heroImage,
					offers: {
						"@type": "Offer",
						...(v.callForPrice ? {} : { price: v.price }),
						priceCurrency: "USD",
						availability:
							v.status === "available"
								? "https://schema.org/InStock"
								: v.status === "sold"
									? "https://schema.org/SoldOut"
									: "https://schema.org/PreOrder",
						seller: {
							"@type": "AutoDealer",
							name: v.location?.name || site.name,
						},
					},
				}),
			],
		};
	},
	component: VehiclePage,
});

function VehiclePage() {
	const { vehicle: v, similar, isMultiLocation } = Route.useLoaderData();
	const [lead, setLead] = useState<LeadType | null>(null);
	const [findOneOpen, setFindOneOpen] = useState(false);
	const sold = v.status === "sold";

	// Deep links (/vehicle/…#availability) open the right form.
	useEffect(() => {
		const open = () => {
			const t = HASH_TO_LEAD[window.location.hash.slice(1)];
			if (t) setLead(t);
		};
		open();
		window.addEventListener("hashchange", open);
		return () => window.removeEventListener("hashchange", open);
	}, []);

	const h2 =
		"mb-5 text-[clamp(22px,2.2vw,28px)] font-semibold leading-tight tracking-[-0.025em]";

	return (
		<div className="pt-[calc(var(--hdr-h)+20px)]">
			<div className="container-page">
				<div className="mb-4 flex items-center justify-between gap-3">
					<Breadcrumbs
						items={[
							{ label: "Inventory", to: "/inventory" },
							{
								label: CATEGORY_META[v.category].label,
								to: "/inventory",
								search: { category: v.category },
							},
							{ label: v.title },
						]}
					/>
					<ShareButton vehicle={v} variant="outline" />
				</div>

				{sold && (
					<div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-5 py-4">
						<div>
							<p className="font-semibold">This vehicle has been sold</p>
							<p className="text-sm text-text-2">
								Tell us what you're after and we'll find you one like it, or
								browse similar cars below.
							</p>
						</div>
						<Button onClick={() => setFindOneOpen(true)}>
							Find me one like this
						</Button>
					</div>
				)}

				<div className="grid gap-7 [grid-template-areas:'g'_'b'_'d'] lg:grid-cols-[minmax(0,1.4fr)_minmax(390px,1fr)] lg:gap-x-10 lg:gap-y-0 lg:[grid-template-areas:'g_b'_'d_b'] xl:grid-cols-[minmax(0,1.5fr)_minmax(430px,1fr)]">
					<VehicleGallery vehicle={v} className="min-w-0 [grid-area:g]" />
					<aside
						className="w-full min-w-0 self-start [grid-area:b] lg:sticky lg:top-[calc(var(--hdr-h)+20px)]"
						aria-label="Price and actions"
					>
						<div className="flex min-w-0 flex-col gap-5 rounded-3xl border bg-card p-5 shadow-card sm:p-6 xl:p-8">
							<VehicleHeading vehicle={v} />
							{isMultiLocation && v.location && (
								<Link
									to="/locations/$slug"
									params={{ slug: v.location.slug }}
									className="inline-flex w-fit items-center gap-1.5 rounded-md border bg-muted/40 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
								>
									<MapPin className="size-3.5" />
									{v.location.name}
									{locationCityLabel(v.location)
										? ` · ${locationCityLabel(v.location)}`
										: ""}
								</Link>
							)}
							<PriceBlock
								vehicle={v}
								onEstimate={() =>
									document
										.getElementById("payment")
										?.scrollIntoView({ behavior: "smooth" })
								}
							/>
							<KeyFacts vehicle={v} />
							{sold ? (
								<Button onClick={() => setFindOneOpen(true)}>
									Find me one like this
								</Button>
							) : (
								<>
									<LeadActions vehicle={v} onLead={setLead} />
									<ReserveVehicleAction vehicle={v} />
									<HistoryReportButton
										vehicle={v}
										onRequestFullReport={() => setLead("availability")}
									/>
								</>
							)}
							<ShareButton vehicle={v} className="self-start" />
						</div>
					</aside>
					<div className="min-w-0 [grid-area:d]">
						<section className="pt-14">
							<h2 className={h2}>Overview</h2>
							<VehicleOverview vehicle={v} />
						</section>
						<section className="pt-14" id="walkaround">
							<h2 className={h2}>Video &amp; walkaround</h2>
							<VehicleWalkaround
								vehicle={v}
								onRequestVideo={() => setLead("availability")}
							/>
						</section>
						<section className="pt-14">
							<h2 className={h2}>Specifications</h2>
							<VehicleSpecs vehicle={v} />
						</section>
						<section className="pt-14">
							<h2 className={h2}>Features</h2>
							<VehicleFeatures vehicle={v} />
						</section>
						{!sold &&
							!v.callForPrice &&
							v.showPaymentEstimate !== false &&
							v.price > 0 && (
								<section
									className="scroll-mt-[calc(var(--hdr-h)+16px)] pt-14"
									id="payment"
								>
									<h2 className={h2}>Estimate your payment</h2>
									<div className="rounded-3xl border bg-card p-6 shadow-card lg:p-9">
										<PaymentCalculator initialPrice={v.price} />
										<Link
											to="/financing"
											search={{ vehicle: v.stock }}
											className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline decoration-brand/45 underline-offset-[3px]"
										>
											Compare payments in our financing planner
											<ArrowRight className="size-4" />
										</Link>
										{site.features.financingApplication && (
											<div className="mt-6 flex flex-wrap gap-3">
												<Button onClick={() => setLead("finance")}>
													Apply for financing
												</Button>
												{!site.features.homeDemoOnly && (
													<Button asChild variant="outline">
														<Link to="/financing">How financing works</Link>
													</Button>
												)}
											</div>
										)}
									</div>
								</section>
							)}
						<section className="pt-14">
							<h2 className={h2}>Disclosures</h2>
							<VehicleDisclosures vehicle={v} />
						</section>
					</div>
				</div>
			</div>

			{similar.length > 0 && (
				<section className="py-20 lg:py-30" aria-labelledby="sim-h">
					<div className="container-page mb-8">
						<p className="kicker mb-3.5">You might also like</p>
						<h2 id="sim-h" className="h-section">
							Similar vehicles
						</h2>
					</div>
					<Carousel label="Similar vehicles" variant="cards">
						{similar.map((x) => (
							<VehicleSlide key={x.id} vehicle={x} />
						))}
					</Carousel>
				</section>
			)}

			<Sheet
				open={lead !== null}
				onOpenChange={(o) => {
					if (!o) {
						setLead(null);
						if (window.location.hash)
							history.replaceState(
								null,
								"",
								window.location.pathname + window.location.search,
							);
					}
				}}
			>
				<SheetContent
					side="right"
					className="w-[min(480px,92vw)] gap-0 overflow-y-auto bg-[#111] p-0 light:bg-white sm:max-w-none"
				>
					<div className="sticky top-0 z-10 bg-inherit px-6 pt-5 pb-3">
						<SheetTitle className="text-lg">
							{lead ? LEAD_LABELS[lead] : ""}
						</SheetTitle>
						<SheetDescription className="sr-only">
							Send an enquiry about the {v.fullTitle}
						</SheetDescription>
					</div>
					{lead && (
						<LeadForm
							key={lead}
							type={lead}
							vehicle={v}
							className="px-6 [--form-bg:#111] light:[--form-bg:#fff]"
							onDone={() => setLead(null)}
							placement="sheet"
						/>
					)}
				</SheetContent>
			</Sheet>

			<QuoteDialog
				open={findOneOpen}
				onOpenChange={setFindOneOpen}
				makes={[v.make]}
				stock={v.stock}
				initial={{
					make: v.make,
					model: v.model,
					message: `Looking for one like the ${v.fullTitle} (${v.stock}).`,
				}}
			/>

			<MobileActionBar
				primary={
					sold ? (
						<button
							type="button"
							className={mobileBarPrimaryClass}
							onClick={() => setFindOneOpen(true)}
						>
							Find one like this
						</button>
					) : (
						<button
							type="button"
							className={mobileBarPrimaryClass}
							onClick={() => setLead("availability")}
						>
							<Check className="size-[18px]" /> Availability
						</button>
					)
				}
				smsBody={vehicleSmsMessage(v, vehicleUrl(v))}
				stock={v.stock}
			/>
		</div>
	);
}
