import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Clock, MapPin, Phone } from "lucide-react";
import { DirectionsButton } from "#/components/common/directions-button";
import { Breadcrumbs } from "#/components/layout/page-header";
import { Button } from "#/components/ui/button";
import { hoursLabel, localNow, openStatus } from "#/lib/hours";
import { locationFullAddress } from "#/lib/locations";
import { seo } from "#/lib/seo";
import { site } from "#/lib/site";
import { getPublicLocationsFn } from "#/server/locations.functions";

export const Route = createFileRoute("/locations/")({
	loader: () => getPublicLocationsFn(),
	head: () =>
		seo({
			title: `Dealership Locations | ${site.name}`,
			description: `Visit ${site.name} dealership locations. Hours, addresses, phone numbers and live vehicle inventory at each lot.`,
			path: "/locations",
		}),
	component: LocationsDirectoryPage,
});

function LocationsDirectoryPage() {
	const { locations } = Route.useLoaderData();

	return (
		<section className="pt-[calc(var(--hdr-h)+28px)] pb-24 lg:pt-[calc(var(--hdr-h)+44px)]">
			<div className="container-page">
				<Breadcrumbs
					items={[{ label: "Home", to: "/" }, { label: "Locations" }]}
				/>
				<div className="mt-5 mb-12 max-w-[46ch]">
					<h1 className="font-semibold leading-[0.98] tracking-[-0.04em] text-[clamp(40px,5.5vw,76px)]">
						Our locations.
					</h1>
					<p className="lead mt-4">
						Browse inventory, hours and directions for every {site.name} lot.
					</p>
				</div>

				<div className="grid gap-6 md:grid-cols-2">
					{locations.map((loc) => {
						const status = openStatus(
							localNow(new Date(), loc.timeZone),
							loc.hours,
						);
						return (
							<article
								key={loc.id}
								className="flex flex-col justify-between gap-6 rounded-3xl border bg-card p-6 shadow-card sm:p-8"
							>
								<div className="space-y-4">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<h2 className="text-2xl font-semibold tracking-tight">
											{loc.name}
										</h2>
										<span
											className={
												status.open
													? "rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
													: "rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
											}
										>
											{status.label}
										</span>
									</div>

									<p className="flex items-start gap-2.5 text-sm text-text-2">
										<MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
										<span>{locationFullAddress(loc)}</span>
									</p>

									{loc.phone && loc.tel && (
										<p className="flex items-center gap-2.5 text-sm">
											<Phone className="size-4 shrink-0 text-muted-foreground" />
											<a
												href={`tel:${loc.tel}`}
												className="font-medium hover:underline"
											>
												{loc.phone}
											</a>
										</p>
									)}

									<p className="flex items-center gap-2.5 text-sm text-muted-foreground">
										<Clock className="size-4 shrink-0" />
										<span>
											Mon–Sat {hoursLabel(1, loc.hours)} · Sun{" "}
											{hoursLabel(0, loc.hours)}
										</span>
									</p>
								</div>

								<div className="flex flex-wrap gap-2.5 pt-2">
									<Button asChild>
										<Link to="/locations/$slug" params={{ slug: loc.slug }}>
											View lot & inventory
											<ArrowRight className="ml-1.5 size-4" />
										</Link>
									</Button>
									<DirectionsButton
										page={`locations:${loc.slug}`}
										location={loc}
										variant="outline"
									/>
								</div>
							</article>
						);
					})}
				</div>
			</div>
		</section>
	);
}
