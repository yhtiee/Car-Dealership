import {
	createFileRoute,
	Link,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { DealerMap } from "#/components/common/dealer-map";
import { DirectionsButton } from "#/components/common/directions-button";
import { InventoryCard } from "#/components/inventory/inventory-card";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { DAY_NAMES, hoursLabel, WEEK_ORDER } from "#/lib/hours";
import {
	locationCityLabel,
	locationFullAddress,
	locationStreetLine,
} from "#/lib/locations";
import { jsonLd, seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getPublicLocationDetailFn } from "#/server/locations.functions";

export const Route = createFileRoute("/locations/$slug")({
	loader: async ({ params }) => {
		const data = await getPublicLocationDetailFn({
			data: { slug: params.slug },
		});
		if (!data) throw notFound();
		return data;
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const loc = loaderData.location;
		const cityLabel = locationCityLabel(loc);
		const title =
			loc.seoTitle ||
			`Used Cars at ${loc.name}${cityLabel ? ` (${cityLabel})` : ""}`;
		const description =
			loc.seoDescription ||
			`Shop quality pre-owned vehicles at ${loc.name}, ${locationFullAddress(loc)}. Hours, directions and live inventory.`;
		const s = seo({ title, description, path: `/locations/${loc.slug}` });
		return {
			...s,
			scripts: [
				jsonLd({
					"@context": "https://schema.org",
					"@type": "AutoDealer",
					name: loc.name,
					url: `${site.url.replace(/\/$/, "")}/locations/${loc.slug}`,
					...(loc.tel ? { telephone: loc.tel } : {}),
					...(loc.email ? { email: loc.email } : {}),
					address: {
						"@type": "PostalAddress",
						streetAddress: locationStreetLine(loc),
						addressLocality: loc.city,
						addressRegion: loc.region,
						postalCode: loc.postalCode,
						addressCountry: loc.country,
					},
					...(loc.lat != null && loc.lng != null
						? {
								geo: {
									"@type": "GeoCoordinates",
									latitude: loc.lat,
									longitude: loc.lng,
								},
							}
						: {}),
				}),
			],
		};
	},
	component: LocationDetailPage,
});

function LocationDetailPage() {
	const { location: loc, vehicles, totalVehicles } = Route.useLoaderData();
	const navigate = useNavigate();
	const cityLabel = locationCityLabel(loc);

	return (
		<div className="pt-[calc(var(--hdr-h)+28px)] pb-24 lg:pt-[calc(var(--hdr-h)+44px)]">
			<div className="container-page space-y-16">
				<div>
					<Breadcrumbs
						items={[
							{ label: "Home", to: "/" },
							{ label: "Locations", to: "/locations" },
							{ label: loc.name },
						]}
					/>
					<div className="mt-5 grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start">
						<div className="space-y-5">
							<h1 className="font-semibold leading-[0.98] tracking-[-0.04em] text-[clamp(38px,5vw,68px)]">
								{loc.name}
							</h1>
							{loc.aboutCopy ? (
								<p className="lead max-w-[48ch]">{loc.aboutCopy}</p>
							) : (
								<p className="lead max-w-[48ch]">
									Quality pre-owned cars, SUVs and trucks
									{cityLabel ? ` in ${cityLabel}` : ""}.
								</p>
							)}
							<div className="space-y-2 text-sm text-text-2">
								<p className="flex items-start gap-2">
									<MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
									<span>{locationFullAddress(loc)}</span>
								</p>
								{loc.phone && loc.tel && (
									<p className="flex items-center gap-2">
										<Phone className="size-4 shrink-0 text-muted-foreground" />
										<a
											href={`tel:${loc.tel}`}
											className="font-semibold text-foreground hover:underline"
										>
											{loc.phone}
										</a>
									</p>
								)}
							</div>
							<div className="flex flex-wrap gap-3 pt-1">
								<Button asChild>
									<Link to="/inventory" search={{ location: loc.slug }}>
										Browse all {totalVehicles} vehicles here
										<ArrowRight className="ml-1.5 size-4" />
									</Link>
								</Button>
								<DirectionsButton
									page={`location:${loc.slug}`}
									location={loc}
									variant="outline"
								/>
							</div>

							<div className="rounded-2xl border bg-card p-5">
								<h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
									Hours
								</h2>
								<dl className="grid gap-1.5 text-sm">
									{WEEK_ORDER.map((d) => (
										<div key={d} className="flex justify-between gap-4">
											<dt className="text-muted-foreground">{DAY_NAMES[d]}</dt>
											<dd className="font-medium tabular-nums">
												{hoursLabel(d, loc.hours)}
											</dd>
										</div>
									))}
								</dl>
							</div>
						</div>

						<DealerMap
							location={loc}
							className="aspect-[4/3] w-full lg:aspect-square"
						/>
					</div>
				</div>

				{vehicles.length > 0 && (
					<section aria-labelledby="loc-inv-h" className="space-y-6">
						<div className="flex flex-wrap items-end justify-between gap-4">
							<div>
								<p className="kicker">On the lot</p>
								<h2 id="loc-inv-h" className="h-section mt-2">
									Available at {loc.name}
								</h2>
							</div>
							<Button asChild variant="outline">
								<Link to="/inventory" search={{ location: loc.slug }}>
									View all ({totalVehicles})
								</Link>
							</Button>
						</div>
						<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
							{vehicles.slice(0, 6).map((v) => (
								<InventoryCard
									key={v.id}
									vehicle={v}
									onOpen={(car) =>
										navigate({
											to: "/vehicle/$slug",
											params: { slug: car.slug },
										})
									}
								/>
							))}
						</div>
					</section>
				)}
			</div>
		</div>
	);
}
